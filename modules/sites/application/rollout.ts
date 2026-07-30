import { z } from 'zod';

const rolloutModeSchema = z.enum(['off', 'all', 'organization_allowlist']);

export function isNormaSitesPublicRuntimeEnabled(
  ownerOrganizationId: string,
  environment: Readonly<Record<string, string | undefined>> = process.env
) {
  const fallback = environment.NODE_ENV === 'production' ? 'off' : 'all';
  const parsed = rolloutModeSchema.safeParse(
    environment.NORMA_SITES_PUBLIC_ROLLOUT?.trim() || fallback
  );
  if (!parsed.success || parsed.data === 'off') return false;
  if (parsed.data === 'all') return true;
  const organizationIds = new Set(
    (environment.NORMA_SITES_PUBLIC_ORGANIZATION_IDS ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter((value) => z.uuid().safeParse(value).success)
  );
  return organizationIds.has(ownerOrganizationId.toLowerCase());
}
