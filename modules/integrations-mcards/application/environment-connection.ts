import { and, eq, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  MCardsIntegrationInvariantError,
  normalizeMCardsBaseUrl,
} from '../domain/integration';
import { externalConnections } from '../infrastructure/db/schema';
import {
  credentialReferenceIsConfigured,
  isAllowedMCardsOrigin,
  probeMCardsConnection,
} from '../infrastructure/http/mapping-probe';

export const environmentUatConnectionName = 'mCards UAT (environment)';
const credentialReference = 'env:MCARDS_HMAC_KEY';
const capabilities = [
  'cards.read',
  'currency.read',
  'distributors.read',
] as const;

export function environmentUatConnectionConfig() {
  const configuredUrl = process.env.MCARDS_API_URL?.trim();
  if (!configuredUrl) return null;
  const apiBaseUrl = normalizeMCardsBaseUrl(configuredUrl);
  if (!isAllowedMCardsOrigin(apiBaseUrl, 'uat')) {
    throw new MCardsIntegrationInvariantError(
      'MCARDS_API_URL is not an approved UAT origin'
    );
  }
  if (!credentialReferenceIsConfigured(credentialReference)) {
    throw new MCardsIntegrationInvariantError(
      'MCARDS_HMAC_KEY and MCARDS_HMAC_SECRET must be configured'
    );
  }
  return {
    apiBaseUrl,
    credentialReference,
    capabilities: [...capabilities],
  };
}

export async function ensureEnvironmentUatConnection(
  database: Database,
  input: {
    userId: string;
    requestId: string;
  }
) {
  const config = environmentUatConnectionConfig();
  if (!config) return null;

  const existingActive = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const [row] = await transaction
        .select({
          id: externalConnections.id,
          name: externalConnections.name,
          apiBaseUrl: externalConnections.apiBaseUrl,
          credentialReference: externalConnections.credentialReference,
          capabilities: externalConnections.capabilities,
          healthStatus: externalConnections.healthStatus,
        })
        .from(externalConnections)
        .where(
          and(
            eq(externalConnections.provider, 'mcards'),
            eq(externalConnections.environment, 'uat'),
            eq(externalConnections.status, 'active')
          )
        )
        .limit(1);
      return row ?? null;
    }
  );
  if (
    existingActive &&
    (existingActive.name !== environmentUatConnectionName ||
      (existingActive.apiBaseUrl === config.apiBaseUrl &&
        existingActive.credentialReference === config.credentialReference &&
        existingActive.healthStatus === 'healthy' &&
        capabilities.every((capability) =>
          existingActive.capabilities.includes(capability)
        )))
  ) {
    return existingActive;
  }

  const probe = await probeMCardsConnection({
    apiBaseUrl: config.apiBaseUrl,
    credentialReference: config.credentialReference,
    environment: 'uat',
  });
  if (!probe.ok) {
    throw new MCardsIntegrationInvariantError(
      'The environment-backed mCards UAT connection failed its health check'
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
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended('mcards:environment:uat', 0))`
      );
      const [active] = await transaction
        .select({
          id: externalConnections.id,
          name: externalConnections.name,
        })
        .from(externalConnections)
        .where(
          and(
            eq(externalConnections.provider, 'mcards'),
            eq(externalConnections.environment, 'uat'),
            eq(externalConnections.status, 'active')
          )
        )
        .limit(1);
      if (active && active.name !== environmentUatConnectionName) return active;

      const checkedAt = new Date();
      const [existing] = await transaction
        .select({ id: externalConnections.id })
        .from(externalConnections)
        .where(
          and(
            eq(externalConnections.provider, 'mcards'),
            eq(externalConnections.environment, 'uat'),
            eq(externalConnections.name, environmentUatConnectionName),
            ne(externalConnections.status, 'retired')
          )
        )
        .limit(1)
        .for('update');

      const [connection] = existing
        ? await transaction
            .update(externalConnections)
            .set({
              status: 'active',
              apiBaseUrl: config.apiBaseUrl,
              credentialReference: config.credentialReference,
              capabilities: config.capabilities,
              healthStatus: 'healthy',
              lastHealthCheckedAt: checkedAt,
              lastHealthSuccessAt: checkedAt,
              lastHealthErrorCode: null,
              updatedAt: checkedAt,
              updatedByUserId: input.userId,
            })
            .where(eq(externalConnections.id, existing.id))
            .returning({ id: externalConnections.id })
        : await transaction
            .insert(externalConnections)
            .values({
              provider: 'mcards',
              environment: 'uat',
              name: environmentUatConnectionName,
              status: 'active',
              apiBaseUrl: config.apiBaseUrl,
              credentialReference: config.credentialReference,
              capabilities: config.capabilities,
              healthStatus: 'healthy',
              lastHealthCheckedAt: checkedAt,
              lastHealthSuccessAt: checkedAt,
              createdByUserId: input.userId,
              updatedByUserId: input.userId,
            })
            .returning({ id: externalConnections.id });

      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'external_connection',
        targetId: connection!.id,
        action: existing
          ? 'mcards.connection.environment_refreshed'
          : 'mcards.connection.environment_provisioned',
        requestId: input.requestId,
        afterMetadata: {
          environment: 'uat',
          apiBaseUrl: config.apiBaseUrl,
          capabilities: config.capabilities,
          credentialConfigured: true,
          healthy: true,
          providerRequestId: probe.requestId,
        },
      });
      return connection!;
    }
  );
}
