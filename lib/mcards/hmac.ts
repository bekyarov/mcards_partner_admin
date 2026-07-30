import { createHmac } from 'crypto';

export function computeHmacSignature(
  secret: string,
  body: string | Uint8Array
): string {
  return createHmac('sha256', secret)
    .update(body)
    .digest('hex');
}
