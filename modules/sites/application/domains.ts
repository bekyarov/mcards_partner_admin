import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  enqueueOutboxJob,
  type OutboxJobHandler,
} from '@/platform/jobs';
import type { SiteType } from '../domain/site-document';
import {
  customDomains,
  domainEvents,
  sites,
} from '../infrastructure/db/schema';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';
import { enqueueSiteResolutionInvalidation } from './publication';

const domainReconciliationPayloadSchema = z
  .object({
    operation: z.enum(['verify', 'remove']),
    providerDomainId: z.string().min(1).max(512),
  })
  .strict();

async function enqueueDomainReconciliation(
  transaction: Parameters<Parameters<Database['transaction']>[0]>[0],
  input: {
    domainId: string;
    ownerOrganizationId: string;
    operation: 'verify' | 'remove';
    providerDomainId: string;
    reconciliationId: string;
  }
) {
  await enqueueOutboxJob(transaction, {
    type: 'sites.domain.reconcile',
    schemaVersion: 1,
    aggregateType: 'custom_domain',
    aggregateId: input.domainId,
    organizationId: input.ownerOrganizationId,
    payload: {
      operation: input.operation,
      providerDomainId: input.providerDomainId,
    },
    idempotencyKey: `sites:domain:${input.domainId}:${input.operation}:${input.reconciliationId}`,
    maxAttempts: 24,
  });
}

export type DomainDnsInstruction = {
  type: 'A' | 'AAAA' | 'CNAME' | 'TXT';
  name: string;
  value: string;
  purpose: string;
};

export type DomainProviderState = {
  providerDomainId: string;
  verified: boolean;
  tlsReady: boolean;
  dnsInstructions: DomainDnsInstruction[];
  state?: Record<string, unknown>;
};

export type SiteDomainProvider = {
  name: string;
  provision(hostname: string): Promise<DomainProviderState>;
  verify(
    hostname: string,
    providerDomainId: string
  ): Promise<DomainProviderState>;
  remove(hostname: string, providerDomainId: string): Promise<void>;
};

const hostnamePattern =
  /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

function configuredPlatformHostnames(
  environment: Readonly<Record<string, string | undefined>>
) {
  const hostnames = new Set(['localhost', '127.0.0.1']);
  for (const candidate of [
    environment.NEXT_PUBLIC_APP_URL,
    environment.BETTER_AUTH_URL,
    environment.VERCEL_URL
      ? `https://${environment.VERCEL_URL}`
      : undefined,
  ]) {
    if (!candidate) continue;
    try {
      hostnames.add(new URL(candidate).hostname.toLowerCase());
    } catch {
      // Invalid environment URLs never become reservable platform hosts.
    }
  }
  return hostnames;
}

export function normalizeCustomHostname(
  value: string,
  environment: Readonly<Record<string, string | undefined>> = process.env
) {
  const hostname = value.trim().toLowerCase().replace(/\.$/, '');
  if (
    !hostnamePattern.test(hostname) ||
    hostname.includes('..') ||
    hostname.endsWith('.vercel.app') ||
    configuredPlatformHostnames(environment).has(hostname)
  ) {
    throw new SiteInvariantError(
      'Enter a valid custom hostname without a scheme, path, port, or wildcard',
      'site_domain_hostname_invalid'
    );
  }
  return hostname;
}

function serializeDomain(domain: typeof customDomains.$inferSelect) {
  return {
    id: domain.id,
    siteId: domain.siteId,
    hostname: domain.hostname,
    status: domain.status,
    verificationStatus: domain.verificationStatus,
    tlsStatus: domain.tlsStatus,
    isPrimary: domain.isPrimary,
    providerName: domain.providerName,
    dnsInstructions: domain.dnsInstructions,
    lastCheckedAt: domain.lastCheckedAt?.toISOString() ?? null,
    activatedAt: domain.activatedAt?.toISOString() ?? null,
    disabledAt: domain.disabledAt?.toISOString() ?? null,
    createdAt: domain.createdAt.toISOString(),
    updatedAt: domain.updatedAt.toISOString(),
  };
}

async function siteForDomainOperation(
  transaction: Parameters<
    Parameters<Database['transaction']>[0]
  >[0],
  input: {
    siteId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
  }
) {
  const rows = await transaction
    .select()
    .from(sites)
    .where(
      and(
        eq(sites.id, input.siteId),
        eq(sites.ownerOrganizationId, input.ownerOrganizationId),
        eq(sites.siteType, input.siteType)
      )
    )
    .limit(1)
    .for('update');
  if (!rows[0]) {
    throw new SiteInvariantError('The site was not found', 'site_not_found');
  }
  return rows[0];
}

export async function listSiteDomains(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await siteForDomainOperation(transaction, input);
      const rows = await transaction
        .select()
        .from(customDomains)
        .where(eq(customDomains.siteId, input.siteId))
        .orderBy(asc(customDomains.createdAt));
      return rows.map(serializeDomain);
    }
  );
}

export async function addSiteDomain(
  database: Database,
  provider: SiteDomainProvider,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    hostname: string;
    requestId: string;
  }
) {
  const hostname = normalizeCustomHostname(input.hostname);
  const reserved = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'domains'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await siteForDomainOperation(transaction, input);
      const now = new Date();
      const existingRows = await transaction
        .select()
        .from(customDomains)
        .where(eq(customDomains.hostname, hostname))
        .limit(1)
        .for('update');
      const existing = existingRows[0];
      let domain: typeof customDomains.$inferSelect;
      if (existing) {
        if (
          existing.siteId !== input.siteId ||
          existing.status !== 'needs_attention' ||
          existing.providerDomainId
        ) {
          throw new SiteInvariantError(
            'The custom hostname is already reserved',
            'site_domain_unavailable'
          );
        }
        const retried = await transaction
          .update(customDomains)
          .set({
            status: 'registering',
            verificationStatus: 'pending',
            tlsStatus: 'pending',
            providerName: provider.name,
            providerState: {},
            dnsInstructions: [],
            lastCheckedAt: null,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(customDomains.id, existing.id))
          .returning();
        domain = retried[0]!;
      } else {
        const inserted = await transaction
          .insert(customDomains)
          .values({
            siteId: input.siteId,
            ownerOrganizationId: input.ownerOrganizationId,
            hostname,
            status: 'registering',
            providerName: provider.name,
            createdAt: now,
            createdByUserId: input.userId,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .returning();
        domain = inserted[0]!;
      }
      await transaction.insert(domainEvents).values({
        domainId: domain.id,
        eventType: existing ? 'registration_retried' : 'reserved',
        actorType: 'user',
        actorUserId: input.userId,
        metadata: { providerName: provider.name },
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'custom_domain',
        targetId: domain.id,
        action: 'site.domain_reserved',
        requestId: input.requestId,
        afterMetadata: { hostname, status: domain.status },
      });
      return domain;
    }
  );

  let providerResult: DomainProviderState;
  try {
    providerResult = await provider.provision(hostname);
  } catch {
    await withAuthorizedRequest(
      database,
      {
        userId: input.userId,
        selectedOrganizationId: input.ownerOrganizationId,
        permissionKey: sitePermissionFor(input.siteType, 'domains'),
        requestId: input.requestId,
      },
      async ({ transaction }) => {
        const now = new Date();
        await transaction
          .update(customDomains)
          .set({
            status: 'needs_attention',
            verificationStatus: 'failed',
            tlsStatus: 'failed',
            activatedAt: null,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(
            and(
              eq(customDomains.id, reserved.id),
              eq(customDomains.siteId, input.siteId),
              eq(customDomains.status, 'registering')
            )
          );
        await transaction.insert(domainEvents).values({
          domainId: reserved.id,
          eventType: 'provider_registration_failed',
          actorType: 'user',
          actorUserId: input.userId,
          occurredAt: now,
        });
      }
    );
    throw new SiteInvariantError(
      'The domain provider could not reserve this hostname',
      'site_domain_provider_unavailable'
    );
  }

  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'domains'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await siteForDomainOperation(transaction, input);
      const rows = await transaction
        .select()
        .from(customDomains)
        .where(
          and(
            eq(customDomains.id, reserved.id),
            eq(customDomains.siteId, input.siteId),
            eq(customDomains.status, 'registering')
          )
        )
        .limit(1)
        .for('update');
      const domain = rows[0];
      if (!domain) {
        throw new SiteInvariantError(
          'The custom domain registration changed before completion',
          'site_domain_state_invalid'
        );
      }
      const now = new Date();
      const active = providerResult.verified && providerResult.tlsReady;
      const updatedRows = await transaction
        .update(customDomains)
        .set({
          status: active ? 'active' : 'awaiting_dns',
          verificationStatus: providerResult.verified
            ? 'verified'
            : 'pending',
          tlsStatus: active ? 'active' : 'pending',
          providerDomainId: providerResult.providerDomainId,
          providerState: providerResult.state ?? {},
          dnsInstructions: providerResult.dnsInstructions,
          lastCheckedAt: now,
          activatedAt: active ? now : null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(customDomains.id, domain.id))
        .returning();
      await transaction.insert(domainEvents).values({
        domainId: domain.id,
        eventType: active ? 'activated' : 'awaiting_dns',
        actorType: 'user',
        actorUserId: input.userId,
        metadata: { providerName: provider.name },
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'custom_domain',
        targetId: domain.id,
        action: 'site.domain_added',
        requestId: input.requestId,
        afterMetadata: { hostname, status: updatedRows[0]!.status },
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: input.siteId,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'domain',
        changeId: `${domain.id}:${now.toISOString()}`,
      });
      if (!active) {
        await enqueueDomainReconciliation(transaction, {
          domainId: domain.id,
          ownerOrganizationId: input.ownerOrganizationId,
          operation: 'verify',
          providerDomainId: providerResult.providerDomainId,
          reconciliationId: now.toISOString(),
        });
      }
      return serializeDomain(updatedRows[0]!);
    }
  );
}

export async function verifySiteDomain(
  database: Database,
  provider: SiteDomainProvider,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    domainId: string;
    requestId: string;
  }
) {
  const candidate = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'domains'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await siteForDomainOperation(transaction, input);
      const rows = await transaction
        .select()
        .from(customDomains)
        .where(
          and(
            eq(customDomains.id, input.domainId),
            eq(customDomains.siteId, input.siteId)
          )
        )
        .limit(1);
      const domain = rows[0];
      if (
        !domain ||
        !domain.providerDomainId ||
        ['disabled', 'removing', 'removed'].includes(domain.status)
      ) {
        throw new SiteInvariantError(
          'The custom domain cannot be verified',
          domain ? 'site_domain_state_invalid' : 'site_domain_not_found'
        );
      }
      return domain;
    }
  );
  let result: DomainProviderState;
  try {
    result = await provider.verify(
      candidate.hostname,
      candidate.providerDomainId!
    );
  } catch {
    throw new SiteInvariantError(
      'The domain provider verification is unavailable',
      'site_domain_provider_unavailable'
    );
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'domains'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await siteForDomainOperation(transaction, input);
      const rows = await transaction
        .select()
        .from(customDomains)
        .where(
          and(
            eq(customDomains.id, input.domainId),
            eq(customDomains.siteId, input.siteId)
          )
        )
        .limit(1)
        .for('update');
      const domain = rows[0];
      if (
        !domain ||
        domain.providerDomainId !== candidate.providerDomainId ||
        ['disabled', 'removing', 'removed'].includes(domain.status)
      ) {
        throw new SiteInvariantError(
          'The custom domain changed before verification completed',
          domain ? 'site_domain_state_invalid' : 'site_domain_not_found'
        );
      }
      const now = new Date();
      const active = result.verified && result.tlsReady;
      const updatedRows = await transaction
        .update(customDomains)
        .set({
          status: active ? 'active' : 'awaiting_dns',
          verificationStatus: result.verified ? 'verified' : 'pending',
          tlsStatus: active ? 'active' : result.verified ? 'provisioning' : 'pending',
          providerState: result.state ?? {},
          dnsInstructions: result.dnsInstructions,
          lastCheckedAt: now,
          activatedAt: active ? domain.activatedAt ?? now : null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(customDomains.id, domain.id))
        .returning();
      await transaction.insert(domainEvents).values({
        domainId: domain.id,
        eventType: active ? 'activated' : 'verification_checked',
        actorType: 'user',
        actorUserId: input.userId,
        metadata: {
          verified: result.verified,
          tlsReady: result.tlsReady,
        },
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'custom_domain',
        targetId: domain.id,
        action: 'site.domain_verified',
        requestId: input.requestId,
        afterMetadata: {
          status: updatedRows[0]!.status,
          verificationStatus: updatedRows[0]!.verificationStatus,
          tlsStatus: updatedRows[0]!.tlsStatus,
        },
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: input.siteId,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'domain',
        changeId: `${domain.id}:${now.toISOString()}`,
      });
      if (!active) {
        await enqueueDomainReconciliation(transaction, {
          domainId: domain.id,
          ownerOrganizationId: input.ownerOrganizationId,
          operation: 'verify',
          providerDomainId: result.providerDomainId,
          reconciliationId: now.toISOString(),
        });
      }
      return serializeDomain(updatedRows[0]!);
    }
  );
}

export async function makeSiteDomainPrimary(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    domainId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'domains'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await siteForDomainOperation(transaction, input);
      const rows = await transaction
        .select()
        .from(customDomains)
        .where(
          and(
            eq(customDomains.id, input.domainId),
            eq(customDomains.siteId, input.siteId)
          )
        )
        .limit(1)
        .for('update');
      const domain = rows[0];
      if (!domain || domain.status !== 'active') {
        throw new SiteInvariantError(
          'Only an active domain can become primary',
          domain ? 'site_domain_state_invalid' : 'site_domain_not_found'
        );
      }
      const now = new Date();
      await transaction
        .update(customDomains)
        .set({
          isPrimary: false,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(customDomains.siteId, input.siteId));
      const updated = await transaction
        .update(customDomains)
        .set({
          isPrimary: true,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(customDomains.id, domain.id))
        .returning();
      await transaction.insert(domainEvents).values({
        domainId: domain.id,
        eventType: 'made_primary',
        actorType: 'user',
        actorUserId: input.userId,
        occurredAt: now,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'custom_domain',
        targetId: domain.id,
        action: 'site.domain_made_primary',
        requestId: input.requestId,
        afterMetadata: { hostname: domain.hostname },
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: input.siteId,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'domain',
        changeId: `${domain.id}:${now.toISOString()}`,
      });
      return serializeDomain(updated[0]!);
    }
  );
}

export async function removeSiteDomain(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    domainId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'domains'),
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await siteForDomainOperation(transaction, input);
      const rows = await transaction
        .select()
        .from(customDomains)
        .where(
          and(
            eq(customDomains.id, input.domainId),
            eq(customDomains.siteId, input.siteId)
          )
        )
        .limit(1)
        .for('update');
      const domain = rows[0];
      if (!domain || domain.status === 'removed') {
        throw new SiteInvariantError(
          'The custom domain was not found',
          'site_domain_not_found'
        );
      }
      const now = new Date();
      const updated = await transaction
        .update(customDomains)
        .set({
          status: domain.providerDomainId ? 'removing' : 'removed',
          verificationStatus: domain.providerDomainId
            ? domain.verificationStatus
            : 'pending',
          tlsStatus: domain.providerDomainId ? domain.tlsStatus : 'pending',
          isPrimary: false,
          activatedAt: null,
          disabledAt: domain.providerDomainId ? null : now,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(customDomains.id, domain.id))
        .returning();
      if (domain.status !== 'removing') {
        await transaction.insert(domainEvents).values({
          domainId: domain.id,
          eventType: 'removal_requested',
          actorType: 'user',
          actorUserId: input.userId,
          occurredAt: now,
        });
      }
      if (!domain.providerDomainId) {
        await transaction.insert(domainEvents).values({
          domainId: domain.id,
          eventType: 'removed',
          actorType: 'system',
          occurredAt: now,
        });
      } else {
        await enqueueDomainReconciliation(transaction, {
          domainId: domain.id,
          ownerOrganizationId: input.ownerOrganizationId,
          operation: 'remove',
          providerDomainId: domain.providerDomainId,
          reconciliationId: now.toISOString(),
        });
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'custom_domain',
        targetId: domain.id,
        action: 'site.domain_removal_requested',
        requestId: input.requestId,
        beforeMetadata: {
          hostname: domain.hostname,
          isPrimary: domain.isPrimary,
        },
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: input.siteId,
        ownerOrganizationId: input.ownerOrganizationId,
        reason: 'domain',
        changeId: `${domain.id}:${now.toISOString()}`,
      });
      return serializeDomain(updated[0]!);
    }
  );
}

export function createSiteDomainReconciliationHandler(
  database: Database,
  providerFactory: () => SiteDomainProvider
): OutboxJobHandler {
  return async (job) => {
    if (
      job.type !== 'sites.domain.reconcile' ||
      job.schemaVersion !== 1 ||
      job.aggregateType !== 'custom_domain'
    ) {
      return {
        outcome: 'failed',
        errorCode: 'site_domain_reconciliation_job_invalid',
        retryable: false,
      };
    }
    const parsed = domainReconciliationPayloadSchema.safeParse(job.payload);
    if (!parsed.success) {
      return {
        outcome: 'failed',
        errorCode: 'site_domain_reconciliation_payload_invalid',
        retryable: false,
      };
    }
    const domainRows = await database
      .select()
      .from(customDomains)
      .where(eq(customDomains.id, job.aggregateId))
      .limit(1);
    const domain = domainRows[0];
    if (
      !domain ||
      domain.ownerOrganizationId !== job.organizationId ||
      domain.providerDomainId !== parsed.data.providerDomainId
    ) {
      return { outcome: 'cancelled' };
    }
    if (
      parsed.data.operation === 'verify' &&
      (domain.status === 'active' ||
        ['disabled', 'removing', 'removed'].includes(domain.status))
    ) {
      return { outcome: 'succeeded' };
    }
    if (
      parsed.data.operation === 'remove' &&
      domain.status !== 'removing'
    ) {
      return { outcome: 'cancelled' };
    }

    let provider: SiteDomainProvider;
    try {
      provider = providerFactory();
    } catch {
      return {
        outcome: 'failed',
        errorCode: 'site_domain_provider_unavailable',
        retryable: true,
      };
    }

    if (parsed.data.operation === 'remove') {
      try {
        await provider.remove(domain.hostname, parsed.data.providerDomainId);
      } catch {
        if (job.attemptCount >= job.maxAttempts) {
          await database
            .update(customDomains)
            .set({
              status: 'needs_attention',
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(customDomains.id, domain.id),
                eq(customDomains.status, 'removing')
              )
            );
        }
        return {
          outcome: 'failed',
          errorCode: 'site_domain_provider_unavailable',
          retryable: true,
        };
      }
      await database.transaction(async (transaction) => {
        const currentRows = await transaction
          .select()
          .from(customDomains)
          .where(eq(customDomains.id, domain.id))
          .limit(1)
          .for('update');
        const current = currentRows[0];
        if (
          !current ||
          current.status !== 'removing' ||
          current.providerDomainId !== parsed.data.providerDomainId
        ) {
          return;
        }
        const now = new Date();
        await transaction
          .update(customDomains)
          .set({
            status: 'removed',
            verificationStatus: 'pending',
            tlsStatus: 'pending',
            isPrimary: false,
            activatedAt: null,
            disabledAt: now,
            updatedAt: now,
          })
          .where(eq(customDomains.id, current.id));
        await transaction.insert(domainEvents).values({
          domainId: current.id,
          eventType: 'provider_removal_reconciled',
          actorType: 'system',
          occurredAt: now,
        });
      });
      return { outcome: 'succeeded' };
    }

    let result: DomainProviderState;
    try {
      result = await provider.verify(
        domain.hostname,
        parsed.data.providerDomainId
      );
    } catch {
      if (job.attemptCount >= job.maxAttempts) {
        await database
          .update(customDomains)
          .set({
            status: 'needs_attention',
            verificationStatus: 'failed',
            tlsStatus: 'failed',
            activatedAt: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(customDomains.id, domain.id),
              eq(customDomains.providerDomainId, parsed.data.providerDomainId)
            )
          );
      }
      return {
        outcome: 'failed',
        errorCode: 'site_domain_provider_unavailable',
        retryable: true,
      };
    }

    const active = result.verified && result.tlsReady;
    await database.transaction(async (transaction) => {
      const currentRows = await transaction
        .select()
        .from(customDomains)
        .where(eq(customDomains.id, domain.id))
        .limit(1)
        .for('update');
      const current = currentRows[0];
      if (
        !current ||
        current.providerDomainId !== parsed.data.providerDomainId ||
        ['disabled', 'removing', 'removed'].includes(current.status)
      ) {
        return;
      }
      const exhausted = !active && job.attemptCount >= job.maxAttempts;
      const now = new Date();
      await transaction
        .update(customDomains)
        .set({
          status: active
            ? 'active'
            : exhausted
              ? 'needs_attention'
              : result.verified
                ? 'certificate_pending'
                : 'awaiting_dns',
          verificationStatus: result.verified
            ? 'verified'
            : exhausted
              ? 'failed'
              : 'pending',
          tlsStatus: active
            ? 'active'
            : result.verified
              ? exhausted
                ? 'failed'
                : 'provisioning'
              : 'pending',
          providerState: result.state ?? {},
          dnsInstructions: result.dnsInstructions,
          lastCheckedAt: now,
          activatedAt: active ? current.activatedAt ?? now : null,
          updatedAt: now,
        })
        .where(eq(customDomains.id, current.id));
      await transaction.insert(domainEvents).values({
        domainId: current.id,
        eventType: active
          ? 'reconciliation_activated'
          : exhausted
            ? 'reconciliation_exhausted'
            : 'reconciliation_checked',
        actorType: 'system',
        metadata: {
          verified: result.verified,
          tlsReady: result.tlsReady,
          attempt: job.attemptCount,
        },
        occurredAt: now,
      });
      await enqueueSiteResolutionInvalidation(transaction, {
        siteId: current.siteId,
        ownerOrganizationId: current.ownerOrganizationId,
        reason: 'domain',
        changeId: `${current.id}:${now.toISOString()}`,
      });
    });
    return active
      ? { outcome: 'succeeded' }
      : {
          outcome: 'failed',
          errorCode: 'site_domain_not_ready',
          retryable: true,
        };
  };
}
