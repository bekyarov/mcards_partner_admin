import { describe, expect, it } from 'vitest';
import {
  canTransitionOrganizationStatus,
  isValidIanaTimeZone,
} from '../../modules/organizations/domain/organization';

describe('organization lifecycle', () => {
  it('permits suspension and reactivation but keeps archived organizations terminal', () => {
    expect(canTransitionOrganizationStatus('active', 'suspended')).toBe(true);
    expect(canTransitionOrganizationStatus('suspended', 'active')).toBe(true);
    expect(canTransitionOrganizationStatus('active', 'archived')).toBe(true);
    expect(canTransitionOrganizationStatus('archived', 'active')).toBe(false);
  });

  it('validates IANA time zone identifiers', () => {
    expect(isValidIanaTimeZone('Europe/Bucharest')).toBe(true);
    expect(isValidIanaTimeZone('UTC')).toBe(true);
    expect(isValidIanaTimeZone('Mars/Olympus_Mons')).toBe(false);
  });
});
