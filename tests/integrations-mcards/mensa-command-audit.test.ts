import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  mensaCommandInventory,
  registeredProviderWriteOperations,
} from '../../modules/integrations-mcards';

describe('M06 cumulative Mensa provider-write audit', () => {
  it('accounts for every locally registered provider write', () => {
    const registered = registeredProviderWriteOperations()
      .map(({ key }) => key)
      .sort();
    const audited = mensaCommandInventory.map(({ operationKey }) =>
      operationKey
    ).sort();
    expect(audited).toEqual(registered);
    expect(new Set(audited).size).toBe(audited.length);
  });

  it('requires flags, read-back, ambiguity recovery, and real runbooks', () => {
    for (const entry of mensaCommandInventory) {
      expect(entry.flag).toMatch(/^mcards\./);
      expect(entry.authoritativeReadback).toBe(true);
      expect(entry.ambiguityRecovery).toBe(true);
      expect(existsSync(resolve(process.cwd(), entry.runbook))).toBe(true);
      if (entry.execution === 'contract_gated') {
        expect(entry.dispatcherAvailable).toBe(false);
        expect(entry.gate).toBeTruthy();
      }
    }
  });

  it('keeps webhook delivery, currency restrictions, and round-up writes unreachable', () => {
    const operations = registeredProviderWriteOperations().map(({ key }) => key);
    expect(operations.some((key) => key.startsWith('currency.'))).toBe(false);
    expect(
      operations.some((key) => key.includes('round.up'))
    ).toBe(false);
    expect(
      existsSync(resolve(process.cwd(), 'app/api/v1/webhooks/mcards/route.ts'))
    ).toBe(false);
    expect(
      existsSync(resolve(process.cwd(), 'app/api/webhooks/mcards/route.ts'))
    ).toBe(false);
  });
});
