import {
  mensaAdminOperations,
} from '../infrastructure/http/mensa-admin-operations';
import {
  mensaMarketerOperations,
} from '../infrastructure/http/mensa-marketer-operations';
import {
  mensaDistributorOperations,
} from '../infrastructure/http/mensa-operations';
import {
  mensaOperationalOperations,
} from '../infrastructure/http/mensa-operational-operations';
import {
  mensaWebhookOperations,
} from '../infrastructure/http/mensa-webhook-operations';
import type { ServerFeatureFlag } from '@/platform/config/feature-flags';

export type MensaCommandAuditEntry = {
  operationKey: string;
  phase: 'M02' | 'M03' | 'M04' | 'M05' | 'M06';
  execution: 'guarded' | 'contract_gated';
  flag: ServerFeatureFlag;
  authoritativeReadback: boolean;
  ambiguityRecovery: boolean;
  dispatcherAvailable: boolean;
  runbook: string;
  gate?: 'D04_D05_D11' | 'D11';
};

function entries(
  operations: Readonly<Record<string, { key: string }>>,
  defaults: Omit<MensaCommandAuditEntry, 'operationKey'>
) {
  return Object.values(operations).map(
    ({ key }): MensaCommandAuditEntry => ({ operationKey: key, ...defaults })
  );
}

export const mensaCommandInventory: readonly MensaCommandAuditEntry[] = [
  ...entries(mensaDistributorOperations, {
    phase: 'M02',
    execution: 'guarded',
    flag: 'mcards.commands.distributor_styling',
    authoritativeReadback: true,
    ambiguityRecovery: true,
    dispatcherAvailable: true,
    runbook:
      'docs/specs/implementation/runbooks/distributor-styling-features-and-assets.md',
  }).map((entry) =>
    entry.operationKey.includes('.features')
      ? { ...entry, flag: 'mcards.commands.distributor_features' as const }
      : entry
  ),
  ...entries(mensaAdminOperations, {
    phase: 'M03',
    execution: 'guarded',
    flag: 'mcards.commands.admin_feature_update',
    authoritativeReadback: true,
    ambiguityRecovery: true,
    dispatcherAvailable: true,
    runbook:
      'docs/specs/implementation/runbooks/admin-feature-assets-distribution-and-syndication.md',
  }).map((entry) =>
    entry.operationKey.endsWith('.distribution')
      ? {
          ...entry,
          execution: 'contract_gated' as const,
          dispatcherAvailable: false,
          gate: 'D11' as const,
        }
      : entry
  ),
  ...entries(mensaMarketerOperations, {
    phase: 'M04',
    execution: 'contract_gated',
    flag: 'mcards.commands.marketer_assignments',
    authoritativeReadback: true,
    ambiguityRecovery: true,
    dispatcherAvailable: false,
    runbook:
      'docs/specs/implementation/runbooks/marketer-assignment-chain.md',
    gate: 'D04_D05_D11',
  }),
  ...entries(mensaOperationalOperations, {
    phase: 'M05',
    execution: 'guarded',
    flag: 'mcards.commands.cardholder_profile',
    authoritativeReadback: true,
    ambiguityRecovery: true,
    dispatcherAvailable: true,
    runbook:
      'docs/specs/implementation/runbooks/cardholder-and-restriction-controls.md',
  }).map((entry) =>
    entry.operationKey.endsWith('.enable')
    || entry.operationKey.endsWith('.disable')
      ? { ...entry, flag: 'mcards.commands.card_status' as const }
      : entry
  ),
  ...entries(mensaWebhookOperations, {
    phase: 'M06',
    execution: 'guarded',
    flag: 'mcards.commands.webhook_subscriptions',
    authoritativeReadback: true,
    ambiguityRecovery: true,
    dispatcherAvailable: true,
    runbook:
      'docs/specs/implementation/runbooks/webhook-roundup-and-mensa-closure.md',
  }),
];
