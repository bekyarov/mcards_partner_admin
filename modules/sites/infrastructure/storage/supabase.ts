import { createClient } from '@supabase/supabase-js';
import type { SiteAssetStorage } from '../../application/ports/assets';
import { SiteInvariantError } from '../../application/sites';

export function createSupabaseSiteAssetStorage(
  environment: Readonly<Record<string, string | undefined>> = process.env
): SiteAssetStorage {
  const url = environment.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket =
    environment.SITE_PRIVATE_ASSET_BUCKET?.trim() ||
    environment.PARTNER_ADMIN_PRIVATE_ASSET_BUCKET?.trim();
  if (
    !url ||
    !serviceKey ||
    !bucket ||
    !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(bucket)
  ) {
    throw new SiteInvariantError(
      'Private site asset storage is unavailable',
      'site_asset_storage_unavailable'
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
            'Site assets require a private storage bucket',
            'site_asset_storage_unavailable'
          );
        }
      });
    return bucketCheck;
  };
  return {
    bucket,
    async createUploadGrant(objectKey) {
      await verifyBucket();
      const { data, error } = await client.storage
        .from(bucket)
        .createSignedUploadUrl(objectKey, { upsert: false });
      if (error || !data) storageFailure();
      return {
        objectKey,
        token: data.token,
        signedUrl: data.signedUrl,
        expiresInSeconds: 7_200,
      };
    },
    async putPrivate(input) {
      await verifyBucket();
      const { error } = await client.storage
        .from(bucket)
        .upload(input.objectKey, input.bytes, {
          contentType: input.contentType,
          cacheControl: input.cacheControl ?? '31536000',
          upsert: false,
        });
      if (error) storageFailure();
    },
    async getPrivate(objectKey) {
      await verifyBucket();
      const { data, error } = await client.storage.from(bucket).download(objectKey);
      if (error || !data) storageFailure();
      return new Uint8Array(await data.arrayBuffer());
    },
    async removePrivate(objectKeys) {
      if (objectKeys.length === 0) return;
      await verifyBucket();
      const { error } = await client.storage.from(bucket).remove([...objectKeys]);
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
    'Private site asset storage operation failed',
    'site_asset_storage_failed'
  );
}
