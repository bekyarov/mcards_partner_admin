import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const source = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('L07 production surface containment', () => {
  it('routes every Lyra operational page through production projections', () => {
    const pages = [
      'app/networks/[distributor]/admin/cardholders/page.tsx',
      'app/networks/[distributor]/admin/transactions/page.tsx',
      'app/networks/[distributor]/admin/campaigns/page.tsx',
      'app/networks/[distributor]/admin/card/page.tsx',
      'app/networks/[distributor]/admin/perks/page.tsx',
      'app/networks/[distributor]/admin/analytics/page.tsx',
      'app/networks/admin/transactions/page.tsx',
      'app/networks/admin/analytics/page.tsx',
      'app/networks/admin/provider/page.tsx',
      'app/platform/mcards/page.tsx',
    ];
    for (const page of pages) {
      const contents = source(page);
      expect(contents, page).not.toContain('GatedModulePage');
      expect(contents, page).not.toContain('fixtures');
      expect(contents, page).not.toContain('prototype');
      expect(contents, page).not.toContain('localStorage');
    }
  });

  it('keeps provider failure and bounded coverage visible in every aggregate console', () => {
    for (const component of [
      'components/admin/distributor-analytics-console.tsx',
      'components/admin/partner-portfolio-console.tsx',
      'components/admin/agency-distribution-console.tsx',
      'components/admin/platform-provider-topology.tsx',
      'components/admin/platform-sync-console.tsx',
    ]) {
      const contents = source(component);
      expect(contents, component).toMatch(/unavailable|failed|failure/i);
      expect(contents, component).toMatch(/bounded|coverage|scope/i);
    }
    expect(source('components/admin/distributor-analytics-console.tsx')).toContain(
      'No activity value is inferred'
    );
    expect(source('components/admin/partner-portfolio-console.tsx')).toContain(
      'not presented as zero activity'
    );
  });
});
