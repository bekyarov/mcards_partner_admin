import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

function source(path: string) {
  return readFileSync(path, 'utf8');
}

describe('protected surface matrix', () => {
  it('requires a session on management APIs and an explicit resolver on public APIs', () => {
    const routes = filesUnder(resolve(root, 'app/api/v1')).filter((path) =>
      path.endsWith('/route.ts')
    );
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      const routeName = relative(root, route);
      if (routeName.startsWith('app/api/v1/public/')) {
        expect(
          source(route),
          `${routeName} must resolve an allowlisted published projection`
        ).toMatch(/resolvePublished[A-Za-z]+/);
        continue;
      }
      expect(
        source(route),
        `${routeName} must obtain the locally validated session`
      ).toMatch(/getSession|requireSession|requirePortalWorkspace/);
    }
  });

  it('uses full workspace authorization behind session-cookie routing hints', () => {
    for (const layout of [
      'app/networks/admin/layout.tsx',
      'app/networks/[distributor]/admin/layout.tsx',
    ]) {
      expect(source(resolve(root, layout))).toContain(
        'requirePortalWorkspace'
      );
    }
    expect(source(resolve(root, 'proxy.ts'))).toContain(
      'Check if user already has a session'
    );
  });

  it('has no runtime authorization dependency on the removed global role', () => {
    const runtimeFiles = [
      ...filesUnder(resolve(root, 'app')),
      ...filesUnder(resolve(root, 'lib')),
      ...filesUnder(resolve(root, 'modules')),
      ...filesUnder(resolve(root, 'platform')),
    ].filter((path) => /\.(ts|tsx)$/.test(path));

    for (const path of runtimeFiles) {
      expect(source(path), relative(root, path)).not.toMatch(
        /\busers\.role\b|\bsession\.user\.role\b/
      );
    }
  });

  it('keeps Amber administration free of prototype authority and auth bypasses', () => {
    const amberFiles = [
      ...filesUnder(resolve(root, 'app/networks/admin')),
      ...filesUnder(resolve(root, 'app/networks/[distributor]/admin')),
      ...filesUnder(resolve(root, 'app/platform')),
      resolve(root, 'components/admin/admin-frame.tsx'),
      resolve(root, 'lib/network-builder/admin-navigation.ts'),
    ].filter((path) => /\.(ts|tsx)$/.test(path));
    const forbidden =
      /AUTH_ENABLED|localStorage|sessionStorage|network-builder\/(?:fixtures|service)|components\/prototype|use-prototype/;
    for (const path of amberFiles) {
      expect(source(path), relative(root, path)).not.toMatch(forbidden);
    }
  });
});
