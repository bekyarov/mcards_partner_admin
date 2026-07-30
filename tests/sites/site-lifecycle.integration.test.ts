import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import type { Database } from '../../lib/db';
import { syncSystemAuthorizationCatalog } from '../../db/seeds/authorization-catalog';
import {
  createSite,
  createSitePreviewGrant,
  claimSitePlatformRoute,
  addSiteDomain,
  adoptGovernedSitePackageVersion,
  cancelSiteModerationSubmission,
  createGovernedSitePackage,
  createSiteAsset,
  createSiteContentEntry,
  createSiteContentEntryVersion,
  createSiteDomainReconciliationHandler,
  decideSiteModerationSubmission,
  getSite,
  getSiteForOwner,
  getSiteModerationSubmissionPreview,
  listSiteVersions,
  listGovernedSitePackages,
  listSiteContentEntries,
  listSiteDomains,
  loadCurrentSiteThumbnail,
  overrideGovernedSiteField,
  publishSiteDraft,
  makeSiteDomainPrimary,
  removeSiteDomain,
  publishGovernedSitePackage,
  resolvePublicSiteByHostname,
  resolvePublicSiteByPlatformPath,
  resolveSitePreviewGrant,
  revokeSitePreviewGrant,
  rollbackSiteVersion,
  saveSiteDraft,
  scanAndProcessSiteAsset,
  deleteSiteAsset,
  submitSiteForReview,
} from '../../modules/sites';
import type {
  SiteAssetScanner,
  SiteAssetStorage,
} from '../../modules/sites';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  agency: 'a9400000-0000-4000-8000-000000000001',
  distributor: 'd9400000-0000-4000-8000-000000000001',
  unrelatedDistributor: 'd9400000-0000-4000-8000-000000000002',
  agencyOwner: 'c9400000-0000-4000-8000-000000000001',
  distributorOwner: 'c9400000-0000-4000-8000-000000000002',
  unrelatedOwner: 'c9400000-0000-4000-8000-000000000003',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await syncSystemAuthorizationCatalog(database);
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values
      ('${id.agencyOwner}', 'norma-agency@example.test', 'active'),
      ('${id.distributorOwner}', 'norma-distributor@example.test', 'active'),
      ('${id.unrelatedOwner}', 'norma-unrelated@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values
      ('${id.agency}', 'partner', 'Norma Agency', 'norma-agency'),
      ('${id.distributor}', 'distributor', 'Norma Distributor', 'norma-distributor'),
      ('${id.unrelatedDistributor}', 'distributor', 'Other Distributor', 'other-distributor');

    insert into app.organization_relationships (
      id, type, parent_organization_id, child_organization_id, status, valid_from
    ) values (
      'e9400000-0000-4000-8000-000000000001',
      'governs', '${id.agency}', '${id.distributor}', 'active', '2026-01-01'
    );

    insert into app.organization_memberships (
      id, user_id, organization_id, status, valid_from
    ) values
      (
        'b9400000-0000-4000-8000-000000000001',
        '${id.agencyOwner}', '${id.agency}', 'active', '2026-01-01'
      ),
      (
        'b9400000-0000-4000-8000-000000000002',
        '${id.distributorOwner}', '${id.distributor}', 'active', '2026-01-01'
      ),
      (
        'b9400000-0000-4000-8000-000000000003',
        '${id.unrelatedOwner}', '${id.unrelatedDistributor}', 'active', '2026-01-01'
      );
    insert into app.membership_roles (membership_id, role_template_id)
    values
      (
        'b9400000-0000-4000-8000-000000000001',
        '20000000-0000-4000-8000-000000000001'
      ),
      (
        'b9400000-0000-4000-8000-000000000002',
        '30000000-0000-4000-8000-000000000001'
      ),
      (
        'b9400000-0000-4000-8000-000000000003',
        '30000000-0000-4000-8000-000000000001'
      );
    insert into app.membership_access_scopes (membership_id, scope_type)
    values
      ('b9400000-0000-4000-8000-000000000001', 'all_governed'),
      ('b9400000-0000-4000-8000-000000000002', 'organization_only'),
      ('b9400000-0000-4000-8000-000000000003', 'organization_only');
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('NS01 site lifecycle', () => {
  it('creates one durable Agency and Distributor site from compatible presets', async () => {
    const agency = await createSite(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      requestId: 'norma-create-agency',
    });
    expect(agency).toMatchObject({
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      publicationStatus: 'published',
      slug: 'norma-agency',
      platformPath: '/networks/norma-agency',
      preset: { key: 'agency_acquisition', version: 1 },
      draft: { revision: 1, schemaVersion: 1 },
    });
    expect(
      agency.draft.document.pages.find(({ pageType }) => pageType === 'home')
        ?.seo.title
    ).toBe('Norma Agency');
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-agency',
      })
    ).resolves.toMatchObject({
      kind: 'page',
      pagePath: '/',
      page: {
        seo: { title: 'Norma Agency — Coming soon', indexable: false },
      },
    });
    await expect(
      getSiteForOwner(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'agency',
        requestId: 'norma-read-agency-builder',
      })
    ).resolves.toMatchObject({
      id: agency.id,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
    });

    const distributor = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-create-distributor',
    });
    expect(distributor).toMatchObject({
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      publicationStatus: 'published',
      slug: 'norma-distributor',
      preset: { key: 'distributor_general', version: 1 },
      draft: { revision: 1 },
    });
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-distributor',
      })
    ).resolves.toMatchObject({
      kind: 'page',
      page: {
        seo: { title: 'Norma Distributor — Coming soon', indexable: false },
      },
    });

    await expect(
      createSite(database, {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        requestId: 'norma-create-distributor-replay',
      })
    ).resolves.toMatchObject({ id: distributor.id, draft: { revision: 1 } });

    const policies = await client.query<{
      organization_id: string;
      mode: string;
    }>(`
      select organization_id, mode
        from app.site_publishing_policies
       where organization_id in ('${id.agency}', '${id.distributor}')
       order by organization_id
    `);
    expect(policies.rows).toEqual([
      { organization_id: id.agency, mode: 'direct' },
      { organization_id: id.distributor, mode: 'agency_approval' },
    ]);
    const defaultRoutes = await client.query<{
      normalized_path: string;
      is_primary: boolean;
    }>(`
      select normalized_path, is_primary
        from app.route_claims
       where site_id in ('${agency.id}', '${distributor.id}')
       order by normalized_path
    `);
    expect(defaultRoutes.rows).toEqual([
      {
        normalized_path: '/networks/norma-agency',
        is_primary: true,
      },
      {
        normalized_path: '/networks/norma-distributor',
        is_primary: true,
      },
    ]);
  });

  it('saves normalized drafts with optimistic concurrency and idempotent replay', async () => {
    const current = await getSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: (
        await createSite(database, {
          userId: id.distributorOwner,
          ownerOrganizationId: id.distributor,
          siteType: 'distributor',
          requestId: 'norma-load-distributor',
        })
      ).id,
      requestId: 'norma-get-distributor',
    });
    const document = structuredClone(current.draft.document);
    const home = document.pages.find(({ pageType }) => pageType === 'home')!;
    home.seo.description = 'A durable public site draft.';

    const saved = await saveSiteDraft(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: current.id,
      expectedRevision: current.draft.revision,
      document,
      requestId: 'norma-save-distributor',
    });
    expect(saved.draft).toMatchObject({ revision: 2, document });

    await expect(
      saveSiteDraft(database, {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        siteId: current.id,
        expectedRevision: 1,
        document,
        requestId: 'norma-save-replay',
      })
    ).resolves.toMatchObject({ draft: { revision: 2 } });

    const conflicting = structuredClone(document);
    conflicting.pages[0]!.seo.description = 'A stale conflicting edit.';
    await expect(
      saveSiteDraft(database, {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        siteId: current.id,
        expectedRevision: 1,
        document: conflicting,
        requestId: 'norma-save-conflict',
      })
    ).rejects.toMatchObject({ code: 'site_revision_conflict' });
  });

  it('denies cross-tenant reads and incompatible owner/site types', async () => {
    const distributor = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-cross-tenant-target',
    });
    await expect(
      getSite(database, {
        userId: id.unrelatedOwner,
        ownerOrganizationId: id.unrelatedDistributor,
        siteType: 'distributor',
        siteId: distributor.id,
        requestId: 'norma-cross-tenant-read',
      })
    ).rejects.toMatchObject({ code: 'site_not_found' });

    await expect(
      createSite(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'distributor',
        requestId: 'norma-owner-type-mismatch',
      })
    ).rejects.toMatchObject({ code: 'site_owner_type_mismatch' });

    await expect(
      client.exec(`
        insert into app.sites (
          owner_organization_id, site_type, capability_profile_key,
          capability_profile_version, created_by_user_id, updated_by_user_id
        ) values (
          '${id.agency}', 'distributor', 'distributor_general', 1,
          '${id.agencyOwner}', '${id.agencyOwner}'
        )
      `)
    ).rejects.toThrow(/site type must match/);
  });

  it('pins content versions and Agency governance until explicit Distributor adoption', async () => {
    const distributor = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-resources-site',
    });
    const content = await createSiteContentEntry(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: distributor.id,
      entryType: 'contact_profile',
      name: 'Public support',
      value: { email: 'support@norma.example' },
      requestId: 'norma-content-create',
    });
    const secondVersion = await createSiteContentEntryVersion(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: distributor.id,
      entryId: content.id,
      expectedCurrentVersionId: content.currentVersion.id,
      value: { email: 'hello@norma.example' },
      requestId: 'norma-content-version',
    });
    const entries = await listSiteContentEntries(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: distributor.id,
      requestId: 'norma-content-list',
    });
    expect(entries[0]?.currentVersion?.id).toBe(secondVersion.id);
    expect(distributor.draft.document.footer.supportContentEntry).toBeUndefined();

    const packageDraft = await createGovernedSitePackage(database, {
      userId: id.agencyOwner,
      ownerAgencyOrganizationId: id.agency,
      name: 'Distributor brand guardrails',
      document: {
        schemaVersion: 1,
        fields: [
          {
            key: 'primary',
            selector: { scope: 'theme', path: 'colors.primary' },
            ownership: 'overrideable',
            value: '#111827',
          },
          {
            key: 'secondary',
            selector: { scope: 'theme', path: 'colors.secondary' },
            ownership: 'locked',
            value: '#1f2937',
          },
        ],
      },
      requestId: 'norma-package-create',
    });
    const packageVersion = await publishGovernedSitePackage(database, {
      userId: id.agencyOwner,
      ownerAgencyOrganizationId: id.agency,
      packageId: packageDraft.id,
      expectedDraftRevision: packageDraft.draft.revision,
      requestId: 'norma-package-publish',
    });
    const visible = await listGovernedSitePackages(database, {
      userId: id.distributorOwner,
      selectedOrganizationId: id.distributor,
      actorSiteType: 'distributor',
      ownerAgencyOrganizationId: id.agency,
      requestId: 'norma-package-list-distributor',
    });
    expect(visible[0]).toMatchObject({
      id: packageDraft.id,
      currentVersion: { id: packageVersion.id },
      draft: undefined,
    });
    const adopted = await adoptGovernedSitePackageVersion(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      ownerAgencyOrganizationId: id.agency,
      siteId: distributor.id,
      packageId: packageDraft.id,
      packageVersionId: packageVersion.id,
      expectedDraftRevision: distributor.draft.revision,
      requestId: 'norma-package-adopt',
    });
    expect(adopted.draft.document.theme.colors).toMatchObject({
      primary: '#111827',
      secondary: '#1f2937',
    });
    const overridden = await overrideGovernedSiteField(database, {
      userId: id.distributorOwner,
      distributorOrganizationId: id.distributor,
      siteId: distributor.id,
      expectedDraftRevision: adopted.draft.revision,
      target: { scope: 'theme', path: 'colors.primary' },
      value: '#0f766e',
      requestId: 'norma-package-override',
    });
    expect(overridden.draft.document.theme.colors.primary).toBe('#0f766e');
    const illegal = structuredClone(overridden.draft.document);
    illegal.theme.colors.secondary = '#000000';
    await expect(
      saveSiteDraft(database, {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        siteId: distributor.id,
        expectedRevision: overridden.draft.revision,
        document: illegal,
        requestId: 'norma-package-locked-edit',
      })
    ).rejects.toMatchObject({
      code: 'site_governed_field_change_forbidden',
    });
  });

  it('processes private image derivatives and protects referenced assets from deletion', async () => {
    const distributor = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-asset-site',
    });
    const sourceBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const objects = new Map<string, Uint8Array>();
    const storage: SiteAssetStorage = {
      bucket: 'test-private-sites',
      async createUploadGrant(objectKey) {
        return {
          objectKey,
          token: 'test-upload-token',
          signedUrl: 'https://storage.example/upload',
          expiresInSeconds: 7_200,
        };
      },
      async putPrivate(input) {
        objects.set(input.objectKey, input.bytes);
      },
      async getPrivate(objectKey) {
        const value = objects.get(objectKey);
        if (!value) throw new Error('missing object');
        return value;
      },
      async removePrivate(objectKeys) {
        objectKeys.forEach((key) => objects.delete(key));
      },
      async createReadUrl(objectKey) {
        return `https://storage.example/read/${objectKey}`;
      },
    };
    const scanner: SiteAssetScanner = {
      async scan() {
        return { clean: true, evidenceReference: 'scan:test:clean' };
      },
    };
    const created = await createSiteAsset(
      database,
      {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        siteId: distributor.id,
        kind: 'image',
        fileName: 'hero.png',
        mimeType: 'image/png',
        byteSize: sourceBytes.byteLength,
        checksum: createHash('sha256').update(sourceBytes).digest('hex'),
        requestId: 'norma-asset-create',
      },
      { storage, scanner }
    );
    objects.set(created.uploadGrant.objectKey, sourceBytes);
    const ready = await scanAndProcessSiteAsset(
      database,
      {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        siteId: distributor.id,
        assetId: created.asset.id,
        requestId: 'norma-asset-process',
      },
      { storage, scanner }
    );
    expect(ready).toMatchObject({
      status: 'ready',
      scanStatus: 'clean',
      mimeType: 'image/webp',
      metadata: { metadataStripped: true },
    });
    const current = await getSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: distributor.id,
      requestId: 'norma-asset-draft',
    });
    const document = structuredClone(current.draft.document);
    const hero = document.pages
      .flatMap(({ sections }) => sections)
      .find(({ type }) => type === 'hero')!;
    hero.content.media = {
      asset: {
        assetId: created.asset.id,
        alt: 'Norma program card',
      },
    };
    const saved = await saveSiteDraft(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: distributor.id,
      expectedRevision: current.draft.revision,
      document,
      requestId: 'norma-asset-reference',
    });
    await expect(
      deleteSiteAsset(
        database,
        {
          userId: id.distributorOwner,
          ownerOrganizationId: id.distributor,
          siteType: 'distributor',
          siteId: distributor.id,
          assetId: created.asset.id,
          requestId: 'norma-asset-delete-protected',
        },
        { storage, scanner }
      )
    ).rejects.toMatchObject({ code: 'site_asset_in_use' });
    expect(saved.draft.revision).toBeGreaterThan(current.draft.revision);
  });

  it('enforces single-step draft revisions in PostgreSQL', async () => {
    const distributor = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-revision-guard-target',
    });
    await expect(
      client.exec(`
        update app.site_drafts
           set revision = revision + 2
         where site_id = '${distributor.id}'
      `)
    ).rejects.toThrow(/revision must advance once/);
  });

  it('publishes immutable Agency bundles idempotently and rolls back by republication', async () => {
    const current = await createSite(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      requestId: 'norma-publication-target',
    });
    const document = structuredClone(current.draft.document);
    const replacePlaceholders = (value: unknown): unknown => {
      if (typeof value === 'string') {
        return value
          .replace(
            'preset-placeholder-replace-before-publish',
            'consent-record-2026-07'
          )
          .replace('support@example.com', 'hello@norma.test')
          .replace(
            'Replace this placeholder with the approved legal disclosure before publication.',
            'This approved disclosure governs the public application process.'
          )
          .replace(
            'Update this answer with the approved eligibility and audience information.',
            'The approved audience and eligibility rules are described here.'
          )
          .replace(
            'Add approved public content here.',
            'This is approved public program content.'
          );
      }
      if (Array.isArray(value)) return value.map(replacePlaceholders);
      if (typeof value !== 'object' || value === null) return value;
      for (const [key, nested] of Object.entries(value)) {
        (value as Record<string, unknown>)[key] =
          replacePlaceholders(nested);
      }
      return value;
    };
    replacePlaceholders(document);
    const signup = document.pages.find(
      ({ pageType }) => pageType === 'signup'
    )!;
    const hero = signup.sections.find(({ type }) => type === 'hero')!;
    (
      hero.content.primaryCta as {
        destination: { type: string; url?: string };
      }
    ).destination = {
      type: 'external',
      url: 'https://apply.norma.test/start',
    };

    const saved = await saveSiteDraft(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: current.id,
      expectedRevision: current.draft.revision,
      document,
      requestId: 'norma-publication-content',
    });
    const idempotencyKey = 'f9400000-0000-4000-8000-000000000001';
    const published = await publishSiteDraft(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: current.id,
      expectedDraftRevision: saved.draft.revision,
      reason: 'Initial public release',
      requestId: 'norma-publish',
      idempotencyKey,
    });
    expect(published).toMatchObject({
      replayed: false,
      version: {
        versionNumber: 2,
        sourceDraftRevision: saved.draft.revision,
        publishReason: 'Initial public release',
      },
    });
    await expect(
      publishSiteDraft(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'agency',
        siteId: current.id,
        expectedDraftRevision: saved.draft.revision,
        reason: 'Initial public release',
        requestId: 'norma-publish-replay',
        idempotencyKey,
      })
    ).resolves.toMatchObject({
      replayed: true,
      version: { id: published.version.id, versionNumber: 2 },
    });

    const changedDocument = structuredClone(saved.draft.document);
    changedDocument.pages[0]!.seo.description =
      'A second approved public release.';
    const changed = await saveSiteDraft(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: current.id,
      expectedRevision: saved.draft.revision,
      document: changedDocument,
      requestId: 'norma-second-draft',
    });
    const second = await publishSiteDraft(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: current.id,
      expectedDraftRevision: changed.draft.revision,
      reason: 'Second release',
      requestId: 'norma-second-publish',
      idempotencyKey: 'f9400000-0000-4000-8000-000000000002',
    });
    expect(second.version.versionNumber).toBe(3);

    const rollback = await rollbackSiteVersion(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: current.id,
      targetVersionId: published.version.id,
      expectedDraftRevision: changed.draft.revision,
      reason: 'Restore the initial approved release',
      requestId: 'norma-rollback',
      idempotencyKey: 'f9400000-0000-4000-8000-000000000003',
    });
    expect(rollback.version).toMatchObject({
      versionNumber: 4,
      rollbackOfVersionId: published.version.id,
      sourceDraftRevision: changed.draft.revision + 1,
    });
    const versions = await listSiteVersions(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: current.id,
      requestId: 'norma-version-history',
    });
    expect(versions.map(({ versionNumber }) => versionNumber)).toEqual([
      4, 3, 2, 1,
    ]);
    expect(versions[0]!.contentHash).toBe(versions[2]!.contentHash);
    const thumbnailPublications = await client.query<{
      version_id: string;
      status: string;
    }>(`
      select version_id, status
        from app.site_version_thumbnails
       where site_id = '${current.id}'
       order by created_at
    `);
    expect(thumbnailPublications.rows).toEqual([
      { version_id: published.version.id, status: 'pending' },
      { version_id: second.version.id, status: 'pending' },
      { version_id: rollback.version.id, status: 'pending' },
    ]);
    const thumbnailJobs = await client.query<{ count: number }>(`
      select count(*)::integer count
        from internal.outbox_jobs
       where type = 'sites.thumbnail.capture'
         and aggregate_id in (
           '${published.version.id}',
           '${second.version.id}',
           '${rollback.version.id}'
         )
    `);
    expect(thumbnailJobs.rows[0]?.count).toBe(3);

    // Existing publications created before the thumbnail migration are
    // reconciled idempotently when their overview is first loaded.
    await client.exec(`
      delete from internal.outbox_jobs
       where idempotency_key = 'sites.thumbnail.capture:${rollback.version.id}';
      delete from app.site_version_thumbnails
       where version_id = '${rollback.version.id}';
    `);
    await expect(
      loadCurrentSiteThumbnail(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'agency',
        requestId: 'norma-thumbnail-backfill',
      })
    ).resolves.toMatchObject({
      publishedVersionId: rollback.version.id,
      thumbnail: { status: 'pending', url: null },
    });
    const reconciledThumbnail = await client.query<{ count: number }>(`
      select count(*)::integer count
        from app.site_version_thumbnails thumbnail
        join internal.outbox_jobs job
          on job.aggregate_id = thumbnail.version_id::text
       where thumbnail.version_id = '${rollback.version.id}'
         and job.type = 'sites.thumbnail.capture'
    `);
    expect(reconciledThumbnail.rows[0]?.count).toBe(1);
  });

  it('requires moderation for the default Distributor publication policy', async () => {
    const distributor = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-moderated-publication-target',
    });
    await expect(
      publishSiteDraft(database, {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteType: 'distributor',
        siteId: distributor.id,
        expectedDraftRevision: distributor.draft.revision,
        requestId: 'norma-moderated-publication',
        idempotencyKey: 'f9400000-0000-4000-8000-000000000004',
      })
    ).rejects.toMatchObject({ code: 'site_moderation_required' });
  });

  it('claims canonical routes, preserves aliases, and resolves only published bundles', async () => {
    const agency = await createSite(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      requestId: 'norma-route-target',
    });
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-agency',
      })
    ).resolves.toMatchObject({
      kind: 'page',
      pagePath: '/',
      canonicalBasePath: '/networks/norma-agency',
    });
    await expect(
      claimSitePlatformRoute(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'agency',
        siteId: agency.id,
        slug: 'norma-agency-site',
        requestId: 'norma-route-change-without-confirmation',
      })
    ).rejects.toMatchObject({
      code: 'site_route_change_confirmation_required',
    });
    const initial = await claimSitePlatformRoute(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      slug: 'norma-agency-site',
      confirmPublishedRouteChange: true,
      requestId: 'norma-route-claim',
    });
    expect(initial).toMatchObject({
      path: '/networks/norma-agency-site',
      claimType: 'primary',
      isPrimary: true,
    });
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-agency/legal',
      })
    ).resolves.toEqual({
      kind: 'redirect',
      destinationPath: '/networks/norma-agency-site/legal',
      permanent: true,
    });
    const renamed = await claimSitePlatformRoute(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      slug: 'norma-agency-renamed',
      confirmPublishedRouteChange: true,
      requestId: 'norma-route-change',
    });
    expect(renamed.path).toBe('/networks/norma-agency-renamed');
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-agency-site/legal',
      })
    ).resolves.toEqual({
      kind: 'redirect',
      destinationPath: '/networks/norma-agency-renamed/legal',
      permanent: true,
    });
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-agency-renamed/not-a-page',
      })
    ).resolves.toMatchObject({ kind: 'page_not_found' });
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/not-reserved',
      })
    ).resolves.toEqual({ kind: 'unknown' });
  });

  it('previews an immutable exact draft snapshot and supports revocation', async () => {
    const agency = await createSite(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      requestId: 'norma-preview-target',
    });
    const grant = await createSitePreviewGrant(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      expectedDraftRevision: agency.draft.revision,
      lifetimeMinutes: 10,
      requestId: 'norma-preview-create',
    });
    expect(grant.token).toHaveLength(43);

    const changedDocument = structuredClone(agency.draft.document);
    const originalTitle = changedDocument.pages[0]!.seo.title;
    changedDocument.pages[0]!.seo.title = 'Changed after preview';
    await saveSiteDraft(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      expectedRevision: agency.draft.revision,
      document: changedDocument,
      requestId: 'norma-preview-later-edit',
    });
    const preview = await resolveSitePreviewGrant(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      grantId: grant.id,
      token: grant.token,
      requestId: 'norma-preview-resolve',
    });
    expect(preview.grant.draftRevision).toBe(agency.draft.revision);
    expect(preview.bundle.pagesByPath['/']!.seo.title).toBe(originalTitle);
    expect(preview.bundle.pagesByPath['/']!.metadata.indexable).toBe(false);
    expect(preview.directives).toEqual({
      robots: 'noindex, nofollow, noarchive',
      allowCustomDomainRedirect: false,
    });

    await revokeSitePreviewGrant(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      grantId: grant.id,
      requestId: 'norma-preview-revoke',
    });
    await expect(
      resolveSitePreviewGrant(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'agency',
        siteId: agency.id,
        grantId: grant.id,
        token: grant.token,
        requestId: 'norma-preview-after-revoke',
      })
    ).rejects.toMatchObject({ code: 'site_preview_not_found' });
  });

  it('activates and removes an exact-host custom domain without exposing drafts', async () => {
    const agency = await createSite(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      requestId: 'norma-domain-target',
    });
    const provider = {
      name: 'test-provider',
      async provision(hostname: string) {
        return {
          providerDomainId: `provider:${hostname}`,
          verified: false,
          tlsReady: false,
          dnsInstructions: [
            {
              type: 'CNAME' as const,
              name: hostname,
              value: 'sites.example.test',
              purpose: 'Public routing',
            },
          ],
        };
      },
      async verify(hostname: string) {
        return {
          providerDomainId: `provider:${hostname}`,
          verified: true,
          tlsReady: true,
          dnsInstructions: [],
        };
      },
      async remove() {},
    };
    const added = await addSiteDomain(database, provider, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      hostname: 'public.norma.test',
      requestId: 'norma-domain-add',
    });
    expect(added).toMatchObject({
      hostname: 'public.norma.test',
      status: 'awaiting_dns',
      verificationStatus: 'pending',
    });
    await expect(
      resolvePublicSiteByHostname(database, {
        hostname: 'public.norma.test',
        pathname: '/',
      })
    ).resolves.toEqual({ kind: 'unknown' });
    const reconcile = createSiteDomainReconciliationHandler(
      database,
      () => provider
    );
    await expect(
      reconcile({
        id: 'fa400000-0000-4000-8000-000000000001',
        type: 'sites.domain.reconcile',
        schemaVersion: 1,
        aggregateType: 'custom_domain',
        aggregateId: added.id,
        organizationId: id.agency,
        payload: {
          operation: 'verify',
          providerDomainId: 'provider:public.norma.test',
        },
        idempotencyKey: 'norma-domain-reconcile',
        attemptCount: 1,
        maxAttempts: 24,
        workerId: 'norma-test-worker',
      })
    ).resolves.toEqual({ outcome: 'succeeded' });
    const active = (
      await listSiteDomains(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      requestId: 'norma-domain-list-active',
    })
    ).find(({ id: domainId }) => domainId === added.id)!;
    expect(active).toMatchObject({
      status: 'active',
      verificationStatus: 'verified',
      tlsStatus: 'active',
    });
    await makeSiteDomainPrimary(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      domainId: added.id,
      requestId: 'norma-domain-primary',
    });
    await expect(
      resolvePublicSiteByHostname(database, {
        hostname: 'public.norma.test',
        pathname: '/legal',
      })
    ).resolves.toMatchObject({
      kind: 'page',
      pagePath: '/legal',
      canonicalBasePath: '',
    });
    const removing = await removeSiteDomain(database, {
      userId: id.agencyOwner,
      ownerOrganizationId: id.agency,
      siteType: 'agency',
      siteId: agency.id,
      domainId: added.id,
      requestId: 'norma-domain-remove',
    });
    expect(removing.status).toBe('removing');
    await expect(
      resolvePublicSiteByHostname(database, {
        hostname: 'public.norma.test',
        pathname: '/',
      })
    ).resolves.toEqual({ kind: 'unknown' });
    await expect(
      reconcile({
        id: 'fa400000-0000-4000-8000-000000000002',
        type: 'sites.domain.reconcile',
        schemaVersion: 1,
        aggregateType: 'custom_domain',
        aggregateId: added.id,
        organizationId: id.agency,
        payload: {
          operation: 'remove',
          providerDomainId: 'provider:public.norma.test',
        },
        idempotencyKey: 'norma-domain-remove-reconcile',
        attemptCount: 1,
        maxAttempts: 24,
        workerId: 'norma-test-worker',
      })
    ).resolves.toEqual({ outcome: 'succeeded' });
    await expect(
      listSiteDomains(database, {
        userId: id.agencyOwner,
        ownerOrganizationId: id.agency,
        siteType: 'agency',
        siteId: agency.id,
        requestId: 'norma-domain-list-removed',
      })
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: added.id, status: 'removed' }),
      ])
    );
  });

  it('publishes exactly the Distributor snapshot approved by its governing Agency', async () => {
    const current = await createSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      requestId: 'norma-moderation-snapshot-target',
    });
    const document = structuredClone(current.draft.document);
    const replace = (value: unknown): unknown => {
      if (typeof value === 'string') {
        return value
          .replace(
            'preset-placeholder-replace-before-publish',
            'distributor-consent-record'
          )
          .replace('support@example.com', 'hello@distributor.test')
          .replace(
            'Replace this placeholder with the approved legal disclosure before publication.',
            'This is the approved Distributor legal disclosure.'
          )
          .replace(
            'Update this answer with the approved eligibility and audience information.',
            'These are the approved Distributor eligibility details.'
          )
          .replace(
            'Add approved public content here.',
            'This is approved Distributor public content.'
          );
      }
      if (Array.isArray(value)) return value.map(replace);
      if (typeof value !== 'object' || value === null) return value;
      for (const [key, nested] of Object.entries(value)) {
        (value as Record<string, unknown>)[key] = replace(nested);
      }
      return value;
    };
    replace(document);
    const signup = document.pages.find(
      ({ pageType }) => pageType === 'signup'
    )!;
    const hero = signup.sections.find(({ type }) => type === 'hero')!;
    (
      hero.content.primaryCta as {
        destination: { type: string; url?: string };
      }
    ).destination = {
      type: 'external',
      url: 'https://signup.distributor.test/start',
    };
    document.pages[0]!.seo.title = 'Submitted Distributor title';
    const submittedDraft = await saveSiteDraft(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: current.id,
      expectedRevision: current.draft.revision,
      document,
      requestId: 'norma-moderation-ready-draft',
    });
    const submitted = await submitSiteForReview(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteId: current.id,
      expectedDraftRevision: submittedDraft.draft.revision,
      requestId: 'norma-moderation-submit',
      idempotencyKey: 'f9400000-0000-4000-8000-000000000005',
    });
    expect(submitted.submission).toMatchObject({
      status: 'pending',
      sourceDraftRevision: submittedDraft.draft.revision,
    });
    const moderationPreview =
      await getSiteModerationSubmissionPreview(database, {
        userId: id.agencyOwner,
        distributorOrganizationId: id.distributor,
        siteId: current.id,
        submissionId: submitted.submission.id,
        requestId: 'norma-moderation-preview',
      });
    expect(
      moderationPreview.bundle.pagesByPath['/']!.seo.title
    ).toBe('Submitted Distributor title');
    expect(moderationPreview.bundle.provenance).toMatchObject({
      moderationSubmissionId: submitted.submission.id,
      sourceDraftRevision: submittedDraft.draft.revision,
    });

    const laterDocument = structuredClone(submittedDraft.draft.document);
    laterDocument.pages[0]!.seo.title = 'Unreviewed later title';
    const laterDraft = await saveSiteDraft(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: current.id,
      expectedRevision: submittedDraft.draft.revision,
      document: laterDocument,
      requestId: 'norma-moderation-later-edit',
    });
    const approved = await decideSiteModerationSubmission(database, {
      userId: id.agencyOwner,
      distributorOrganizationId: id.distributor,
      siteId: current.id,
      submissionId: submitted.submission.id,
      decision: 'approve',
      requestId: 'norma-moderation-approve',
      idempotencyKey: 'f9400000-0000-4000-8000-000000000006',
    });
    expect(approved).toMatchObject({
      replayed: false,
      submission: { status: 'approved', decisionReason: null },
    });
    const afterApproval = await getSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: current.id,
      requestId: 'norma-moderation-after',
    });
    expect(afterApproval).toMatchObject({
      publicationStatus: 'approved',
      publishedVersionId: current.publishedVersionId,
      draft: { revision: laterDraft.draft.revision },
    });
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-distributor',
      })
    ).resolves.toMatchObject({
      kind: 'page',
      pagePath: '/',
      page: {
        seo: { title: 'Norma Distributor — Coming soon' },
      },
    });

    const published = await publishSiteDraft(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: current.id,
      expectedDraftRevision: laterDraft.draft.revision,
      reason: 'Distributor launched the approved release',
      requestId: 'norma-moderation-publish',
      idempotencyKey: 'f9400000-0000-4000-8000-000000000007',
    });
    expect(published.version).toMatchObject({
      sourceDraftRevision: submittedDraft.draft.revision,
      bundle: {
        provenance: {
          moderationSubmissionId: submitted.submission.id,
        },
      },
    });
    expect(published.version.bundle.pagesByPath['/']!.seo.title).toBe(
      'Submitted Distributor title'
    );
    const afterPublication = await getSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: current.id,
      requestId: 'norma-publication-after',
    });
    expect(afterPublication).toMatchObject({
      publicationStatus: 'changes_pending',
      publishedVersionId: published.version.id,
      draft: { revision: laterDraft.draft.revision },
    });
    const approvedThumbnail = await client.query<{
      status: string;
    }>(`
      select status
        from app.site_version_thumbnails
       where version_id = '${published.version.id}'
    `);
    expect(approvedThumbnail.rows).toEqual([{ status: 'pending' }]);
    await expect(
      resolvePublicSiteByPlatformPath(database, {
        pathname: '/networks/norma-distributor',
      })
    ).resolves.toMatchObject({
      kind: 'page',
      pagePath: '/',
      canonicalBasePath: '/networks/norma-distributor',
    });
  });

  it('allows a Distributor to cancel its own pending immutable review snapshot', async () => {
    const site = await getSite(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteType: 'distributor',
      siteId: (
        await createSite(database, {
          userId: id.distributorOwner,
          ownerOrganizationId: id.distributor,
          siteType: 'distributor',
          requestId: 'norma-cancel-review-site',
        })
      ).id,
      requestId: 'norma-cancel-review-load',
    });
    const submitted = await submitSiteForReview(database, {
      userId: id.distributorOwner,
      ownerOrganizationId: id.distributor,
      siteId: site.id,
      expectedDraftRevision: site.draft.revision,
      requestId: 'norma-cancel-review-submit',
      idempotencyKey: 'f9400000-0000-4000-8000-000000000007',
    });
    await expect(
      cancelSiteModerationSubmission(database, {
        userId: id.distributorOwner,
        ownerOrganizationId: id.distributor,
        siteId: site.id,
        submissionId: submitted.submission.id,
        requestId: 'norma-cancel-review',
      })
    ).resolves.toMatchObject({ status: 'cancelled' });
  });
});
