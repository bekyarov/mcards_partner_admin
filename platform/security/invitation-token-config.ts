import 'server-only';
import { HmacInvitationTokenService } from './invitation-token';

let cachedService: HmacInvitationTokenService | null = null;

export function getInvitationTokenService() {
  if (cachedService) return cachedService;

  const keyVersion = Number(process.env.INVITATION_TOKEN_KEY_VERSION ?? '1');
  if (!Number.isInteger(keyVersion) || keyVersion <= 0) {
    throw new Error('INVITATION_TOKEN_KEY_VERSION must be a positive integer');
  }

  const configuredKeys = process.env.INVITATION_TOKEN_HMAC_KEYS
    ? parseVersionedKeys(process.env.INVITATION_TOKEN_HMAC_KEYS)
    : new Map([
        [
          keyVersion,
          parseKey(
            process.env.INVITATION_TOKEN_HMAC_KEY,
            'INVITATION_TOKEN_HMAC_KEY'
          ),
        ],
      ]);
  cachedService = new HmacInvitationTokenService(keyVersion, configuredKeys);
  return cachedService;
}

function parseVersionedKeys(value: string) {
  let record: unknown;
  try {
    record = JSON.parse(value);
  } catch {
    throw new Error(
      'INVITATION_TOKEN_HMAC_KEYS must be a JSON object keyed by positive version'
    );
  }
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error('INVITATION_TOKEN_HMAC_KEYS must be a JSON object');
  }

  const keys = new Map<number, Uint8Array>();
  for (const [versionText, keyHex] of Object.entries(record)) {
    const version = Number(versionText);
    if (!Number.isInteger(version) || version <= 0) {
      throw new Error('Invitation keyring versions must be positive integers');
    }
    keys.set(version, parseKey(keyHex, `INVITATION_TOKEN_HMAC_KEYS.${version}`));
  }
  return keys;
}

function parseKey(value: unknown, name: string) {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-fA-F]{64,}$/.test(value) ||
    value.length % 2 !== 0
  ) {
    throw new Error(`${name} must be a hex-encoded secret of at least 32 bytes`);
  }
  return new Uint8Array(
    value.match(/.{2}/g)!.map((pair) => Number.parseInt(pair, 16))
  );
}
