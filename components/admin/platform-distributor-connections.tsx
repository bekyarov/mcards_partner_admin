'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, Link2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type LocalDistributor = {
  id: string;
  name: string;
  status: 'active' | 'suspended' | 'archived';
};

type UatConnection = {
  id: string;
  name: string;
  apiBaseUrl: string;
};

type MCardsDistributor = {
  id: string;
  name: string;
  marketer: {
    id: string;
    name: string | null;
  } | null;
  linkedOrganization: {
    id: string;
    name: string;
    mappingSetId: string;
    mappingStatus: string;
  } | null;
};

type DistributorActivity = {
  id: string;
  transactionCount: number | null;
  lastActivityAt: string | null;
  status: 'available' | 'unavailable';
};

type DiscoveryResponse = {
  connectionId: string;
  fetchedAt: string;
  items: MCardsDistributor[];
};

type ActivityResponse = {
  connectionId: string;
  fetchedAt: string;
  items: DistributorActivity[];
};

type MCardsDistributorCard = {
  id: string;
  title: string;
  imageUrl: string | null;
  status: string;
};

type DistributorCardsResponse = {
  connectionId: string;
  distributorId: string;
  fetchedAt: string;
  items: MCardsDistributorCard[];
};

async function responseError(response: Response, fallback: string) {
  const result = (await response.json().catch(() => null)) as {
    error?: string;
    message?: string;
  } | null;
  return result?.message ?? result?.error ?? fallback;
}

export function PlatformDistributorConnections({
  distributors,
  connections,
  canManage,
}: {
  distributors: LocalDistributor[];
  connections: UatConnection[];
  canManage: boolean;
}) {
  const activeLocalDistributors = distributors.filter(
    ({ status }) => status === 'active'
  );
  const [connectionId] = useState(connections[0]?.id ?? '');
  const [items, setItems] = useState<MCardsDistributor[]>([]);
  const [activityById, setActivityById] = useState<
    Record<string, DistributorActivity>
  >({});
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [activityFetchedAt, setActivityFetchedAt] = useState<string | null>(
    null
  );
  const [query, setQuery] = useState('');
  const [modalDistributor, setModalDistributor] =
    useState<MCardsDistributor | null>(null);
  const [localDistributorId, setLocalDistributorId] = useState(
    activeLocalDistributors[0]?.id ?? ''
  );
  const [associationConfirmed, setAssociationConfirmed] = useState(false);
  const [cards, setCards] = useState<MCardsDistributorCard[]>([]);
  const [primaryCardId, setPrimaryCardId] = useState('');
  const [cardsLoading, setCardsLoading] = useState(false);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadActivity = useCallback(
    async (selectedConnectionId: string, signal?: AbortSignal) => {
      setActivityLoading(true);
      setActivityFetchedAt(null);
      try {
        const response = await fetch(
          `/api/v1/platform/mcards/distributors/activity?connectionId=${encodeURIComponent(selectedConnectionId)}`,
          {
            headers: { 'X-Request-ID': crypto.randomUUID() },
            cache: 'no-store',
            signal,
          }
        );
        if (!response.ok) throw new Error('provider_activity_failed');
        const result = (await response.json()) as ActivityResponse;
        setActivityById(
          Object.fromEntries(result.items.map((item) => [item.id, item]))
        );
        setActivityFetchedAt(result.fetchedAt);
      } catch (loadError) {
        if (
          loadError instanceof DOMException &&
          loadError.name === 'AbortError'
        ) {
          return;
        }
        setActivityById({});
      } finally {
        if (!signal?.aborted) setActivityLoading(false);
      }
    },
    []
  );

  const loadDistributors = useCallback(
    async (signal?: AbortSignal) => {
      if (!connectionId) {
        setItems([]);
        setFetchedAt(null);
        return;
      }
      setLoading(true);
      setError(null);
      setActivityById({});
      try {
        const response = await fetch(
          `/api/v1/platform/mcards/distributors?connectionId=${encodeURIComponent(connectionId)}`,
          {
            headers: { 'X-Request-ID': crypto.randomUUID() },
            cache: 'no-store',
            signal,
          }
        );
        if (!response.ok) throw new Error('provider_discovery_failed');
        const result = (await response.json()) as DiscoveryResponse;
        setItems(result.items);
        setFetchedAt(result.fetchedAt);
        void loadActivity(result.connectionId, signal);
      } catch (loadError) {
        if (
          loadError instanceof DOMException &&
          loadError.name === 'AbortError'
        ) {
          return;
        }
        setItems([]);
        setFetchedAt(null);
        setError(
          'The UAT Distributor API could not be loaded. Check the connection health and credential.'
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [connectionId, loadActivity]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDistributors(controller.signal);
    return () => controller.abort();
  }, [loadDistributors]);

  useEffect(() => {
    if (!modalDistributor || !connectionId) {
      setCards([]);
      setPrimaryCardId('');
      setCardsError(null);
      return;
    }
    const controller = new AbortController();
    setCardsLoading(true);
    setCards([]);
    setPrimaryCardId('');
    setCardsError(null);
    void fetch(
      `/api/v1/platform/mcards/distributors/${modalDistributor.id}/cards?connectionId=${encodeURIComponent(connectionId)}`,
      {
        headers: { 'X-Request-ID': crypto.randomUUID() },
        cache: 'no-store',
        signal: controller.signal,
      }
    )
      .then(async (response) => {
        if (!response.ok) throw new Error('provider_cards_failed');
        const result = (await response.json()) as DistributorCardsResponse;
        setCards(result.items);
      })
      .catch((loadError) => {
        if (
          loadError instanceof DOMException &&
          loadError.name === 'AbortError'
        ) {
          return;
        }
        setCardsError(
          'The Distributor Cards could not be loaded from UAT. Retry after checking the connection.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setCardsLoading(false);
      });
    return () => controller.abort();
  }, [connectionId, modalDistributor]);

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized
      ? items.filter((item) =>
          `${item.name} ${item.id} ${item.marketer?.name ?? ''} ${item.linkedOrganization?.name ?? ''}`
            .toLowerCase()
            .includes(normalized)
        )
      : items;
  }, [items, query]);

  const linkedMappingCanBeCompleted =
    modalDistributor?.linkedOrganization !== null &&
    ['draft', 'invalid'].includes(
      modalDistributor?.linkedOrganization?.mappingStatus ?? ''
    );
  const linkedMappingIsOperational = ['active', 'degraded'].includes(
    modalDistributor?.linkedOrganization?.mappingStatus ?? ''
  ) || modalDistributor?.linkedOrganization?.mappingStatus === 'valid';
  const canConfigureMapping =
    Boolean(modalDistributor) &&
    (!modalDistributor?.linkedOrganization || linkedMappingCanBeCompleted);

  function openDistributor(item: MCardsDistributor) {
    setModalDistributor(item);
    setLocalDistributorId(
      item.linkedOrganization?.id ?? activeLocalDistributors[0]?.id ?? ''
    );
    setAssociationConfirmed(false);
    setCards([]);
    setPrimaryCardId('');
    setCardsError(null);
  }

  async function validateMapping(
    distributorId: string,
    mappingSetId: string
  ) {
    const validation = await fetch(
      `/api/v1/platform/distributors/${distributorId}/mcards-mappings/${mappingSetId}/validate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: '{}',
      }
    );
    if (!validation.ok) {
      throw new Error(
        await responseError(
          validation,
          'UAT mapping validation failed'
        )
      );
    }
  }

  async function connect(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !canManage ||
      !modalDistributor ||
      !canConfigureMapping ||
      !localDistributorId ||
      !primaryCardId ||
      !associationConfirmed
    ) {
      return;
    }
    setConnecting(true);
    let mappingCreated = false;
    try {
      const response = await fetch(
        `/api/v1/platform/distributors/${localDistributorId}/mcards-mappings`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            connectionId,
            associationConfirmed: true,
            resources: [
              {
                resourceType: 'distributor',
                externalId: modalDistributor.id,
                label: modalDistributor.name.slice(0, 160),
              },
              {
                resourceType: 'distributor_card',
                externalId: primaryCardId,
                isPrimary: true,
                label:
                  cards
                    .find(({ id }) => id === primaryCardId)
                    ?.title.slice(0, 160) ?? null,
              },
            ],
          }),
        }
      );
      if (!response.ok) {
        throw new Error(
          await responseError(response, 'Mapping creation failed')
        );
      }
      const mapping = (await response.json()) as { mappingSetId: string };
      mappingCreated = true;
      await validateMapping(
        localDistributorId,
        mapping.mappingSetId
      );
      toast.success('mCards Distributor connected and validated');
      setModalDistributor(null);
      setAssociationConfirmed(false);
      await loadDistributors();
    } catch (connectError) {
      toast.error(
        `${
          mappingCreated
            ? 'The mapping was saved but not validated'
            : 'The mCards Distributor could not be connected'
        }: ${
          connectError instanceof Error
            ? connectError.message
            : 'unknown error'
        }`
      );
    } finally {
      setConnecting(false);
    }
  }

  const activeConnection = connections.find(({ id }) => id === connectionId);

  return (
    <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b p-5">
        <div>
          <div className="flex items-center gap-2">
            <Link2 className="size-5 text-teal-700" />
            <h2 className="font-semibold">mCards Distributor connections</h2>
          </div>
          <p className="mt-1 text-sm text-zinc-500">
            UAT Distributors, transaction coverage, recent activity, and local
            connections.
          </p>
        </div>
        <Button
          disabled={loading || activityLoading || !connectionId}
          onClick={() => void loadDistributors()}
          size="sm"
          variant="outline"
        >
          <RefreshCw
            className={`size-4 ${loading || activityLoading ? 'animate-spin' : ''}`}
          />
          Refresh
        </Button>
      </div>

      {!connections.length ? (
        <div className="p-5 text-sm text-zinc-600">
          No active UAT connection is available.{' '}
          <Link
            className="font-medium text-teal-700 underline"
            href="/platform/mcards"
          >
            Configure and activate an mCards connection
          </Link>
          .
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
            <div>
              <p className="font-medium">
                {loading
                  ? 'Loading UAT Distributors…'
                  : `${items.length} UAT Distributors`}
              </p>
              <p className="text-xs text-zinc-500">
                {fetchedAt
                  ? `Distributor list fetched ${new Date(fetchedAt).toLocaleString()}`
                  : 'Waiting for a successful UAT response'}
                {activityFetchedAt
                  ? ` · activity fetched ${new Date(activityFetchedAt).toLocaleString()}`
                  : activityLoading
                    ? ' · loading activity…'
                    : ''}
              </p>
            </div>
            <Input
              className="max-w-xs"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search mCards Distributors"
              value={query}
            />
          </div>

          {error ? (
            <p className="m-5 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              {error}
            </p>
          ) : null}
          {!error && !loading ? (
            <div className="max-h-[42rem] overflow-y-auto">
              <div className="sticky top-0 z-10 hidden grid-cols-[minmax(0,1.35fr)_minmax(0,.8fr)_110px_170px_minmax(190px,.9fr)] gap-3 border-b bg-zinc-50 px-4 py-2 text-xs font-medium uppercase tracking-wide text-zinc-500 lg:grid">
                <span>Distributor</span>
                <span>Marketer</span>
                <span>Transactions</span>
                <span>Last transaction activity</span>
                <span>Local connection</span>
              </div>
              <div className="divide-y">
                {filteredItems.map((item) => {
                  const activity = activityById[item.id];
                  const activityUnavailable =
                    !activityLoading &&
                    (!activity || activity.status === 'unavailable');
                  return (
                    <div
                      className="grid gap-3 p-4 transition-colors hover:bg-zinc-50 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,.8fr)_110px_170px_minmax(190px,.9fr)] lg:items-center"
                      key={item.id}
                    >
                      <div>
                        <p className="font-medium">{item.name}</p>
                        <p className="font-mono text-xs text-zinc-500">
                          {item.id}
                        </p>
                      </div>
                      <div className="text-sm text-zinc-600">
                        {item.marketer?.name ?? 'No marketer name'}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-zinc-900">
                          {activity?.transactionCount !== null &&
                          activity?.transactionCount !== undefined
                            ? activity.transactionCount.toLocaleString()
                            : activityLoading
                              ? 'Loading…'
                              : 'Unavailable'}
                        </p>
                        {activity?.transactionCount === 0 ? (
                          <span className="text-xs text-zinc-400">No data</span>
                        ) : null}
                      </div>
                      <div className="text-sm text-zinc-600">
                        {activity?.lastActivityAt
                          ? new Date(
                              activity.lastActivityAt
                            ).toLocaleString()
                          : activityLoading
                            ? 'Loading…'
                            : activityUnavailable
                              ? 'Unavailable'
                              : 'No activity'}
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          {item.linkedOrganization ? (
                            <>
                              <span className="inline-flex rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800">
                                {item.linkedOrganization.name}
                              </span>
                              <p className="mt-1 text-xs capitalize text-zinc-500">
                                Mapping{' '}
                                {item.linkedOrganization.mappingStatus}
                              </p>
                            </>
                          ) : (
                            <span className="text-sm text-zinc-400">
                              Not connected
                            </span>
                          )}
                        </div>
                        <Button
                          onClick={() => openDistributor(item)}
                          size="sm"
                          variant={
                            item.linkedOrganization ? 'outline' : 'default'
                          }
                        >
                          {item.linkedOrganization &&
                          ['draft', 'invalid'].includes(
                            item.linkedOrganization.mappingStatus
                          )
                            ? 'Complete'
                            : item.linkedOrganization
                              ? 'View'
                              : 'Connect'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {!filteredItems.length ? (
                  <p className="p-5 text-sm text-zinc-500">
                    No mCards Distributors match this view.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      )}

      <Dialog
        onOpenChange={(open) => {
          if (!open) setModalDistributor(null);
        }}
        open={Boolean(modalDistributor)}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {modalDistributor?.linkedOrganization
                ? 'mCards Distributor connection'
                : 'Connect mCards Distributor'}
            </DialogTitle>
            <DialogDescription>
              {modalDistributor?.name} · {modalDistributor?.id}
            </DialogDescription>
          </DialogHeader>

          {modalDistributor ? (
            <div className="grid gap-4">
              <div className="grid gap-3 rounded-lg border bg-zinc-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    UAT connection
                  </p>
                  <p className="mt-1 font-medium">
                    {activeConnection?.name ?? 'mCards UAT'}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {activeConnection?.apiBaseUrl}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    Activity
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 font-medium">
                    <Activity className="size-4 text-teal-700" />
                    {activityById[modalDistributor.id]?.transactionCount ??
                      'No transaction data'}{' '}
                    transactions
                  </p>
                  <p className="text-xs text-zinc-500">
                    {activityById[modalDistributor.id]?.lastActivityAt
                      ? `Last activity ${new Date(
                          activityById[modalDistributor.id]!.lastActivityAt!
                        ).toLocaleString()}`
                      : 'No recent activity'}
                  </p>
                </div>
              </div>

              {modalDistributor.linkedOrganization ? (
                <div
                  className={`rounded-lg border p-4 ${
                    !linkedMappingIsOperational
                      ? 'border-amber-200 bg-amber-50'
                      : 'border-emerald-200 bg-emerald-50'
                  }`}
                >
                  <p
                    className={`text-sm font-medium ${
                      !linkedMappingIsOperational
                        ? 'text-amber-900'
                        : 'text-emerald-900'
                    }`}
                  >
                    {linkedMappingCanBeCompleted
                      ? `Connection to ${modalDistributor.linkedOrganization.name} is incomplete`
                      : `Connected to ${modalDistributor.linkedOrganization.name}`}
                  </p>
                  <p
                    className={`mt-1 text-xs capitalize ${
                      !linkedMappingIsOperational
                        ? 'text-amber-800'
                        : 'text-emerald-800'
                    }`}
                  >
                    Mapping {modalDistributor.linkedOrganization.mappingStatus}
                  </p>
                </div>
              ) : null}

              {canConfigureMapping ? (
                <form className="grid gap-4" onSubmit={connect}>
                  <div className="grid gap-2">
                    <Label htmlFor="local-distributor">
                      Local Distributor
                    </Label>
                    <select
                      className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
                      disabled={Boolean(
                        modalDistributor.linkedOrganization
                      )}
                      id="local-distributor"
                      onChange={(event) =>
                        setLocalDistributorId(event.target.value)
                      }
                      required
                      value={localDistributorId}
                    >
                      <option value="">Select a local Distributor</option>
                      {activeLocalDistributors.map((distributor) => (
                        <option key={distributor.id} value={distributor.id}>
                          {distributor.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="primary-distributor-card">
                      Primary Distributor Card
                    </Label>
                    <select
                      className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
                      disabled={cardsLoading || Boolean(cardsError)}
                      id="primary-distributor-card"
                      onChange={(event) =>
                        setPrimaryCardId(event.target.value)
                      }
                      required
                      value={primaryCardId}
                    >
                      <option value="">
                        {cardsLoading
                          ? 'Loading Distributor Cards…'
                          : 'Select the primary Distributor Card'}
                      </option>
                      {cards.map((card) => (
                        <option key={card.id} value={card.id}>
                          {card.title}
                          {card.status !== 'unknown'
                            ? ` · ${card.status}`
                            : ''}
                        </option>
                      ))}
                    </select>
                    {cardsError ? (
                      <p className="text-xs text-amber-700">{cardsError}</p>
                    ) : !cardsLoading && cards.length === 0 ? (
                      <p className="text-xs text-amber-700">
                        This mCards Distributor has no Distributor Cards and
                        cannot be connected yet.
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-500">
                        The selected card becomes the program scope used by
                        Card, Benefits, Supporters, and Activity.
                      </p>
                    )}
                  </div>
                  <label className="flex items-center gap-2 rounded-md border p-3 text-sm text-zinc-700">
                    <input
                      checked={associationConfirmed}
                      onChange={(event) =>
                        setAssociationConfirmed(event.target.checked)
                      }
                      required
                      type="checkbox"
                    />
                    I confirmed these two Distributor records belong together.
                  </label>
                  <DialogFooter>
                    <Button
                      disabled={
                        !canManage ||
                        connecting ||
                        cardsLoading ||
                        !localDistributorId ||
                        !primaryCardId ||
                        !associationConfirmed
                      }
                      type="submit"
                    >
                      {connecting
                        ? 'Connecting…'
                        : linkedMappingCanBeCompleted
                          ? 'Complete Connection'
                          : 'Connect Distributor'}
                    </Button>
                  </DialogFooter>
                  {!canManage ? (
                    <p className="text-xs text-zinc-500">
                      Integration management permission is required to connect
                      records.
                    </p>
                  ) : null}
                </form>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
