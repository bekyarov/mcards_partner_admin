export type MCardsJwtVerificationConfig = {
  jwksUrl: URL;
  issuers: string[];
  audiences: string[];
};

type VerificationEnvironment = {
  NODE_ENV?: string;
  MCARDS_JWKS_URL?: string;
  MCARDS_JWT_ISSUER?: string;
  MCARDS_JWT_AUDIENCE?: string;
  MCARDS_SKIP_VERIFICATION?: string;
};

function requiredList(value: string | undefined, name: string): string[] {
  const values = value
    ?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (!values?.length) {
    throw new Error(`Missing ${name} environment variable`);
  }

  return values;
}

export function getMCardsJwtVerificationConfig(
  environment: VerificationEnvironment = process.env
): MCardsJwtVerificationConfig {
  if (!environment.MCARDS_JWKS_URL) {
    throw new Error('Missing MCARDS_JWKS_URL environment variable');
  }

  let jwksUrl: URL;
  try {
    jwksUrl = new URL(environment.MCARDS_JWKS_URL);
  } catch {
    throw new Error('MCARDS_JWKS_URL must be a valid URL');
  }

  if (jwksUrl.protocol !== 'https:' && environment.NODE_ENV === 'production') {
    throw new Error('MCARDS_JWKS_URL must use HTTPS in production');
  }

  return {
    jwksUrl,
    issuers: requiredList(environment.MCARDS_JWT_ISSUER, 'MCARDS_JWT_ISSUER'),
    audiences: requiredList(environment.MCARDS_JWT_AUDIENCE, 'MCARDS_JWT_AUDIENCE'),
  };
}

export function shouldSkipMCardsVerification(
  environment: VerificationEnvironment = process.env
): boolean {
  return (
    environment.NODE_ENV === 'development' &&
    environment.MCARDS_SKIP_VERIFICATION === 'true'
  );
}
