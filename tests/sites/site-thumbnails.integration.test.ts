import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '../../lib/db';
import {
  createSiteThumbnailCaptureAuthorization,
  createSiteThumbnailCaptureHandler,
  verifySiteThumbnailCaptureAuthorization,
  type SiteThumbnailCapture,
  type SiteThumbnailStorage,
} from '../../modules/sites';
import { createMigratedTestDatabase } from '../helpers/pglite-database';

const id = {
  organization: 'd9600000-0000-4000-8000-000000000001',
  user: 'c9600000-0000-4000-8000-000000000001',
  site: 'a9600000-0000-4000-8000-000000000001',
  draft: 'b9600000-0000-4000-8000-000000000001',
  version: 'e9600000-0000-4000-8000-000000000001',
  thumbnail: 'f9600000-0000-4000-8000-000000000001',
};

const environment = {
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
  SITE_THUMBNAIL_CAPTURE_SECRET: 'thumbnail-test-secret-with-at-least-32-characters',
};

let client: Awaited<ReturnType<typeof createMigratedTestDatabase>>['client'];
let database: Database;

beforeAll(async () => {
  const testDatabase = await createMigratedTestDatabase();
  client = testDatabase.client;
  database = testDatabase.database as unknown as Database;
  await client.exec(`
    insert into identity.users (id, email, identity_status)
    values ('${id.user}', 'thumbnail-worker@example.test', 'active');

    insert into app.organizations (id, type, name, slug)
    values (
      '${id.organization}',
      'distributor',
      'Thumbnail Test Distributor',
      'thumbnail-test-distributor'
    );

    insert into app.sites (
      id,
      owner_organization_id,
      site_type,
      status,
      publication_status,
      capability_profile_key,
      capability_profile_version,
      created_by_user_id,
      updated_by_user_id
    ) values (
      '${id.site}',
      '${id.organization}',
      'distributor',
      'draft',
      'unpublished',
      'distributor',
      1,
      '${id.user}',
      '${id.user}'
    );

    insert into app.site_drafts (
      id,
      site_id,
      revision,
      schema_version,
      content_hash,
      document,
      created_by_user_id,
      updated_by_user_id
    ) values (
      '${id.draft}',
      '${id.site}',
      1,
      1,
      '${'a'.repeat(64)}',
      '{}'::jsonb,
      '${id.user}',
      '${id.user}'
    );

    insert into app.site_versions (
      id,
      site_id,
      version_number,
      source_draft_id,
      source_draft_revision,
      schema_version,
      content_hash,
      bundle,
      created_by_user_id
    ) values (
      '${id.version}',
      '${id.site}',
      1,
      '${id.draft}',
      1,
      1,
      '${'b'.repeat(64)}',
      '{}'::jsonb,
      '${id.user}'
    );

    update app.sites
       set status = 'active',
           publication_status = 'published',
           published_version_id = '${id.version}'
     where id = '${id.site}';

    insert into app.site_version_thumbnails (
      id,
      site_id,
      version_id,
      owner_organization_id
    ) values (
      '${id.thumbnail}',
      '${id.site}',
      '${id.version}',
      '${id.organization}'
    );
  `);
}, 30_000);

afterAll(async () => {
  await client.close();
});

describe('site publication thumbnails', () => {
  it('signs short-lived version-pinned capture access', () => {
    const now = new Date('2026-07-30T12:00:00Z');
    const authorization = createSiteThumbnailCaptureAuthorization(
      {
        organizationId: id.organization,
        versionId: id.version,
        now,
      },
      environment
    );
    expect(
      verifySiteThumbnailCaptureAuthorization(
        authorization,
        environment,
        new Date('2026-07-30T12:14:59Z')
      )
    ).toBe(true);
    expect(
      verifySiteThumbnailCaptureAuthorization(
        { ...authorization, versionId: crypto.randomUUID() },
        environment,
        now
      )
    ).toBe(false);
    expect(
      verifySiteThumbnailCaptureAuthorization(
        authorization,
        environment,
        new Date('2026-07-30T12:15:01Z')
      )
    ).toBe(false);
  });

  it('captures, stores, and records an immutable version thumbnail idempotently', async () => {
    const captures: string[] = [];
    const objects = new Map<string, Uint8Array>();
    const capture: SiteThumbnailCapture = {
      async capture(input) {
        captures.push(input.url);
        return {
          bytes: new Uint8Array([1, 2, 3, 4]),
          contentType: 'image/webp',
          width: input.width,
          height: input.height,
        };
      },
    };
    const storage: SiteThumbnailStorage = {
      bucket: 'site-thumbnails-test',
      async put(input) {
        objects.set(input.objectKey, input.bytes);
      },
      async createReadUrl(objectKey) {
        return `https://storage.example/${objectKey}`;
      },
    };
    const handler = createSiteThumbnailCaptureHandler(database, {
      capture,
      storage,
      environment,
    });
    const job = {
      id: crypto.randomUUID(),
      type: 'sites.thumbnail.capture',
      schemaVersion: 1,
      aggregateType: 'site_version',
      aggregateId: id.version,
      organizationId: id.organization,
      payload: { siteId: id.site, versionId: id.version },
      idempotencyKey: `sites.thumbnail.capture:${id.version}`,
      attemptCount: 1,
      maxAttempts: 6,
      workerId: 'thumbnail-test-worker',
    };

    await expect(handler(job)).resolves.toEqual({ outcome: 'succeeded' });
    expect(captures).toHaveLength(1);
    const captureUrl = new URL(captures[0]!);
    expect(captureUrl.pathname).toBe(
      `/internal/site-thumbnail/${id.version}`
    );
    expect(captureUrl.searchParams.get('organizationId')).toBe(
      id.organization
    );
    const objectKey = `site-thumbnails/${id.site}/${id.version}/desktop.webp`;
    expect(objects.get(objectKey)).toEqual(new Uint8Array([1, 2, 3, 4]));

    const thumbnail = await client.query<{
      status: string;
      storage_bucket: string;
      object_key: string;
      mime_type: string;
      byte_size: number;
      width: number;
      height: number;
      checksum: string;
      captured_at: Date | null;
    }>(`
      select
        status,
        storage_bucket,
        object_key,
        mime_type,
        byte_size,
        width,
        height,
        checksum,
        captured_at
      from app.site_version_thumbnails
      where id = '${id.thumbnail}'
    `);
    expect(thumbnail.rows[0]).toMatchObject({
      status: 'ready',
      storage_bucket: storage.bucket,
      object_key: objectKey,
      mime_type: 'image/webp',
      byte_size: 4,
      width: 1440,
      height: 900,
      checksum:
        '9f64a747e1b97f131fabb6b447296c9b6f0201e79fb3c5356e6c77e89b6a806a',
    });
    expect(thumbnail.rows[0]?.captured_at).not.toBeNull();

    await expect(handler(job)).resolves.toEqual({ outcome: 'succeeded' });
    expect(captures).toHaveLength(1);
  });
});
