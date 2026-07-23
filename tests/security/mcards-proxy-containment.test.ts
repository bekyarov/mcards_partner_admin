import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('legacy mCards proxy containment', () => {
  it('removes every raw legacy proxy after modern route replacement', () => {
    const root = process.cwd();
    for (const path of [
      'app/api/mcards/auth/route.ts',
      'app/api/mcards/campaigns/route.ts',
      'app/api/mcards/cardholders/route.ts',
      'app/api/mcards/cards/route.ts',
      'app/api/mcards/locations/route.ts',
      'app/api/mcards/disabled.ts',
    ]) {
      expect(existsSync(resolve(root, path)), path).toBe(false);
    }
  });
});
