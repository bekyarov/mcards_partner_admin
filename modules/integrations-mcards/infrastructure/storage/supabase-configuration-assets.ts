import { createClient } from '@supabase/supabase-js';
import type { ConfigurationAssetStoragePort } from '../../application/ports/configuration-asset-port';
import { ProviderCommandInvariantError } from '../../domain/provider-command';

export function createSupabaseConfigurationAssetStorage(
  environment: Readonly<Record<string, string | undefined>> = process.env
): ConfigurationAssetStoragePort {
  const url = environment.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = environment.PARTNER_ADMIN_PRIVATE_ASSET_BUCKET?.trim();
  if (!url || !serviceKey || !bucket || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(bucket)) {
    unavailable();
  }
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let privateBucketVerified: Promise<void> | null = null;
  const verifyPrivateBucket = () => {
    privateBucketVerified ??= client.storage.getBucket(bucket).then(({ data, error }) => {
      if (error || !data || data.public) unavailable();
    });
    return privateBucketVerified;
  };
  return {
    async putPrivate(input) {
      await verifyPrivateBucket();
      const { error } = await client.storage.from(bucket).upload(
        input.objectKey,
        input.bytes,
        {
          contentType: input.contentType,
          cacheControl: '0',
          upsert: false,
        }
      );
      if (error) storageFailure();
    },
    async getPrivate(objectKey) {
      await verifyPrivateBucket();
      const { data, error } = await client.storage.from(bucket).download(objectKey);
      if (error || !data) storageFailure();
      return new Uint8Array(await data.arrayBuffer());
    },
    async removePrivate(objectKey) {
      await verifyPrivateBucket();
      const { error } = await client.storage.from(bucket).remove([objectKey]);
      if (error) storageFailure();
    },
  };
}

function unavailable(): never {
  throw new ProviderCommandInvariantError(
    'Private configuration asset storage is unavailable',
    'configuration_asset_storage_unavailable'
  );
}

function storageFailure(): never {
  throw new ProviderCommandInvariantError(
    'Private configuration asset storage operation failed',
    'configuration_asset_storage_failed'
  );
}
