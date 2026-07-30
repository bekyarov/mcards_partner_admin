"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CreditCard,
  Eye,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  adminQueryKeys,
  privateQueryOptions,
} from "@/lib/client/admin-query";

type TransactionCategory =
  | "Earn"
  | "Redemption"
  | "Purchase"
  | "Adjustment";

type AgencyTransaction = {
  id: string;
  amount: string;
  currency: string | null;
  occurredAt: string;
  status: string;
  title: string;
  category: TransactionCategory;
  merchantName: string | null;
  cardholder: {
    id: string | null;
    name: string | null;
    email: string | null;
  };
  distributorOrganizationId: string;
  distributorName: string;
  distributorBrandColor: string;
  programId: string;
};

type AgencyTransactionsModel = {
  source: "mCards";
  scope: "governed_distributors";
  distributors: Array<{
    id: string;
    name: string;
    brandColor: string;
    available: boolean;
  }>;
  items: AgencyTransaction[];
  totals: {
    transactionCount: number;
    providerRecordCount: number;
    distinctCardholderCount: number;
    activeDistributorCount: number;
    amounts: Array<{ currency: string; value: string }>;
  };
  coverage: {
    page: number;
    perPage: number;
    complete: boolean;
    availableDistributorCount: number;
    unavailableDistributorCount: number;
    statement: string;
  };
};

export function AgencyTransactionsConsole({
  organizationId,
}: {
  organizationId: string;
}) {
  const [queryText, setQueryText] = useState("");
  const [distributorId, setDistributorId] = useState("all");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<AgencyTransaction | null>(null);
  const query = useQuery(
    privateQueryOptions<AgencyTransactionsModel>({
      queryKey: [
        ...adminQueryKeys.partner(organizationId),
        "transactions",
      ],
      url: `/api/v1/organizations/${organizationId}/mcards/activity/transactions?perPage=100`,
      fallback: "Live mCards transactions could not be loaded",
    })
  );
  const model = query.data ?? null;
  const rows = useMemo(() => {
    if (!model) return [];
    const search = queryText.trim().toLowerCase();
    return model.items.filter((row) => {
      const haystack = [
        row.id,
        row.title,
        row.merchantName,
        row.distributorName,
        row.cardholder.name,
        row.cardholder.email,
        row.cardholder.id,
        row.category,
        row.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return (
        (!search || haystack.includes(search)) &&
        (distributorId === "all" ||
          row.distributorOrganizationId === distributorId) &&
        (category === "all" || row.category === category)
      );
    });
  }, [category, distributorId, model, queryText]);

  if (query.isPending && !model) {
    return <TransactionsLoading />;
  }

  if (query.error && !model) {
    return (
      <section className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        <p className="font-medium">Transactions unavailable</p>
        <p className="mt-1">{query.error.message}</p>
        <Button
          className="mt-4"
          onClick={() => void query.refetch()}
          size="sm"
          variant="outline"
        >
          <RefreshCw className="size-4" />
          Try again
        </Button>
      </section>
    );
  }

  if (!model) return null;
  const amountDetail =
    model.totals.amounts
      .map(({ currency, value }) => formatMoney(value, currency))
      .join(" · ") || "No provider-supplied volume";
  const singleAmount = model.totals.amounts[0];
  const average =
    model.totals.amounts.length === 1 &&
    model.totals.transactionCount > 0 &&
    singleAmount
      ? formatMoney(
          Number(singleAmount.value) / model.totals.transactionCount,
          singleAmount.currency
        )
      : "—";

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric
          detail={`${model.totals.transactionCount} summarized transactions`}
          label="Total volume"
          value={
            model.totals.amounts.length === 1 && singleAmount
              ? formatMoney(singleAmount.value, singleAmount.currency)
              : model.totals.amounts.length > 1
                ? `${model.totals.amounts.length} currencies`
                : "—"
          }
        />
        <Metric
          detail={
            model.totals.amounts.length === 1
              ? "Across all distributors"
              : amountDetail
          }
          label="Average value"
          value={average}
        />
        <Metric
          detail={`Across ${model.distributors.length} governed distributors`}
          label="Active distributors"
          value={String(model.totals.activeDistributorCount)}
        />
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/60">
        <div className="flex flex-col gap-3 border-b p-4 xl:flex-row">
          <div className="relative min-w-64 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              className="pl-9"
              onChange={(event) => setQueryText(event.target.value)}
              placeholder="Search reference, cardholder, distributor, or description"
              value={queryText}
            />
          </div>
          <select
            aria-label="Distributor"
            className="h-9 min-w-48 rounded-md border border-zinc-200 bg-white px-3 text-sm shadow-xs"
            onChange={(event) => setDistributorId(event.target.value)}
            value={distributorId}
          >
            <option value="all">All distributors</option>
            {model.distributors.map((distributor) => (
              <option key={distributor.id} value={distributor.id}>
                {distributor.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Transaction type"
            className="h-9 min-w-44 rounded-md border border-zinc-200 bg-white px-3 text-sm shadow-xs"
            onChange={(event) => setCategory(event.target.value)}
            value={category}
          >
            <option value="all">All transaction types</option>
            {["Earn", "Redemption", "Purchase", "Adjustment"].map(
              (item) => (
                <option key={item}>{item}</option>
              )
            )}
          </select>
          <Button
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
            variant="outline"
          >
            <RefreshCw
              className={`size-4 ${query.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
        {query.error ? (
          <p className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Refresh failed. Showing the most recently loaded transactions.
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-sm">
            <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-medium">Transaction</th>
                <th className="px-4 py-3 font-medium">Distributor</th>
                <th className="px-4 py-3 font-medium">Cardholder</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr
                  className="hover:bg-zinc-50/70"
                  key={`${row.distributorOrganizationId}:${row.id}`}
                >
                  <td className="px-4 py-4">
                    <p className="font-medium">{row.title}</p>
                    <p className="mt-1 max-w-44 truncate font-mono text-xs text-zinc-500">
                      {row.id.toUpperCase()}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <DistributorLogo transaction={row} />
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium">
                      {row.cardholder.name ?? "Anonymous cardholder"}
                    </p>
                    <p className="mt-1 max-w-52 truncate text-xs text-zinc-500">
                      {row.cardholder.email ??
                        row.cardholder.id ??
                        "Provider identity withheld"}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <CategoryBadge category={row.category} />
                  </td>
                  <td className="px-4 py-4 text-zinc-600">
                    {formatDate(row.occurredAt)}
                  </td>
                  <td className="px-4 py-4 text-right font-semibold tabular-nums">
                    {formatMoney(row.amount, row.currency)}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="px-4 py-4">
                    <Button
                      onClick={() => setSelected(row)}
                      size="sm"
                      variant="outline"
                    >
                      <Eye className="size-4" />
                      Details
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No transactions match these filters.
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-zinc-50/60 px-4 py-3 text-xs text-zinc-500">
          <span>
            Showing {rows.length} of {model.totals.providerRecordCount} provider
            records
          </span>
          <span>{model.coverage.statement}</span>
        </div>
      </section>
      <TransactionPreview
        onOpenChange={(open) => !open && setSelected(null)}
        transaction={selected}
      />
    </div>
  );
}

function TransactionsLoading() {
  return (
    <div aria-busy="true" className="space-y-5">
      <span className="sr-only">Loading transactions from mCards…</span>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            className="h-32 animate-pulse rounded-lg border bg-white"
            key={item}
          />
        ))}
      </div>
      <div className="h-[440px] animate-pulse rounded-lg border bg-white" />
    </div>
  );
}

function TransactionPreview({
  transaction,
  onOpenChange,
}: {
  transaction: AgencyTransaction | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={Boolean(transaction)} onOpenChange={onOpenChange}>
      <DialogContent className="!inset-y-0 !left-auto !right-0 !top-0 h-screen !max-w-xl !translate-x-0 !translate-y-0 content-start overflow-y-auto rounded-none border-y-0 border-r-0 p-0 sm:w-full">
        {transaction ? (
          <>
            <DialogHeader className="border-b px-6 py-5 pr-14">
              <DistributorLogo transaction={transaction} />
              <DialogTitle className="mt-3">Transaction details</DialogTitle>
              <DialogDescription className="font-mono">
                {transaction.id.toUpperCase()}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-5 p-6">
              <div className="rounded-xl bg-zinc-950 p-5 text-white">
                <div className="flex items-start justify-between">
                  <StatusBadge dark status={transaction.status} />
                  <CreditCard className="size-5 text-white/60" />
                </div>
                <p className="mt-8 text-sm text-white/60">
                  Transaction amount
                </p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">
                  {formatMoney(transaction.amount, transaction.currency)}
                </p>
                <p className="mt-3 text-sm text-white/70">
                  {transaction.title}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Detail label="Type" value={transaction.category} />
                <Detail
                  label="Date"
                  value={formatDate(transaction.occurredAt)}
                />
                <Detail
                  label="Currency"
                  value={transaction.currency ?? "Not supplied"}
                />
                <Detail
                  label="Status"
                  value={formatStatus(transaction.status)}
                />
              </div>
              <section className="rounded-lg border p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Cardholder
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-zinc-100">
                    <UserRound className="size-4 text-zinc-600" />
                  </span>
                  <div>
                    <p className="font-medium">
                      {transaction.cardholder.name ?? "Anonymous cardholder"}
                    </p>
                    <p className="text-sm text-zinc-500">
                      {transaction.cardholder.email ??
                        transaction.cardholder.id ??
                        "Provider identity withheld"}
                    </p>
                  </div>
                </div>
              </section>
              <section className="rounded-lg border p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Ledger information
                </p>
                <dl className="mt-3 grid gap-3 text-sm">
                  <LedgerDetail
                    label="Reference"
                    value={transaction.id.toUpperCase()}
                  />
                  <LedgerDetail
                    label="Distributor"
                    value={transaction.distributorName}
                  />
                  <LedgerDetail
                    label="Program ID"
                    value={transaction.programId}
                  />
                  {transaction.merchantName ? (
                    <LedgerDetail
                      label="Merchant"
                      value={transaction.merchantName}
                    />
                  ) : null}
                </dl>
              </section>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DistributorLogo({
  transaction,
}: {
  transaction: Pick<
    AgencyTransaction,
    "distributorBrandColor" | "distributorName"
  >;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full text-white shadow-sm"
        style={{ backgroundColor: transaction.distributorBrandColor }}
      >
        <Building2 className="size-4" />
      </span>
      <span className="font-medium">{transaction.distributorName}</span>
    </div>
  );
}

function CategoryBadge({ category }: { category: TransactionCategory }) {
  const incoming = category === "Earn" || category === "Adjustment";
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
      {incoming ? (
        <ArrowDownLeft className="size-3.5 text-emerald-600" />
      ) : (
        <ArrowUpRight className="size-3.5 text-sky-600" />
      )}
      {category}
    </span>
  );
}

function StatusBadge({
  status,
  dark = false,
}: {
  status: string;
  dark?: boolean;
}) {
  const normalized = status.toLowerCase();
  const failed =
    normalized.includes("declin") ||
    normalized.includes("fail") ||
    normalized.includes("revers");
  const pending =
    normalized.includes("pending") || normalized.includes("authoriz");
  const className = dark
    ? "bg-white/10 text-white"
    : failed
      ? "bg-rose-50 text-rose-700"
      : pending
        ? "bg-sky-50 text-sky-700"
        : "bg-emerald-50 text-emerald-700";
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${className}`}
    >
      {formatStatus(status)}
    </span>
  );
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
      <p className="mt-1 truncate text-xs text-zinc-500" title={detail}>
        {detail}
      </p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-50 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}

function LedgerDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="max-w-[65%] break-all text-right font-mono">{value}</dd>
    </div>
  );
}

function formatMoney(value: number | string, currency: string | null) {
  if (!currency) return `${value}`;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(Number(value));
  } catch {
    return `${value} ${currency}`;
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function formatStatus(value: string) {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}
