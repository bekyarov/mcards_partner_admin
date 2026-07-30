import { describe, expect, it, vi } from 'vitest';
import {
  collectAllMCardsDistributorCards,
  collectAllMCardsDistributors,
  summarizeUatDistributorTransactions,
} from '../../modules/integrations-mcards/application/platform-distributor-links';
import { providerUuidSchema } from '../../modules/integrations-mcards/domain/lyra-dtos';

function distributor(index: number) {
  return {
    distributor_uuid: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    distributor_name: `Distributor ${index}`,
    distributor_operations_account: {},
  };
}

function distributorCard(index: number) {
  return {
    distributor_card_uuid: `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    distributor_card_title: `Card ${index}`,
    status: 'active',
  };
}

describe('UAT mCards Distributor discovery', () => {
  it('accepts canonical legacy mCards UUID strings without weakening local IDs', () => {
    expect(
      providerUuidSchema.parse('a03db7e0-6d0a-0137-023a-0242ac110003')
    ).toBe('a03db7e0-6d0a-0137-023a-0242ac110003');
    expect(() => providerUuidSchema.parse('../unsafe')).toThrow();
  });

  it('loads every provider page at the contract maximum page size', async () => {
    const all = Array.from({ length: 205 }, (_, index) => distributor(index));
    const readPage = vi.fn(async (page: number, perPage: number) => ({
      distributors: all.slice((page - 1) * perPage, page * perPage),
      pagination: {
        page,
        per_page: perPage,
        total_count: all.length,
      },
    }));

    await expect(collectAllMCardsDistributors(readPage)).resolves.toHaveLength(
      205
    );
    expect(readPage.mock.calls).toEqual([
      [1, 100],
      [2, 100],
      [3, 100],
    ]);
  });

  it('rejects an early page ending instead of returning a partial list', async () => {
    await expect(
      collectAllMCardsDistributors(async (page) => ({
        distributors: [distributor(page)],
        pagination: { page, per_page: 100, total_count: 200 },
      }))
    ).rejects.toThrow(/ended early/i);
  });

  it('loads every card for the selected Distributor before mapping', async () => {
    const all = Array.from({ length: 201 }, (_, index) =>
      distributorCard(index)
    );
    const readPage = vi.fn(async (page: number, perPage: number) => ({
      distributor_cards: all.slice(
        (page - 1) * perPage,
        page * perPage
      ),
      pagination: {
        page,
        per_page: perPage,
        total_count: all.length,
      },
    }));

    await expect(
      collectAllMCardsDistributorCards(readPage)
    ).resolves.toHaveLength(201);
    expect(readPage.mock.calls).toEqual([
      [1, 100],
      [2, 100],
      [3, 100],
    ]);
  });

  it('groups global transactions by nested Distributor lineage and keeps the latest activity', () => {
    expect(
      summarizeUatDistributorTransactions(
        [
          { distributor_uuid: '00000000-0000-4000-8000-000000000001' },
          { distributor_uuid: '00000000-0000-4000-8000-000000000002' },
        ],
        [
          {
            transaction_uuid: '00000000-0000-4000-8000-000000000011',
            occurred_at: '2026-07-20T10:00:00Z',
            cardholder_card: {
              distributor_card: {
                distributor: {
                  distributor_uuid:
                    '00000000-0000-4000-8000-000000000001',
                },
              },
            },
          },
          {
            transaction_uuid: '00000000-0000-4000-8000-000000000012',
            occurred_at: '2026-07-21T12:30:00Z',
            distributor_uuid: '00000000-0000-4000-8000-000000000001',
          },
        ]
      )
    ).toEqual([
      {
        id: '00000000-0000-4000-8000-000000000001',
        transactionCount: 2,
        lastActivityAt: '2026-07-21T12:30:00.000Z',
        status: 'available',
      },
      {
        id: '00000000-0000-4000-8000-000000000002',
        transactionCount: 0,
        lastActivityAt: null,
        status: 'available',
      },
    ]);
  });
});
