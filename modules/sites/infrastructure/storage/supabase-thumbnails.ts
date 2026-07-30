import { createClient } from '@supabase/supabase-js';
import type { SiteThumbnailStorage } from '../../application/ports/thumbnails';
import { SiteInvariantError } from '../../application/sites';

export function createSupabaseSiteThumbnailStorage(
  environment: Readonly<Record<string, string | undefined>> = process.env
): SiteThumbnailStorage {
  const url = environment.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket =
    environment.SITE_THUMBNAIL_BUCKET?.trim() ||
    environment.SITE_PRIVATE_ASSET_BUCKET?.trim();
  let validUrl = false;
  try {
    const parsed = new URL(url ?? '');
    validUrl =
      parsed.protocol === 'https:' &&
      !parsed.hostname.includes('[') &&
      !parsed.hostname.includes(']');
  } catch {
    validUrl = false;
  }
  if (
    !url ||
    !validUrl ||
    !serviceKey ||
    !bucket ||
    !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(bucket)
  ) {
    throw new SiteInvariantError(
      'Private site thumbnail storage is unavailable',
      'site_thumbnail_storage_unavailable'
    );
  }

  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let bucketCheck: Promise<void> | null = null;
  const verifyBucket = () => {
    bucketCheck ??= client.storage
      .getBucket(bucket)
      .then(({ data, error }) => {
        if (error || !data || data.public) {
          throw new SiteInvariantError(
            'Site thumbnails require a private storage bucket',
            'site_thumbnail_storage_unavailable'
          );
        }
      });
    return bucketCheck;
  };

  return {
    bucket,
    async put(input) {
      await verifyBucket();
      const { error } = await client.storage
        .from(bucket)
        .upload(input.objectKey, input.bytes, {
          contentType: input.contentType,
          cacheControl: input.cacheControl ?? '31536000',
          upsert: true,
        });
      if (error) storageFailure();
    },
    async createReadUrl(objectKey, expiresInSeconds) {
      await verifyBucket();
      const { data, error } = await client.storage
        .from(bucket)
        .createSignedUrl(objectKey, expiresInSeconds, { download: false });
      if (error || !data?.signedUrl) storageFailure();
      return data.signedUrl;
    },
  };
}

function storageFailure(): never {
  throw new SiteInvariantError(
    'Private site thumbnail storage operation failed',
    'site_thumbnail_storage_failed'
  );
}
