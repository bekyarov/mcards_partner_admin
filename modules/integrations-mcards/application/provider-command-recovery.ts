import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  configurationAssets,
  providerCommandIntents,
  providerFeatureAssets,
  providerFeaturePublications,
  providerFeatureVersions,
  providerWebhookSubscriptions,
  providerWebhookVersions,
} from '../infrastructure/db/schema';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import { parseProviderWebhookDesiredState } from '../domain/provider-webhook-control';

export async function loadDistributorProviderCommandHistory(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          eq(
            providerCommandIntents.distributorOrganizationId,
            input.distributorOrganizationId
          )
        )
        .orderBy(desc(providerCommandIntents.createdAt))
        .limit(100);
      return {
        commands: rows.map((row) => ({
          commandId: row.id,
          commandKind: row.commandKind,
          operationKey: row.operationKey,
          aggregateType: row.aggregateType,
          status: row.status,
          reconciliationStatus: row.reconciliationStatus,
          dispatchCount: row.dispatchCount,
          errorCode: row.errorCode,
          providerRequestId:
            row.requestEvidence
            && typeof row.requestEvidence.providerRequestId === 'string'
              ? row.requestEvidence.providerRequestId
              : null,
          createdAt: row.createdAt.toISOString(),
          completedAt: row.completedAt?.toISOString() ?? null,
          reconciledAt: row.reconciledAt?.toISOString() ?? null,
        })),
      };
    }
  );
}

export async function recordProviderCommandManualReconciliation(
  database: Database,
  input: {
    userId: string;
    commandId: string;
    outcome: 'matched' | 'divergent';
    evidenceReference: string;
    reason: string;
    providerUrl?: string | null;
    providerResourceId?: string | null;
    requestId: string;
  }
) {
  const evidenceReference = input.evidenceReference.trim();
  const reason = input.reason.trim();
  if (
    evidenceReference.length < 3
    || evidenceReference.length > 240
    || reason.length < 8
    || reason.length > 1_000
  ) {
    throw new ProviderCommandInvariantError(
      'Manual reconciliation evidence is invalid',
      'provider_command_reconciliation_invalid'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const rows = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      const command = rows[0];
      if (!command) {
        throw new ProviderCommandInvariantError(
          'Provider command was not found',
          'provider_command_not_found'
        );
      }
      if (command.status === 'reconciled') {
        if (
          input.outcome === 'matched'
          && command.reconciliationStatus === 'matched'
        ) {
          return {
            commandId: command.id,
            status: command.status,
            reconciliationStatus: command.reconciliationStatus,
            reconciledAt: command.reconciledAt?.toISOString() ?? null,
          };
        }
        throw new ProviderCommandInvariantError(
          'A reconciled provider command cannot be changed',
          'provider_command_reconciliation_state_conflict'
        );
      }
      if (
        command.status === 'failed'
        || command.status === 'prepared'
        || command.status === 'dispatching'
      ) {
        throw new ProviderCommandInvariantError(
          'The provider command is not eligible for manual reconciliation',
          'provider_command_reconciliation_state_conflict'
        );
      }
      if (
        (
          command.commandKind === 'distributor_asset_publish'
          || command.commandKind === 'admin_feature_asset_publish'
        )
        && input.outcome === 'matched'
        && !input.providerUrl
      ) {
        throw new ProviderCommandInvariantError(
          'Matched asset reconciliation requires the verified provider URL',
          'provider_command_reconciliation_invalid'
        );
      }
      if (
        command.commandKind === 'distributor_asset_publish'
        && (
          command.scopeType !== 'distributor'
          || !command.distributorOrganizationId
        )
      ) {
        throw new ProviderCommandInvariantError(
          'Distributor asset command ownership is invalid',
          'provider_command_scope_invalid'
        );
      }
      const now = new Date();
      const status =
        input.outcome === 'matched' ? 'reconciled' : command.status;
      await transaction
        .update(providerCommandIntents)
        .set({
          status,
          reconciliationStatus: input.outcome,
          reconciledAt: input.outcome === 'matched' ? now : null,
          safeReadback: {
            ...(command.safeReadback ?? {}),
            manualReconciliation: {
              evidenceReference,
              reason,
              outcome: input.outcome,
              recordedAt: now.toISOString(),
            },
          },
          errorCode:
            input.outcome === 'matched'
              ? null
              : 'manual_reconciliation_divergent',
          updatedAt: now,
        })
        .where(eq(providerCommandIntents.id, command.id));
      if (command.commandKind === 'distributor_asset_publish') {
        const distributorOrganizationId =
          command.distributorOrganizationId!;
        await transaction
          .update(configurationAssets)
          .set({
            status: input.outcome === 'matched' ? 'published' : 'failed',
            providerUrl:
              input.outcome === 'matched' ? input.providerUrl! : null,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(
            and(
              eq(configurationAssets.id, command.aggregateExternalId),
              eq(
                configurationAssets.distributorOrganizationId,
                distributorOrganizationId
              )
            )
          );
      }
      if (command.commandKind === 'admin_feature_asset_publish') {
        const assetId =
          command.safeInput
          && typeof command.safeInput.assetId === 'string'
            ? command.safeInput.assetId
            : null;
        if (command.scopeType !== 'platform' || !assetId) {
          throw new ProviderCommandInvariantError(
            'Admin feature asset command ownership is invalid',
            'provider_command_scope_invalid'
          );
        }
        const assets = await transaction
          .select()
          .from(providerFeatureAssets)
          .where(eq(providerFeatureAssets.id, assetId))
          .limit(1);
        const asset = assets[0];
        if (!asset) {
          throw new ProviderCommandInvariantError(
            'Provider feature asset was not found',
            'provider_feature_asset_not_found'
          );
        }
        if (
          input.outcome === 'matched'
          && asset.purpose === 'banner_image'
          && !input.providerResourceId
        ) {
          throw new ProviderCommandInvariantError(
            'Matched banner reconciliation requires its provider identity',
            'provider_command_reconciliation_invalid'
          );
        }
        await transaction
          .update(providerFeatureAssets)
          .set({
            status: input.outcome === 'matched' ? 'published' : 'failed',
            providerResourceExternalId:
              input.outcome === 'matched'
                ? input.providerResourceId ?? null
                : null,
            providerUrl:
              input.outcome === 'matched' ? input.providerUrl! : null,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(providerFeatureAssets.id, asset.id));
      }
      if (
        command.commandKind === 'admin_feature_update'
        && input.outcome === 'matched'
        && command.providerFeatureVersionId
      ) {
        const versions = await transaction
          .select()
          .from(providerFeatureVersions)
          .where(
            eq(providerFeatureVersions.id, command.providerFeatureVersionId)
          )
          .limit(1);
        const version = versions[0];
        if (!version) {
          throw new ProviderCommandInvariantError(
            'Approved provider feature version was not found',
            'provider_feature_version_unavailable'
          );
        }
        await transaction
          .insert(providerFeaturePublications)
          .values({
            connectionId: version.connectionId,
            featureKey: version.featureKey,
            versionId: version.id,
            commandId: command.id,
            publishedAt: now,
            publishedByUserId: input.userId,
          })
          .onConflictDoUpdate({
            target: [
              providerFeaturePublications.connectionId,
              providerFeaturePublications.featureKey,
            ],
            set: {
              versionId: version.id,
              commandId: command.id,
              publishedAt: now,
              publishedByUserId: input.userId,
            },
          });
      }
      if (
        command.commandKind.startsWith('webhook_')
        && command.providerWebhookVersionId
      ) {
        const [version] = await transaction
          .select()
          .from(providerWebhookVersions)
          .where(
            eq(
              providerWebhookVersions.id,
              command.providerWebhookVersionId
            )
          )
          .limit(1);
        if (!version) {
          throw new ProviderCommandInvariantError(
            'Webhook desired-state version was not found',
            'provider_webhook_version_unavailable'
          );
        }
        const [subscription] = await transaction
          .select()
          .from(providerWebhookSubscriptions)
          .where(
            eq(providerWebhookSubscriptions.id, version.subscriptionId)
          )
          .limit(1);
        if (!subscription) {
          throw new ProviderCommandInvariantError(
            'Webhook subscription was not found',
            'provider_webhook_not_found'
          );
        }
        const providerWebhookId =
          subscription.providerWebhookExternalId
          ?? input.providerResourceId
          ?? null;
        if (
          input.outcome === 'matched'
          && version.action !== 'delete'
          && !providerWebhookId
        ) {
          throw new ProviderCommandInvariantError(
            'Matched webhook reconciliation requires its provider identity',
            'provider_command_reconciliation_invalid'
          );
        }
        const desiredStatus =
          version.action === 'delete'
            ? 'deleted'
            : parseProviderWebhookDesiredState(version.document).status;
        await transaction
          .update(providerWebhookSubscriptions)
          .set({
            providerWebhookExternalId: providerWebhookId,
            status:
              input.outcome === 'matched' ? desiredStatus : 'ambiguous',
            lastReconciledAt:
              input.outcome === 'matched' ? now : null,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(providerWebhookSubscriptions.id, subscription.id));
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: command.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.provider_command_manual_${input.outcome}`,
        requestId: input.requestId,
        afterMetadata: {
          evidenceReference,
          reason,
          outcome: input.outcome,
          previousStatus: command.status,
          previousReconciliationStatus: command.reconciliationStatus,
          providerUrlRecorded: Boolean(input.providerUrl),
          providerResourceIdRecorded: Boolean(input.providerResourceId),
        },
      });
      return {
        commandId: command.id,
        status,
        reconciliationStatus: input.outcome,
        reconciledAt:
          input.outcome === 'matched' ? now.toISOString() : null,
      };
    }
  );
}
