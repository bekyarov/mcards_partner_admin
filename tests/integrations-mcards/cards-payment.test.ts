import { describe, expect, it } from 'vitest';
import {
  cardsPaymentOperations,
  linkedBankTransactionListSchema,
  paymentAccountSchema,
  providerResourceNamespaces,
  registeredProviderOperations,
} from '../../modules/integrations-mcards';
import { systemRoleCatalog } from '../../modules/identity-access/domain/catalog';

describe('L03 Cards and Payment contracts', () => {
  it('registers every approved Cards and Payment GET with distinct namespaces', () => {
    const operations = registeredProviderOperations().filter(({ family }) =>
      ['cards', 'payment'].includes(family)
    );
    expect(operations).toHaveLength(14);
    expect(new Set(operations.map(({ key }) => key)).size).toBe(14);
    expect(Object.keys(cardsPaymentOperations)).toHaveLength(13);
    expect(providerResourceNamespaces).toContain('cards.payment_account');
    expect(providerResourceNamespaces).toContain('payment.account');
    expect('cards.payment_account').not.toBe('payment.account');
  });

  it('rejects malformed payment ancestry and linked-bank pagination', () => {
    expect(
      paymentAccountSchema.safeParse({
        payment_account_uuid: '11111111-1111-4111-8111-111111111111',
        payment_account_title: 'Account',
        payment_account_status: 'active',
        available_on_cardholder_cards: [
          { cardholder_card_uuid: 'not-a-uuid' },
        ],
      }).success
    ).toBe(false);
    expect(
      linkedBankTransactionListSchema.safeParse({
        linked_bank_account_transactions: [],
        pagination: { count: 0, page: 1, per_page: 101, total_count: 0 },
      }).success
    ).toBe(false);
  });

  it('keeps linked-bank detail off broad administrative roles by default', () => {
    for (const roleKey of [
      'partner_admin',
      'partner_operator',
      'partner_analyst',
      'distributor_admin',
      'distributor_operator',
      'distributor_analyst',
    ]) {
      const role = systemRoleCatalog.find(({ key }) => key === roleKey);
      expect(role?.permissionKeys).not.toContain('distributor.linked_bank.read');
    }
    expect(
      systemRoleCatalog.find(({ key }) => key === 'distributor_owner')
        ?.permissionKeys
    ).toContain('distributor.linked_bank.read');
  });
});
