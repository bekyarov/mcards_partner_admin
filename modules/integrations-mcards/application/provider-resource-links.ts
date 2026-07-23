import { and, eq } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import type { ProviderResourceNamespace } from '../domain/integration';
import {
  externalConnections,
  mCardsMappingSets,
  providerResourceLinks,
} from '../infrastructure/db/schema';

export async function observeProviderResourceLink(
  database: DatabaseExecutor,
  input: {
    userId: string;
    distributorOrganizationId: string;
    connectionId: string;
    mappingSetId: string;
    namespace: ProviderResourceNamespace;
    externalId: string;
    parentNamespace?: ProviderResourceNamespace;
    parentExternalId?: string;
  }
) {
  if (Boolean(input.parentNamespace) !== Boolean(input.parentExternalId)) {
    throw new Error('provider_resource_parent_pair_required');
  }
  const [ownership] = await database
    .select({ mappingSetId: mCardsMappingSets.id })
    .from(mCardsMappingSets)
    .innerJoin(
      externalConnections,
      eq(externalConnections.id, mCardsMappingSets.connectionId)
    )
    .where(
      and(
        eq(mCardsMappingSets.id, input.mappingSetId),
        eq(
          mCardsMappingSets.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(mCardsMappingSets.connectionId, input.connectionId),
        eq(mCardsMappingSets.status, 'active'),
        eq(externalConnections.status, 'active')
      )
    )
    .limit(1);
  if (!ownership) throw new Error('provider_resource_mapping_mismatch');

  const [existing] = await database
    .select({
      distributorOrganizationId:
        providerResourceLinks.distributorOrganizationId,
      parentNamespace: providerResourceLinks.parentNamespace,
      parentExternalId: providerResourceLinks.parentExternalId,
    })
    .from(providerResourceLinks)
    .where(
      and(
        eq(providerResourceLinks.connectionId, input.connectionId),
        eq(providerResourceLinks.namespace, input.namespace),
        eq(providerResourceLinks.externalId, input.externalId)
      )
    )
    .limit(1);
  if (
    existing &&
    (existing.distributorOrganizationId !== input.distributorOrganizationId ||
      existing.parentNamespace !== (input.parentNamespace ?? null) ||
      existing.parentExternalId !== (input.parentExternalId ?? null))
  ) {
    throw new Error('provider_resource_ownership_conflict');
  }

  const now = new Date();
  const [row] = await database
    .insert(providerResourceLinks)
    .values({
      distributorOrganizationId: input.distributorOrganizationId,
      connectionId: input.connectionId,
      mappingSetId: input.mappingSetId,
      namespace: input.namespace,
      externalId: input.externalId,
      parentNamespace: input.parentNamespace ?? null,
      parentExternalId: input.parentExternalId ?? null,
      firstObservedAt: now,
      lastObservedAt: now,
      createdByUserId: input.userId,
      updatedByUserId: input.userId,
    })
    .onConflictDoUpdate({
      target: [
        providerResourceLinks.connectionId,
        providerResourceLinks.namespace,
        providerResourceLinks.externalId,
      ],
      set: {
        distributorOrganizationId: input.distributorOrganizationId,
        mappingSetId: input.mappingSetId,
        parentNamespace: input.parentNamespace ?? null,
        parentExternalId: input.parentExternalId ?? null,
        lastObservedAt: now,
        updatedAt: now,
        updatedByUserId: input.userId,
      },
    })
    .returning({
      id: providerResourceLinks.id,
      namespace: providerResourceLinks.namespace,
      externalId: providerResourceLinks.externalId,
    });
  return row;
}

export async function assertObservedProviderResource(
  database: DatabaseExecutor,
  input: {
    distributorOrganizationId: string;
    connectionId: string;
    namespace: ProviderResourceNamespace;
    externalId: string;
    parentNamespace?: ProviderResourceNamespace;
    parentExternalId?: string;
  }
) {
  const conditions = [
    eq(
      providerResourceLinks.distributorOrganizationId,
      input.distributorOrganizationId
    ),
    eq(providerResourceLinks.connectionId, input.connectionId),
    eq(providerResourceLinks.namespace, input.namespace),
    eq(providerResourceLinks.externalId, input.externalId),
  ];
  if (input.parentNamespace) {
    conditions.push(
      eq(providerResourceLinks.parentNamespace, input.parentNamespace),
      eq(providerResourceLinks.parentExternalId, input.parentExternalId!)
    );
  }
  const [row] = await database
    .select({ id: providerResourceLinks.id })
    .from(providerResourceLinks)
    .where(and(...conditions))
    .limit(1);
  if (!row) throw new Error('provider_resource_not_observed');
}
