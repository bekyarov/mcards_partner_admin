import sharp, { type Metadata } from 'sharp';
import { createHash } from 'node:crypto';
import type {
  ConfigurationAssetPurpose,
  ProviderFeatureAssetPurpose,
} from './provider-command';
import { ProviderCommandInvariantError } from './provider-command';

const policies = {
  mcash_icon: { maximumBytes: 5 * 1024 * 1024, exactDimensions: null },
  splash_screen: {
    maximumBytes: 15 * 1024 * 1024,
    exactDimensions: { width: 1500, height: 3248 },
  },
} as const;

const formats = {
  'image/png': { sharp: 'png', extension: 'png' },
  'image/jpeg': { sharp: 'jpeg', extension: 'jpg' },
  'image/webp': { sharp: 'webp', extension: 'webp' },
} as const;

const providerFeatureFormats = {
  ...formats,
  'image/gif': { sharp: 'gif', extension: 'gif' },
} as const;

export async function validateConfigurationAsset(input: {
  purpose: ConfigurationAssetPurpose;
  fileName: string;
  contentType: string;
  bytes: Uint8Array;
}) {
  const policy = policies[input.purpose];
  const format = formats[input.contentType as keyof typeof formats];
  if (!format) {
    invalidAsset('Only PNG, JPEG, and WebP images are supported');
  }
  if (input.bytes.byteLength < 1 || input.bytes.byteLength > policy.maximumBytes) {
    invalidAsset('The image exceeds the allowed byte size');
  }
  const fileName = input.fileName.trim().slice(0, 240);
  if (!fileName || /[\u0000-\u001f\u007f]/.test(fileName)) {
    invalidAsset('The image file name is invalid');
  }
  let metadata: Metadata;
  try {
    metadata = await sharp(input.bytes, {
      failOn: 'error',
      limitInputPixels: 50_000_000,
      sequentialRead: true,
    }).metadata();
  } catch {
    invalidAsset('The image bytes could not be decoded safely');
  }
  if (
    metadata.format !== format.sharp
    || !metadata.width
    || !metadata.height
    || (metadata.pages ?? 1) !== 1
  ) {
    invalidAsset('The declared image type or dimensions are invalid');
  }
  if (
    policy.exactDimensions
    && (
      metadata.width !== policy.exactDimensions.width
      || metadata.height !== policy.exactDimensions.height
    )
  ) {
    invalidAsset(
      `Splash screens must be exactly ${policy.exactDimensions.width}x${policy.exactDimensions.height} pixels`
    );
  }
  return {
    fileName,
    contentType: input.contentType as keyof typeof formats,
    byteSize: input.bytes.byteLength,
    width: metadata.width,
    height: metadata.height,
    extension: format.extension,
    contentHash: createHash('sha256').update(input.bytes).digest('hex'),
  };
}

export async function validateProviderFeatureAsset(input: {
  purpose: ProviderFeatureAssetPurpose;
  fileName: string;
  contentType: string;
  bytes: Uint8Array;
}) {
  const format =
    providerFeatureFormats[
      input.contentType as keyof typeof providerFeatureFormats
    ];
  if (!format) {
    invalidAsset('Only PNG, JPEG, WebP, and single-frame GIF images are supported');
  }
  if (input.bytes.byteLength < 1 || input.bytes.byteLength > 5 * 1024 * 1024) {
    invalidAsset('The provider feature image exceeds the 5 MB contract limit');
  }
  const fileName = input.fileName.trim().slice(0, 240);
  if (!fileName || /[\u0000-\u001f\u007f]/.test(fileName)) {
    invalidAsset('The image file name is invalid');
  }
  let metadata: Metadata;
  try {
    metadata = await sharp(input.bytes, {
      failOn: 'error',
      limitInputPixels: 50_000_000,
      sequentialRead: true,
    }).metadata();
  } catch {
    invalidAsset('The image bytes could not be decoded safely');
  }
  if (
    metadata.format !== format.sharp
    || !metadata.width
    || !metadata.height
    || (metadata.pages ?? 1) !== 1
  ) {
    invalidAsset('The declared image type or frame count is invalid');
  }
  return {
    fileName,
    contentType: input.contentType as keyof typeof providerFeatureFormats,
    byteSize: input.bytes.byteLength,
    width: metadata.width,
    height: metadata.height,
    extension: format.extension,
    contentHash: createHash('sha256').update(input.bytes).digest('hex'),
  };
}

function invalidAsset(message: string): never {
  throw new ProviderCommandInvariantError(
    message,
    'configuration_asset_invalid'
  );
}
