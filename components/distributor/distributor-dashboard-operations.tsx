"use client";

import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import {
  Activity,
  CreditCard,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { MetricTile } from "@/components/shared/metric-tile";
import { Button } from "@/components/ui/button";
import { distributorOperationQueryOptions } from "@/lib/client/admin-query";

type TransactionRow = {
  id: string;
  amount: number;
  currency: string;
  occurredAt: string;
  status: string;
  programId: string;
};

type OperationsSnapshot = {
  cardholders: number | null;
  transactions: number | null;
  campaigns: number | null;
  recentTransactions: TransactionRow[];
};

const emptySnapshot: OperationsSnapshot = {
  cardholders: null,
  transactions: null,
  campaigns: null,
  recentTransactions: [],
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function numeric(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function transactionsFrom(model: unknown): TransactionRow[] {
  const programs = asArray(asRecord(model)?.programs);
  return programs.flatMap((program) => {
    const programRecord = asRecord(program);
    const programId = String(programRecord?.programId ?? "");
    return asArray(programRecord?.items).flatMap((item) => {
      const row = asRecord(item);
      const amount = numeric(row?.amount);
      if (!row || amount === null) return [];
      return [{
        id: String(row.id ?? ""),
        amount,
        currency: String(row.currency ?? "USD"),
        occurredAt: String(row.occurredAt ?? ""),
        status: String(row.status ?? "completed"),
        programId,
      }];
    });
  });
}

function transactionCount(model: unknown, rows: TransactionRow[]) {
  const programs = asArray(asRecord(model)?.programs);
  const sourceTotal = programs.reduce((total, program) => {
    const sourceFacts = asRecord(asRecord(program)?.sourceFacts);
    return total + (numeric(sourceFacts?.transactionCount) ?? 0);
  }, 0);
  return sourceTotal || rows.length;
}

function useOperationsSnapshot(organizationId: string) {
  const root = `/api/v1/distributors/${organizationId}/operations`;
  const [cardholdersQuery, transactionsQuery, campaignsQuery] = useQueries({
    queries: [
      distributorOperationQueryOptions<unknown>(
        organizationId,
        "cardholders",
        `${root}/cardholders?perPage=40`
      ),
      distributorOperationQueryOptions<unknown>(
        organizationId,
        "transactions",
        `${root}/activity/transactions?perPage=40`
      ),
      distributorOperationQueryOptions<unknown>(
        organizationId,
        "campaigns",
        `${root}/activity/campaigns?perPage=40`
      ),
    ],
  });

  const cardholderModel = asRecord(cardholdersQuery.data);
  const transactionModel = transactionsQuery.data ?? null;
  const campaignModel = asRecord(campaignsQuery.data);
  const rows = transactionsFrom(transactionModel);
  const campaignCount = campaignModel
    ? asArray(campaignModel.programs).reduce(
        (total, program) => total + asArray(asRecord(program)?.items).length,
        0
      )
    : null;

  if (
    cardholdersQuery.isPending &&
    transactionsQuery.isPending &&
    campaignsQuery.isPending
  ) {
    return emptySnapshot;
  }

  return {
    cardholders: cardholderModel
      ? numeric(asRecord(cardholderModel.pagination)?.totalCount) ??
        asArray(cardholderModel.items).length
      : null,
    transactions:
      transactionModel === null
        ? null
        : transactionCount(transactionModel, rows),
    campaigns: campaignCount,
    recentTransactions: rows
      .sort(
        (left, right) =>
          Date.parse(right.occurredAt) - Date.parse(left.occurredAt)
      )
      .slice(0, 5),
  };
}

export function DistributorOperationsMetrics({
  cardName,
  cardPublished,
  enabledFeatureCount,
  organizationId,
}: {
  cardName: string;
  cardPublished: boolean;
  enabledFeatureCount: number;
  organizationId: string;
}) {
  const snapshot = useOperationsSnapshot(organizationId);

  return (
    <>
      <MetricTile
        detail={
          snapshot.cardholders === null
            ? "Mapped provider data unavailable"
            : "Mapped provider records"
        }
        icon={UsersRound}
        label="Cardholders"
        tone="teal"
        value={snapshot.cardholders === null ? "—" : String(snapshot.cardholders)}
      />
      <MetricTile
        detail={
          snapshot.transactions === null
            ? "Mapped provider data unavailable"
            : "Recent provider activity"
        }
        icon={Activity}
        label="Transactions"
        tone="blue"
        value={
          snapshot.transactions === null ? "—" : String(snapshot.transactions)
        }
      />
      <MetricTile
        detail={
          snapshot.campaigns === null
            ? `${enabledFeatureCount} enabled capabilities`
            : `${snapshot.campaigns} provider campaigns`
        }
        icon={WalletCards}
        label="Features"
        tone="amber"
        value={String(enabledFeatureCount)}
      />
      <MetricTile
        detail={cardName}
        icon={CreditCard}
        label="Card status"
        tone="slate"
        value={cardPublished ? "Live" : "Draft"}
      />
    </>
  );
}

export function DistributorRecentActivity({
  activityHref,
  organizationId,
}: {
  activityHref: string;
  organizationId: string;
}) {
  const snapshot = useOperationsSnapshot(organizationId);

  return (
    <>
      <div className="divide-y divide-zinc-100">
        {snapshot.recentTransactions.length ? (
          snapshot.recentTransactions.map((transaction) => (
            <div className="flex items-center gap-3 p-4" key={transaction.id}>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                {avatarLabel(transaction.id)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900">
                  Card activity
                </span>
                <span className="mt-0.5 block truncate text-xs text-zinc-500">
                  Mapped card program · Network transaction
                </span>
                <span className="mt-0.5 block truncate font-mono text-[11px] text-zinc-400">
                  {shortReference(transaction.id)} ·{" "}
                  {formatDate(transaction.occurredAt)}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-zinc-900">
                {formatMoney(transaction.amount, transaction.currency)}
              </span>
            </div>
          ))
        ) : (
          <div className="p-8 text-center text-sm text-zinc-500">
            No recent mapped activity is available.
          </div>
        )}
      </div>
      <div className="border-t border-zinc-100 p-3">
        <Button asChild className="w-full" variant="ghost">
          <Link href={activityHref}>View all activity</Link>
        </Button>
      </div>
    </>
  );
}

function avatarLabel(value: string) {
  const character = value.replace(/[^a-z0-9]/gi, "").slice(-1).toUpperCase();
  return `A${character || "1"}`;
}

function shortReference(value: string) {
  return value ? `TXN-${value.slice(0, 8).toUpperCase()}` : "TXN";
}

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Unknown date"
    : new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
}
