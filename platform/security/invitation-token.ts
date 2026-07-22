import { hashInvitationToken } from '../../modules/identity-access/domain/invitation';

export type InvitationTokenMaterial = {
  token: string;
  tokenHash: string;
  keyVersion: number;
};

export interface InvitationTokenService {
  issue(invitationId: string, tokenVersion: number): Promise<InvitationTokenMaterial>;
  materialize(
    invitationId: string,
    tokenVersion: number,
    keyVersion: number
  ): Promise<InvitationTokenMaterial>;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    ''
  );
}

export class HmacInvitationTokenService implements InvitationTokenService {
  constructor(
    private readonly activeKeyVersion: number,
    private readonly keys: ReadonlyMap<number, Uint8Array>
  ) {
    if (!Number.isInteger(activeKeyVersion) || activeKeyVersion <= 0) {
      throw new Error('Invitation token key version must be a positive integer');
    }
    for (const key of keys.values()) {
      if (key.byteLength < 32) {
        throw new Error('Invitation token keys must contain at least 32 bytes');
      }
    }
    if (!keys.has(activeKeyVersion)) {
      throw new Error('Active invitation token key is missing');
    }
  }

  issue(invitationId: string, tokenVersion: number) {
    return this.materialize(
      invitationId,
      tokenVersion,
      this.activeKeyVersion
    );
  }

  async materialize(
    invitationId: string,
    tokenVersion: number,
    keyVersion: number
  ): Promise<InvitationTokenMaterial> {
    const secret = this.keys.get(keyVersion);
    if (!secret) throw new Error(`Invitation token key ${keyVersion} is unavailable`);
    if (!Number.isInteger(tokenVersion) || tokenVersion <= 0) {
      throw new Error('Invitation token version must be a positive integer');
    }

    const secretBytes = new Uint8Array(secret.byteLength);
    secretBytes.set(secret);
    const key = await crypto.subtle.importKey(
      'raw',
      secretBytes.buffer,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(
        `mcards:invitation:${invitationId}:token-version:${tokenVersion}`
      )
    );
    const token = bytesToHex(new Uint8Array(signature));

    return {
      token,
      tokenHash: await hashInvitationToken(token),
      keyVersion,
    };
  }
}
