import { createHmac, timingSafeEqual } from 'node:crypto';

const captureTokenLifetimeSeconds = 15 * 60;

export type SiteThumbnailCaptureAuthorization = {
  organizationId: string;
  versionId: string;
  expires: number;
  signature: string;
};

function captureSecret(
  environment: Readonly<Record<string, string | undefined>>
) {
  const secret =
    environment.SITE_THUMBNAIL_CAPTURE_SECRET?.trim() ||
    environment.JOB_RUNNER_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error('site_thumbnail_capture_secret_unavailable');
  }
  return secret;
}

function signatureFor(
  input: Omit<SiteThumbnailCaptureAuthorization, 'signature'>,
  secret: string
) {
  return createHmac('sha256', secret)
    .update(`${input.organizationId}:${input.versionId}:${input.expires}`)
    .digest('base64url');
}

export function createSiteThumbnailCaptureAuthorization(
  input: { organizationId: string; versionId: string; now?: Date },
  environment: Readonly<Record<string, string | undefined>> = process.env
): SiteThumbnailCaptureAuthorization {
  const unsigned = {
    organizationId: input.organizationId,
    versionId: input.versionId,
    expires:
      Math.floor((input.now ?? new Date()).getTime() / 1_000) +
      captureTokenLifetimeSeconds,
  };
  return {
    ...unsigned,
    signature: signatureFor(unsigned, captureSecret(environment)),
  };
}

export function verifySiteThumbnailCaptureAuthorization(
  input: SiteThumbnailCaptureAuthorization,
  environment: Readonly<Record<string, string | undefined>> = process.env,
  now = new Date()
) {
  const nowSeconds = Math.floor(now.getTime() / 1_000);
  if (
    !Number.isSafeInteger(input.expires) ||
    input.expires < nowSeconds ||
    input.expires > nowSeconds + captureTokenLifetimeSeconds + 30
  ) {
    return false;
  }
  let supplied: Buffer;
  let expected: Buffer;
  try {
    supplied = Buffer.from(input.signature, 'base64url');
    expected = Buffer.from(
      signatureFor(
        {
          organizationId: input.organizationId,
          versionId: input.versionId,
          expires: input.expires,
        },
        captureSecret(environment)
      ),
      'base64url'
    );
  } catch {
    return false;
  }
  return (
    supplied.length === expected.length &&
    supplied.length > 0 &&
    timingSafeEqual(supplied, expected)
  );
}

export function siteThumbnailCaptureQuery(
  authorization: SiteThumbnailCaptureAuthorization
) {
  return new URLSearchParams({
    organizationId: authorization.organizationId,
    expires: String(authorization.expires),
    signature: authorization.signature,
  }).toString();
}

export function siteThumbnailCaptureOrigin(
  environment: Readonly<Record<string, string | undefined>> = process.env
) {
  const candidate =
    environment.SITE_THUMBNAIL_CAPTURE_ORIGIN?.trim() ||
    environment.NEXT_PUBLIC_APP_URL?.trim() ||
    environment.BETTER_AUTH_URL?.trim() ||
    (environment.VERCEL_URL?.trim()
      ? `https://${environment.VERCEL_URL.trim()}`
      : undefined);
  if (!candidate) throw new Error('site_thumbnail_capture_origin_unavailable');
  const origin = new URL(candidate).origin;
  if (
    !origin.startsWith('https://') &&
    !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin)
  ) {
    throw new Error('site_thumbnail_capture_origin_invalid');
  }
  return origin;
}
