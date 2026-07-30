"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownLeft,
  ChartNoAxesCombined,
  CircleDollarSign,
  ReceiptText,
  RefreshCw,
  Search,
  Store,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MetricTile } from "@/components/shared/metric-tile";
import {
  AdminApiError,
  distributorOperationQueryOptions,
} from "@/lib/client/admin-query";

export type LyraReadSurface =
  | "cardholders"
  | "cards"
  | "transactions"
  | "merchants"
  | "campaigns"
  | "currency"
  | "round-ups";

const labels: Record<LyraReadSurface, string> = {
  cardholders: "Cardholders",
  cards: "Cards & accounts",
  transactions: "Transactions",
  merchants: "Locations & terminals",
  campaigns: "Provider campaigns",
  currency: "Currency & balances",
  "round-ups": "Round-ups",
};

const descriptions: Record<LyraReadSurface, string> = {
  cardholders: "Search and inspect mapped cardholder records.",
  cards: "Inspect issued cards and linked accounts.",
  transactions: "Filter and review mapped card activity.",
  merchants: "Review mapped merchant locations and terminals.",
  campaigns: "Inspect campaign delivery and activation activity.",
  currency: "Review mapped currency and balance data.",
  "round-ups": "Inspect round-up configuration and activity.",
};

const errorGuidance: Record<string, string> = {
  mapping_unavailable:
    "No confirmed, validated mCards mapping is available. A platform operator must connect the Distributor and complete validation.",
  connection_unavailable:
    "The mapped mCards connection is not active. Check the platform connection status and health.",
};

function endpoint(
  organizationId: string,
  surface: LyraReadSurface,
  page = 1
) {
  const root = `/api/v1/distributors/${organizationId}/operations`;
  const paths: Record<LyraReadSurface, string> = {
    cardholders: "/cardholders?perPage=40",
    cards: "/cards?perPage=20",
    transactions: `/activity/transactions?perPage=40&page=${page}`,
    merchants: "/activity/merchant-references?perPage=40",
    campaigns: "/activity/campaigns?perPage=40",
    currency: "/activity/currency?perPage=40",
    "round-ups": "/activity/round-ups",
  };
  return `${root}${paths[surface]}`;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown, fallback = "—") {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function number(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function label(value: unknown, index: number) {
  const item = record(value);
  return (
    ["displayName", "name", "title", "merchantName", "id"]
      .map((key) => item?.[key])
      .find((candidate) => typeof candidate === "string") ?? `Item ${index + 1}`
  );
}

function collections(model: Record<string, unknown>) {
  const result: { key: string; items: unknown[] }[] = [];
  for (const [key, value] of Object.entries(model)) {
    if (Array.isArray(value)) result.push({ key, items: value });
    const nested = record(value);
    if (!nested) continue;
    for (const [nestedKey, nestedValue] of Object.entries(nested)) {
      if (Array.isArray(nestedValue)) {
        result.push({ key: `${key} ${nestedKey}`, items: nestedValue });
      }
    }
  }
  return result.slice(0, 8);
}

export function LyraReadConsole({
  organizationId,
  organizationName,
  surfaces,
  labelOverrides,
}: {
  organizationId: string;
  organizationName?: string;
  surfaces: readonly LyraReadSurface[];
  labelOverrides?: Partial<Record<LyraReadSurface, string>>;
}) {
  const [surface, setSurface] = useState(surfaces[0]);
  const [query, setQuery] = useState("");
  const [transactionPage, setTransactionPage] = useState(1);
  const queryClient = useQueryClient();
  const result = useQuery(
    distributorOperationQueryOptions<Record<string, unknown>>(
      organizationId,
      surface === "transactions" && transactionPage > 1
        ? `${surface}:page:${transactionPage}`
        : surface,
      endpoint(organizationId, surface, transactionPage)
    )
  );
  const model = result.data ?? null;
  const errorCode =
    result.error instanceof AdminApiError
      ? result.error.code ?? "provider_unavailable"
      : result.error
        ? "network_unavailable"
        : null;

  const title = labelOverrides?.[surface] ?? labels[surface];

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
      <div className="flex flex-col gap-3 border-b border-zinc-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-semibold text-zinc-950">{title}</h2>
          <p className="mt-1 text-sm text-zinc-500">
            {descriptions[surface]}
          </p>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
          {surface === "cardholders" || surface === "transactions" ? (
            <div className="relative w-full max-w-md">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                className="pl-9"
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  surface === "cardholders"
                    ? "Search"
                    : "Search transaction or reference"
                }
                value={query}
              />
            </div>
          ) : null}
          <Button
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
            variant="outline"
          >
            <RefreshCw
              className={`size-4 ${result.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {surfaces.length > 1 ? (
        <div
          className="flex flex-wrap gap-2 border-b border-zinc-200 px-4 py-3"
          role="tablist"
          aria-label="Operational data"
        >
          {surfaces.map((item) => (
            <Button
              aria-selected={surface === item}
              key={item}
              onClick={() => {
                setQuery("");
                setSurface(item);
              }}
              onMouseEnter={() => {
                void queryClient.prefetchQuery(
                  distributorOperationQueryOptions<Record<string, unknown>>(
                    organizationId,
                    item,
                    endpoint(organizationId, item)
                  )
                );
              }}
              role="tab"
              size="sm"
              variant={surface === item ? "default" : "outline"}
            >
              {labelOverrides?.[item] ?? labels[item]}
            </Button>
          ))}
        </div>
      ) : null}

      {result.isPending ? <LoadingRows /> : null}
      {result.isError && !model ? (
        <div className="m-4 flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="size-5 shrink-0 text-amber-700" />
          <p className="text-sm leading-6 text-amber-950">
            {errorGuidance[errorCode ?? ""] ??
              "This is not an empty result. The provider read is degraded."}{" "}
            (<code>{errorCode}</code>)
          </p>
        </div>
      ) : null}
      {model ? (
        <>
          {result.isError ? (
            <div className="m-4 flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <AlertTriangle className="size-5 shrink-0 text-amber-700" />
              <p className="text-sm leading-6 text-amber-950">
                Refresh failed; showing the most recently loaded data.{" "}
                (<code>{errorCode}</code>)
              </p>
            </div>
          ) : null}
          <SurfaceContent
            model={model}
            onTransactionPageChange={(page) => {
              setQuery("");
              setTransactionPage(page);
            }}
            organizationName={organizationName}
            query={query}
            surface={surface}
          />
          <ProviderMetadata model={model} />
        </>
      ) : null}
    </section>
  );
}

function SurfaceContent({
  model,
  onTransactionPageChange,
  organizationName,
  query,
  surface,
}: {
  model: Record<string, unknown>;
  onTransactionPageChange: (page: number) => void;
  organizationName?: string;
  query: string;
  surface: LyraReadSurface;
}) {
  if (surface === "cardholders") {
    return <CardholderTable items={array(model.items)} query={query} />;
  }
  if (surface === "transactions") {
    return (
      <TransactionTable
        model={model}
        onPageChange={onTransactionPageChange}
        organizationName={organizationName}
        query={query}
      />
    );
  }
  if (surface === "campaigns") {
    return <CampaignTable model={model} />;
  }
  if (surface === "merchants") {
    return <MerchantTable items={array(model.locations)} />;
  }
  return <GenericCollections model={model} />;
}

function CardholderTable({
  items,
  query,
}: {
  items: unknown[];
  query: string;
}) {
  const filtered = useMemo(() => {
    const term = query.toLowerCase();
    return items.filter((item) =>
      Object.values(record(item) ?? {})
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [items, query]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
          <tr>
            <th className="px-5 py-3 font-medium">Name</th>
            <th className="px-5 py-3 font-medium">Contact</th>
            <th className="px-5 py-3 font-medium">Status</th>
            <th className="px-5 py-3 font-medium">Issued</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {filtered.map((value, index) => {
            const item = record(value);
            const cards = array(item?.cards);
            const firstCard = record(cards[0]);
            return (
              <tr
                className="transition-colors hover:bg-zinc-50/70"
                key={text(item?.id, String(index))}
              >
                <td className="px-5 py-4 font-medium text-zinc-900">
                  {text(item?.displayName, "Unnamed cardholder")}
                </td>
                <td className="px-5 py-4 text-zinc-600">
                  {text(item?.email)}
                  <br />
                  {text(item?.phone)}
                </td>
                <td className="px-5 py-4 capitalize text-zinc-700">
                  {text(item?.status, "Unknown")}
                </td>
                <td className="px-5 py-4 text-zinc-600">
                  {firstCard
                    ? `${text(firstCard.programTitle, "Card")} · •••• ${text(
                        firstCard.lastFour
                      )}`
                    : "Not issued"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!filtered.length ? <EmptyState label="No cardholders match this search." /> : null}
    </div>
  );
}

function TransactionTable({
  model,
  onPageChange,
  organizationName,
  query,
}: {
  model: Record<string, unknown>;
  onPageChange: (page: number) => void;
  organizationName?: string;
  query: string;
}) {
  const rows = array(model.programs).flatMap((program) => {
    const programRecord = record(program);
    const programId = text(programRecord?.programId, "Mapped program");
    return array(programRecord?.items).map((item): Record<string, unknown> => ({
      ...(record(item) ?? {}),
      programId,
    }));
  });
  const term = query.toLowerCase();
  const filtered = rows.filter((row) =>
    [row.id, row.programId, row.status].join(" ").toLowerCase().includes(term)
  );
  const pagination = transactionPagination(model);

  return (
    <div>
      <TransactionStats model={model} />
      <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] text-sm">
        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
          <tr>
            <th className="px-5 py-3 font-medium">Cardholder</th>
            <th className="px-5 py-3 font-medium">Merchant</th>
            <th className="px-5 py-3 font-medium">Transaction</th>
            <th className="px-5 py-3 font-medium">Date</th>
            <th className="px-5 py-3 text-right font-medium">Amount</th>
            <th className="px-5 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {filtered.map((row, index) => {
            const id = text(row.id, `transaction-${index}`);
            return (
              <tr
                className="transition-colors hover:bg-zinc-50/70"
                key={id}
              >
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                      {avatarLabel(id)}
                    </span>
                    <span>
                      <span className="block font-medium text-zinc-900">
                        Anonymous cardholder
                      </span>
                      <span className="mt-0.5 block font-mono text-xs text-zinc-500">
                        {anonymousReference(id)}
                      </span>
                    </span>
                  </div>
                </td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-md border border-zinc-200 bg-white text-zinc-600">
                      <Store className="size-3.5" />
                    </span>
                    <span>
                      <span className="block font-medium text-zinc-900">
                        {organizationName
                          ? `${organizationName} Partner`
                          : "Card network merchant"}
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">
                        Mapped card program
                      </span>
                    </span>
                  </div>
                </td>
                <td className="px-5 py-4">
                  <span className="block font-medium text-zinc-900">
                    Card activity
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-zinc-500">
                    <ArrowDownLeft className="size-3.5 text-emerald-600" />
                    Network · {shortReference(id)}
                  </span>
                </td>
                <td className="px-5 py-4 text-zinc-600">
                  {formatDate(text(row.occurredAt, ""))}
                </td>
                <td className="px-5 py-4 text-right font-semibold tabular-nums text-zinc-900">
                  {formatMoney(number(row.amount), text(row.currency, "USD"))}
                </td>
                <td className="px-5 py-4">
                  <span className={transactionStatusClass(text(row.status, "Completed"))}>
                    {text(row.status, "Completed")}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!filtered.length ? <EmptyState label="No activity matches this search." /> : null}
      </div>
      {pagination.totalCount > pagination.perPage ? (
        <div className="flex flex-col gap-3 border-t border-zinc-100 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-zinc-500">
            Showing page {pagination.page} · {rows.length} of{" "}
            {pagination.totalCount.toLocaleString()} provider records
          </p>
          <div className="flex gap-2">
            <Button
              disabled={!pagination.hasPrevious}
              onClick={() => onPageChange(pagination.page - 1)}
              size="sm"
              variant="outline"
            >
              Previous
            </Button>
            <Button
              disabled={!pagination.hasNext}
              onClick={() => onPageChange(pagination.page + 1)}
              size="sm"
              variant="outline"
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function transactionPagination(model: Record<string, unknown>) {
  const paginations = array(model.programs)
    .map((program) => record(record(program)?.pagination))
    .filter((value): value is Record<string, unknown> => Boolean(value));
  const page = paginations.reduce(
    (maximum, pagination) =>
      Math.max(maximum, number(pagination.page) ?? 1),
    1
  );
  const perPage = paginations.reduce(
    (maximum, pagination) =>
      Math.max(
        maximum,
        number(pagination.per_page ?? pagination.perPage) ?? 40
      ),
    40
  );
  const totalCount = paginations.reduce(
    (total, pagination) =>
      total +
      (number(pagination.total_count ?? pagination.totalCount) ?? 0),
    0
  );
  const hasNext = paginations.some((pagination) => {
    const currentPage = number(pagination.page) ?? 1;
    const currentPerPage =
      number(pagination.per_page ?? pagination.perPage) ?? 40;
    const currentTotal =
      number(pagination.total_count ?? pagination.totalCount) ?? 0;
    return currentPage * currentPerPage < currentTotal;
  });
  return {
    page,
    perPage,
    totalCount,
    hasPrevious: page > 1,
    hasNext,
  };
}

function TransactionStats({ model }: { model: Record<string, unknown> }) {
  const summaries = array(model.programs).map((program) =>
    record(record(program)?.sourceFacts)
  );
  const transactionCount = summaries.reduce(
    (total, summary) => total + (number(summary?.transactionCount) ?? 0),
    0
  );
  const distinctCardholders = summaries.reduce(
    (total, summary) =>
      total + (number(summary?.distinctCardholderCount) ?? 0),
    0
  );
  const totalAmount = summaries.reduce(
    (total, summary) => total + (number(summary?.totalAmount) ?? 0),
    0
  );
  const currencies = [
    ...new Set(
      summaries
        .map((summary) => text(summary?.currency, ""))
        .filter(Boolean)
    ),
  ];
  const currency = currencies.length === 1 ? currencies[0] : "USD";
  const average = transactionCount > 0 ? totalAmount / transactionCount : 0;

  return (
    <div className="grid gap-3 border-b border-zinc-200 bg-zinc-50/70 p-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricTile
        detail="Provider summary across mapped programs"
        icon={ReceiptText}
        label="Transactions"
        tone="blue"
        value={transactionCount.toLocaleString()}
      />
      <MetricTile
        detail={
          currencies.length > 1
            ? "Multiple currencies in provider summary"
            : "Total transaction amount"
        }
        icon={CircleDollarSign}
        label="Transaction volume"
        tone="teal"
        value={
          currencies.length > 1
            ? "Mixed"
            : formatMoney(totalAmount, currency)
        }
      />
      <MetricTile
        detail="Provider-reported unique audience"
        icon={UsersRound}
        label="Cardholders"
        tone="amber"
        value={distinctCardholders.toLocaleString()}
      />
      <MetricTile
        detail="Volume divided by summary transactions"
        icon={ChartNoAxesCombined}
        label="Average transaction"
        tone="slate"
        value={
          currencies.length > 1 ? "Mixed" : formatMoney(average, currency)
        }
      />
    </div>
  );
}

function CampaignTable({ model }: { model: Record<string, unknown> }) {
  const rows = array(model.programs).flatMap((program) => {
    const programRecord = record(program);
    return array(programRecord?.items).map((item): Record<string, unknown> => ({
      ...(record(item) ?? {}),
      programId: text(programRecord?.programId, "Mapped program"),
    }));
  });
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
          <tr>
            <th className="px-5 py-3 font-medium">Campaign</th>
            <th className="px-5 py-3 font-medium">Program</th>
            <th className="px-5 py-3 font-medium">Delivered</th>
            <th className="px-5 py-3 font-medium">Activated</th>
            <th className="px-5 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((row, index) => (
            <tr key={text(row.id, String(index))}>
              <td className="px-5 py-4 font-medium text-zinc-900">
                {text(row.name, "Untitled campaign")}
              </td>
              <td className="px-5 py-4 font-mono text-xs text-zinc-500">
                {shortReference(text(row.programId))}
              </td>
              <td className="px-5 py-4 tabular-nums text-zinc-700">
                {number(row.deliveredCount) ?? 0}
              </td>
              <td className="px-5 py-4 tabular-nums text-zinc-700">
                {number(row.activatedCount) ?? 0}
              </td>
              <td className="px-5 py-4">
                <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium capitalize text-zinc-700">
                  {text(row.status, "Unknown")}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length ? <EmptyState label="No provider campaigns were returned." /> : null}
    </div>
  );
}

function MerchantTable({ items }: { items: unknown[] }) {
  return (
    <div className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">
      {items.map((value, index) => {
        const item = record(value);
        return (
          <article className="rounded-lg border border-zinc-200 p-4" key={text(item?.id, String(index))}>
            <span className="grid size-9 place-items-center rounded-md border border-zinc-200 text-zinc-600">
              <Store className="size-4" />
            </span>
            <h3 className="mt-3 font-medium text-zinc-950">
              {text(item?.name, "Unnamed location")}
            </h3>
            <p className="mt-1 text-sm leading-5 text-zinc-500">
              {text(item?.address, "No address supplied")}
            </p>
          </article>
        );
      })}
      {!items.length ? <EmptyState label="No mapped locations were returned." /> : null}
    </div>
  );
}

function GenericCollections({ model }: { model: Record<string, unknown> }) {
  const groups = collections(model);
  if (!groups.length || groups.every(({ items }) => !items.length)) {
    return <EmptyState label="The mapped read succeeded and returned no records." />;
  }
  return (
    <div className="grid gap-4 p-5 lg:grid-cols-2">
      {groups.map(({ key, items }) => (
        <article className="rounded-lg border border-zinc-200 p-4" key={key}>
          <h3 className="font-medium capitalize text-zinc-950">
            {key.replaceAll("_", " ")} ({items.length})
          </h3>
          <ul className="mt-3 divide-y divide-zinc-100">
            {items.slice(0, 10).map((item, index) => (
              <li className="py-2.5 text-sm text-zinc-700" key={`${key}-${index}`}>
                {String(label(item, index))}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

function ProviderMetadata({ model }: { model: Record<string, unknown> }) {
  const freshness = record(model.freshness);
  const coverage = record(model.coverage);
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-zinc-100 bg-zinc-50/70 px-5 py-3 text-[11px] text-zinc-500">
      <span>Source: {text(model.source, "mCards")}</span>
      <span>Scope: {text(model.scope, "mapped resources").replaceAll("_", " ")}</span>
      {freshness?.lastSuccessAt ? (
        <span>Last success: {formatDate(String(freshness.lastSuccessAt))}</span>
      ) : null}
      {coverage?.explanation ? (
        <span className="basis-full">{String(coverage.explanation)}</span>
      ) : null}
    </div>
  );
}

function LoadingRows() {
  return (
    <div aria-live="polite" className="divide-y divide-zinc-100">
      {[0, 1, 2, 3, 4].map((item) => (
        <div className="flex items-center gap-4 px-5 py-4" key={item}>
          <span className="size-9 animate-pulse rounded-full bg-zinc-100" />
          <span className="h-4 w-40 animate-pulse rounded bg-zinc-100" />
          <span className="ml-auto h-4 w-24 animate-pulse rounded bg-zinc-100" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="p-10 text-center text-sm text-zinc-500">{label}</div>;
}

function avatarLabel(value: string) {
  const character = value.replace(/[^a-z0-9]/gi, "").slice(-1).toUpperCase();
  return `A${character || "1"}`;
}

function anonymousReference(value: string) {
  const compact = value.replace(/[^a-z0-9]/gi, "").slice(-7).toUpperCase();
  return `ANON-${compact.padStart(7, "0")}`;
}

function shortReference(value: string) {
  return value ? value.slice(0, 12).toUpperCase() : "—";
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "—"
    : new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
}

function formatMoney(value: number | null, currency: string) {
  if (value === null) return "—";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

function transactionStatusClass(status: string) {
  const normalized = status.toLowerCase();
  const tone =
    normalized === "declined" ||
    normalized === "failed" ||
    normalized === "reversed"
      ? "bg-rose-50 text-rose-700"
      : normalized === "authorized" || normalized === "pending"
        ? "bg-sky-50 text-sky-700"
        : "bg-emerald-50 text-emerald-700";
  return `rounded-full px-2.5 py-1 text-xs font-medium capitalize ${tone}`;
}
