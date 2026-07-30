import { z } from 'zod';
import type { SiteAssetScanner } from '../../application/ports/assets';
import { SiteInvariantError } from '../../application/sites';

const responseSchema = z
  .object({
    clean: z.boolean(),
    evidenceReference: z.string().trim().min(1).max(240),
  })
  .strict();

export function createHttpSiteAssetScanner(
  environment: Readonly<Record<string, string | undefined>> = process.env
): SiteAssetScanner {
  const scannerUrl = environment.PARTNER_ADMIN_ASSET_SCANNER_URL?.trim();
  const token = environment.PARTNER_ADMIN_ASSET_SCANNER_TOKEN?.trim();
  let url: URL;
  try {
    url = new URL(scannerUrl ?? '');
  } catch {
    return unavailable();
  }
  if (
    !token ||
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(url.hostname)
      )) ||
    url.username ||
    url.password
  ) {
    return unavailable();
  }
  return {
    async scan(input) {
      const form = new FormData();
      const bytes = Uint8Array.from(input.bytes);
      form.append(
        'file',
        new Blob([bytes.buffer], { type: input.contentType }),
        input.fileName
      );
      form.append('sha256', input.checksum);
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}` },
          body: form,
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        scanFailure();
      }
      if (!response.ok) scanFailure();
      const parsed = responseSchema.safeParse(
        await response.json().catch(() => null)
      );
      if (!parsed.success) scanFailure();
      return parsed.data;
    },
  };
}

function unavailable(): never {
  throw new SiteInvariantError(
    'Site asset scanning is unavailable',
    'site_asset_scanner_unavailable'
  );
}

function scanFailure(): never {
  throw new SiteInvariantError(
    'Site asset scanning did not complete',
    'site_asset_scan_failed'
  );
}
