import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Journal = {
  version: string;
  dialect: string;
  entries: Array<{
    idx: number;
    version: string;
    when: number;
    tag: string;
    breakpoints: boolean;
  }>;
};

const migrationDirectory = resolve(process.cwd(), 'db/migrations');
const journal = JSON.parse(
  readFileSync(resolve(migrationDirectory, 'meta/_journal.json'), 'utf8')
) as Journal;

describe('migration manifest', () => {
  it('has one ordered non-empty SQL file for every journal entry', () => {
    expect(journal.dialect).toBe('postgresql');
    expect(new Set(journal.entries.map(({ tag }) => tag)).size).toBe(
      journal.entries.length
    );

    for (const [index, entry] of journal.entries.entries()) {
      expect(entry.idx).toBe(index);
      expect(entry.version).toBe(journal.version);
      expect(entry.breakpoints).toBe(true);
      if (index > 0) {
        expect(entry.when).toBeGreaterThan(journal.entries[index - 1].when);
      }
      const sql = readFileSync(
        resolve(migrationDirectory, `${entry.tag}.sql`),
        'utf8'
      );
      expect(sql.trim().length).toBeGreaterThan(0);
      expect(sql).not.toMatch(/\bDROP\s+DATABASE\b/i);
      expect(sql).not.toMatch(/\bDROP\s+SCHEMA\s+(?:app|internal|identity|analytics)\b/i);
    }
  });

  it('does not contain unjournaled numbered migrations', () => {
    const journaled = new Set(
      journal.entries.map(({ tag }) => `${tag}.sql`)
    );
    const numberedSql = readdirSync(migrationDirectory).filter((name) =>
      /^\d{4}_.+\.sql$/.test(name)
    );
    expect(new Set(numberedSql)).toEqual(journaled);
  });
});
