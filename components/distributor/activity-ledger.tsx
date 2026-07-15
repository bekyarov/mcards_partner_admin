"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Search, Store } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { Distributor, Transaction } from "@/lib/network-builder/types";

export function ActivityLedger({ distributor, transactions }: { distributor: Distributor; transactions: Transaction[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [merchant, setMerchant] = useState("all");
  const rows = useMemo(() => transactions.map((transaction) => ({
    ...transaction,
    category: transactionCategory(transaction.description),
    merchant: merchantName(transaction.description, distributor.name),
  })), [distributor.name, transactions]);
  const merchants = [...new Set(rows.map((row) => row.merchant))];
  const filtered = rows.filter((row) => {
    const matchesQuery = [row.description, row.id, row.cardholderId, anonymousId(row.cardholderId), row.merchant].join(" ").toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (category === "all" || row.category === category) && (merchant === "all" || row.merchant === merchant);
  });

  return (
    <div>
      <div className="flex flex-col gap-3 border-b border-zinc-200 p-4 lg:flex-row">
        <div className="relative min-w-64 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
          <Input className="pl-9" onChange={(event) => setQuery(event.target.value)} placeholder="Search cardholder, merchant, transaction, or reference" value={query} />
        </div>
        <select aria-label="Transaction type" className="h-9 min-w-44 rounded-md border border-zinc-200 bg-white px-3 text-sm shadow-xs" onChange={(event) => setCategory(event.target.value)} value={category}>
          <option value="all">All transaction types</option>
          {["Earn", "Purchase", "Redemption"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Merchant" className="h-9 min-w-48 rounded-md border border-zinc-200 bg-white px-3 text-sm shadow-xs" onChange={(event) => setMerchant(event.target.value)} value={merchant}>
          <option value="all">All merchants</option>
          {merchants.map((value) => <option key={value}>{value}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500"><tr><th className="px-4 py-3 font-medium">Cardholder</th><th className="px-4 py-3 font-medium">Merchant</th><th className="px-4 py-3 font-medium">Transaction</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 text-right font-medium">Amount</th><th className="px-4 py-3 font-medium">Status</th></tr></thead>
          <tbody className="divide-y divide-zinc-100">{filtered.map((row) => {
            const incoming = row.category === "Earn";
            return <tr className="transition-colors hover:bg-zinc-50/70" key={row.id}>
              <td className="px-4 py-4"><div className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">{anonymousAvatar(row.cardholderId)}</span><span><span className="block font-medium text-zinc-900">Anonymous cardholder</span><span className="mt-0.5 block font-mono text-xs text-zinc-500">{anonymousId(row.cardholderId)}</span></span></div></td>
              <td className="px-4 py-4"><div className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-md border border-zinc-200 bg-white text-zinc-600"><Store className="size-3.5" /></span><span><span className="block font-medium text-zinc-900">{row.merchant}</span><span className="mt-0.5 block text-xs text-zinc-500">Card network merchant</span></span></div></td>
              <td className="px-4 py-4"><span className="block font-medium text-zinc-900">{row.description}</span><span className="mt-1 inline-flex items-center gap-1.5 text-xs text-zinc-500">{incoming ? <ArrowDownLeft className="size-3.5 text-emerald-600" /> : <ArrowUpRight className="size-3.5 text-sky-600" />}{row.category} · {row.id.toUpperCase()}</span></td>
              <td className="px-4 py-4 text-zinc-600">{formatDate(row.createdAt)}</td><td className="px-4 py-4 text-right font-semibold tabular-nums text-zinc-900">{formatMoney(row.amount, row.currency)}</td><td className="px-4 py-4"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Completed</span></td>
            </tr>;
          })}</tbody>
        </table>
        {!filtered.length ? <div className="p-10 text-center text-sm text-zinc-500">No activity matches these filters.</div> : null}
      </div>
    </div>
  );
}

export function anonymousId(value: string) { return `ANON-${value.replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase().padStart(6, "0")}`; }
export function anonymousAvatar(value: string) { return `A${value.replace(/\D/g, "").slice(-1) || "0"}`; }
export function merchantName(description: string, distributorName: string) { const value = description.toLowerCase(); if (value.includes("grocery")) return "Fresh Market"; if (value.includes("tool") || value.includes("project")) return "Home Improvement Store"; if (value.includes("merch")) return `${distributorName} Shop`; if (value.includes("event") || value.includes("game")) return `${distributorName} Venue`; return `${distributorName} Partner`; }
export function transactionCategory(description: string) { const value = description.toLowerCase(); return value.includes("earn") || value.includes("reward") ? "Earn" : value.includes("purchase") ? "Purchase" : "Redemption"; }
function formatMoney(value: number, currency: string) { return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value); }
function formatDate(value: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value}T00:00:00`)); }
