import { z } from 'zod';
import type { ConfigurationAssetScannerPort } from '../../application/ports/configuration-asset-port';
import { ProviderCommandInvariantError } from '../../domain/provider-command';

const responseSchema = z.object({
  clean: z.boolean(),
  evidenceReference: z.string().trim().min(1).max(240),
}).strict();

export function createHttpConfigurationAssetScanner(
  environment: Readonly<Record<string, string | undefined>> = process.env
): ConfigurationAssetScannerPort {
  const scannerUrl = environment.PARTNER_ADMIN_ASSET_SCANNER_URL?.trim();
  const token = environment.PARTNER_ADMIN_ASSET_SCANNER_TOKEN?.trim();
  let url: URL;
  try {
    url = new URL(scannerUrl ?? '');
  } catch {
    return unavailableScanner();
  }
  if (
    !token
    || (
      url.protocol !== 'https:'
      && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))
    )
    || url.username
    || url.password
  ) {
    return unavailableScanner();
  }
  return {
    async scan(input) {
      const form = new FormData();
      const fileBytes = Uint8Array.from(input.bytes);
      form.append(
        'file',
        new Blob([fileBytes.buffer], { type: input.contentType }),
        input.fileName
      );
      form.append('sha256', input.contentHash);
      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        scannerFailure();
      }
      if (!response.ok) scannerFailure();
      const parsed = responseSchema.safeParse(
        await response.json().catch(() => null)
      );
      if (!parsed.success) scannerFailure();
      return parsed.data;
    },
  };
}

function unavailableScanner(): never {
  throw new ProviderCommandInvariantError(
    'Configuration asset scanning is unavailable',
    'configuration_asset_scanner_unavailable'
  );
}

function scannerFailure(): never {
  throw new ProviderCommandInvariantError(
    'Configuration asset scan did not complete',
    'configuration_asset_scan_failed'
  );
}
