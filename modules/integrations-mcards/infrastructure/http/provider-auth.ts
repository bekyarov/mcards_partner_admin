import { computeHmacSignature } from '@/lib/mcards/hmac';
import type { MCardsApiFamily } from '../../domain/provider-adapter';

type EnvironmentSource = Readonly<Record<string, string | undefined>>;

type HmacCredentials = {
  key: string;
  secret: string;
};

function value(
  environment: EnvironmentSource,
  variable: string
): string | null {
  return environment[variable]?.trim() || null;
}

function familyPrefix(family: MCardsApiFamily): string {
  return `MCARDS_${family.toUpperCase()}`;
}

function resolvePair(
  environment: EnvironmentSource,
  keyVariable: string,
  secretVariable: string
): HmacCredentials | null {
  const key = value(environment, keyVariable);
  const secret = value(environment, secretVariable);
  if (!key && !secret) return null;
  if (!key || !secret) throw new Error('credential_unavailable');
  return { key, secret };
}

function referencedCredential(
  reference: string,
  environment: EnvironmentSource
): string {
  if (!/^env:MCARDS_[A-Z0-9_]{1,120}$/.test(reference)) {
    throw new Error('unsupported_credential_reference');
  }
  const variable = reference.slice(4);
  const credential = value(environment, variable);
  if (!credential) throw new Error('credential_unavailable');
  return credential;
}

function referencedHmacPair(
  reference: string,
  environment: EnvironmentSource
): HmacCredentials | null {
  if (!reference.endsWith('_HMAC_KEY') && !/_HMAC_KEY_[A-Z0-9_]+$/.test(reference)) {
    return null;
  }
  const keyVariable = reference.slice(4);
  const secretVariable = keyVariable.replace('_HMAC_KEY', '_HMAC_SECRET');
  return resolvePair(environment, keyVariable, secretVariable);
}

export function resolveProviderAuthorization(input: {
  family: MCardsApiFamily;
  body?: string | Uint8Array;
  credentialReference: string;
  environment?: EnvironmentSource;
}): string {
  const environment = input.environment ?? process.env;
  const prefix = familyPrefix(input.family);
  const credentials =
    resolvePair(
      environment,
      `${prefix}_HMAC_KEY`,
      `${prefix}_HMAC_SECRET`
    )
    ?? resolvePair(environment, 'MCARDS_HMAC_KEY', 'MCARDS_HMAC_SECRET')
    ?? referencedHmacPair(input.credentialReference, environment);

  if (credentials) {
    const signature = computeHmacSignature(
      credentials.secret,
      input.body ?? ''
    );
    return `HMAC_256 ${credentials.key};${signature}`;
  }

  return referencedCredential(input.credentialReference, environment);
}

export function providerCredentialIsConfigured(
  reference: string,
  environment: EnvironmentSource = process.env
): boolean {
  try {
    resolveProviderAuthorization({
      family: 'distributors',
      credentialReference: reference,
      environment,
    });
    return true;
  } catch {
    return false;
  }
}

export function providerFamilyForPath(path: string): MCardsApiFamily {
  if (path.startsWith('/api/distributors/')) return 'distributors';
  if (path.startsWith('/api/cards/')) return 'cards';
  if (path.startsWith('/api/currency/')) return 'currency';
  if (path.startsWith('/api/payments/')) return 'payment';
  if (path.startsWith('/api/webhook/')) return 'webhooks';
  if (path.startsWith('/api/admin_api/')) return 'admin';
  if (path.startsWith('/api/marketer_api/')) return 'marketer';
  throw new Error('unsupported_api_family');
}
