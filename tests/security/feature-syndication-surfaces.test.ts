import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import { routes } from '@/lib/network-builder/routes';

const source = (path: string) =>
  readFileSync(resolve(process.cwd(), path), 'utf8');

describe('feature syndication browser boundaries', () => {
  it('exposes App Marketplace as a permission-gated production tool', () => {
    const organizationId = '3b0db4e4-44f2-4758-95b2-124ffda98e5a';
    const item = distributorAdminNav(organizationId).find(
      ({ href }) => href === routes.distributorFeatures(organizationId)
    );

    expect(item).toMatchObject({
      label: 'App Marketplace',
      requiredPermission: 'distributor.configuration.read',
      section: 'Tools',
      verticalKey: 'app_marketplace',
    });
    expect(item?.prototypeOnly).not.toBe(true);
  });

  it('protects Agency policy writes and requires an explicit revocation confirmation set', () => {
    const route = source(
      'app/api/v1/organizations/[organizationId]/distributors/[distributorId]/features/route.ts'
    );
    expect(route).toContain("request.headers.get('origin')");
    expect(route).toContain('getSession()');
    expect(route).toContain('Idempotency-Key');
    expect(route).toContain('confirmedRevokedFeatureKeys');
    expect(route).toContain('.strict()');
  });

  it('protects product-level provider reconciliation with session, origin, and UUID idempotency checks', () => {
    const route = source(
      'app/api/v1/distributors/[distributorId]/features/reconcile/route.ts'
    );
    expect(route).toContain("request.headers.get('origin')");
    expect(route).toContain('getSession()');
    expect(route).toContain("request.headers.get('idempotency-key')");
    expect(route).toContain('z.uuid().safeParse(idempotencyKey)');
  });

  it('exposes labelled Agency impact, transfer, history, and app-state controls', () => {
    const agency = source('components/admin/agency-feature-manager.tsx');
    expect(agency).toContain('aria-labelledby="revocation-impact-title"');
    expect(agency).toContain('htmlFor="agency-feature-transfer"');
    expect(agency).toContain('aria-label={`Allow ${item.name}`}');
    expect(agency).toContain('<time');

    const marketplace = source(
      'components/distributor/app-marketplace-editor.tsx'
    );
    expect(marketplace).toContain('aria-pressed={previewMode === mode}');
    expect(marketplace).toContain('aria-pressed={app.state === state}');
    expect(marketplace).toContain('aria-label={`Move ${app.name} up`}');
    expect(marketplace).toContain('aria-label={`Move ${app.name} down`}');
  });
});
