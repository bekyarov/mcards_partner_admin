"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Building2, CreditCard, Eye, Search, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Cardholder, Distributor, Transaction } from "@/lib/network-builder/types";

type TransactionRow = Transaction & { distributor: Distributor; cardholder?: Cardholder; category: "Earn" | "Redemption" | "Purchase" | "Adjustment" };

export function TransactionsManager({ transactions, distributors, cardholders }: { transactions: Transaction[]; distributors: Distributor[]; cardholders: Cardholder[] }) {
  const [query, setQuery] = useState("");
  const [distributorId, setDistributorId] = useState("all");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<TransactionRow | null>(null);

  const rows = useMemo<TransactionRow[]>(() => transactions.flatMap((transaction) => {
    const distributor = distributors.find((item) => item.id === transaction.distributorId);
    if (!distributor) return [];
    return [{ ...transaction, distributor, cardholder: cardholders.find((item) => item.id === transaction.cardholderId), category: getCategory(transaction.description) }];
  }), [cardholders, distributors, transactions]);

  const filtered = rows.filter((row) => {
    const haystack = [row.id, row.description, row.distributor.name, row.cardholder?.name, row.cardholder?.email, row.category].join(" ").toLowerCase();
    return (!query || haystack.includes(query.toLowerCase())) && (distributorId === "all" || row.distributorId === distributorId) && (category === "all" || row.category === category);
  });
  const volume = rows.reduce((sum, row) => sum + row.amount, 0);
  const average = rows.length ? volume / rows.length : 0;

  return <div className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-3">
      <Metric label="Total volume" value={formatMoney(volume)} detail={`${rows.length} completed transactions`} />
      <Metric label="Average value" value={formatMoney(average)} detail="Across all distributors" />
      <Metric label="Active distributors" value={String(new Set(rows.map((row) => row.distributorId)).size)} detail="With ledger activity" />
    </div>

    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/60">
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row">
        <div className="relative min-w-64 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" /><Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search reference, cardholder, distributor, or description" /></div>
        <select aria-label="Distributor" className="h-9 min-w-48 rounded-md border border-zinc-200 bg-white px-3 text-sm shadow-xs" value={distributorId} onChange={(event) => setDistributorId(event.target.value)}><option value="all">All distributors</option>{distributors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        <select aria-label="Transaction type" className="h-9 min-w-44 rounded-md border border-zinc-200 bg-white px-3 text-sm shadow-xs" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">All transaction types</option>{["Earn", "Redemption", "Purchase", "Adjustment"].map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-sm">
        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500"><tr><th className="px-4 py-3 font-medium">Transaction</th><th className="px-4 py-3 font-medium">Distributor</th><th className="px-4 py-3 font-medium">Cardholder</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 text-right font-medium">Amount</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Action</th></tr></thead>
        <tbody className="divide-y">{filtered.map((row) => <tr key={row.id} className="hover:bg-zinc-50/70">
          <td className="px-4 py-4"><p className="font-medium">{row.description}</p><p className="mt-1 font-mono text-xs text-zinc-500">{row.id.toUpperCase()}</p></td>
          <td className="px-4 py-4"><DistributorLogo distributor={row.distributor} /></td>
          <td className="px-4 py-4"><p className="font-medium">{row.cardholder?.name ?? "Unknown cardholder"}</p><p className="mt-1 text-xs text-zinc-500">{row.cardholder?.email ?? row.cardholderId}</p></td>
          <td className="px-4 py-4"><CategoryBadge category={row.category} /></td><td className="px-4 py-4 text-zinc-600">{formatDate(row.createdAt)}</td><td className="px-4 py-4 text-right font-semibold tabular-nums">{formatMoney(row.amount, row.currency)}</td><td className="px-4 py-4"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">Completed</span></td><td className="px-4 py-4"><Button size="sm" variant="outline" onClick={() => setSelected(row)}><Eye className="size-4" />Details</Button></td>
        </tr>)}</tbody>
      </table>{!filtered.length ? <div className="p-10 text-center text-sm text-zinc-500">No transactions match these filters.</div> : null}</div>
    </section>
    <TransactionPreview transaction={selected} onOpenChange={(open) => !open && setSelected(null)} />
  </div>;
}

function TransactionPreview({ transaction, onOpenChange }: { transaction: TransactionRow | null; onOpenChange: (open: boolean) => void }) {
  return <Dialog open={Boolean(transaction)} onOpenChange={onOpenChange}><DialogContent className="!inset-y-0 !left-auto !right-0 !top-0 h-screen !max-w-xl !translate-x-0 !translate-y-0 content-start overflow-y-auto rounded-none border-y-0 border-r-0 p-0 sm:w-full">{transaction ? <>
    <DialogHeader className="border-b px-6 py-5 pr-14"><DistributorLogo distributor={transaction.distributor} /><DialogTitle className="mt-3">Transaction details</DialogTitle><DialogDescription className="font-mono">{transaction.id.toUpperCase()}</DialogDescription></DialogHeader>
    <div className="grid gap-5 p-6">
      <div className="rounded-xl bg-zinc-950 p-5 text-white"><div className="flex items-start justify-between"><span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Completed</span><CreditCard className="size-5 text-white/60" /></div><p className="mt-8 text-sm text-white/60">Transaction amount</p><p className="mt-1 text-3xl font-semibold tabular-nums">{formatMoney(transaction.amount, transaction.currency)}</p><p className="mt-3 text-sm text-white/70">{transaction.description}</p></div>
      <div className="grid grid-cols-2 gap-3"><Detail label="Type" value={transaction.category} /><Detail label="Date" value={formatDate(transaction.createdAt)} /><Detail label="Currency" value={transaction.currency} /><Detail label="Status" value="Completed" /></div>
      <section className="rounded-lg border p-4"><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Cardholder</p><div className="mt-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-zinc-100"><UserRound className="size-4 text-zinc-600" /></span><div><p className="font-medium">{transaction.cardholder?.name ?? "Unknown cardholder"}</p><p className="text-sm text-zinc-500">{transaction.cardholder?.email ?? transaction.cardholderId}</p></div></div>{transaction.cardholder?.phone ? <p className="mt-3 border-t pt-3 text-sm text-zinc-600">{transaction.cardholder.phone}</p> : null}</section>
      <section className="rounded-lg border p-4"><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Ledger information</p><dl className="mt-3 grid gap-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-zinc-500">Reference</dt><dd className="font-mono">{transaction.id.toUpperCase()}</dd></div><div className="flex justify-between gap-4"><dt className="text-zinc-500">Distributor ID</dt><dd className="font-mono">{transaction.distributorId}</dd></div><div className="flex justify-between gap-4"><dt className="text-zinc-500">Cardholder ID</dt><dd className="font-mono">{transaction.cardholderId}</dd></div></dl></section>
    </div>
  </> : null}</DialogContent></Dialog>;
}

function DistributorLogo({ distributor }: { distributor: Distributor }) { return <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-full text-white shadow-sm" style={{ backgroundColor: distributor.brand.primary }}><Building2 className="size-4" /></span><span className="font-medium">{distributor.name}</span></div>; }
function CategoryBadge({ category }: { category: TransactionRow["category"] }) { const incoming = category === "Earn" || category === "Adjustment"; return <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">{incoming ? <ArrowDownLeft className="size-3.5 text-emerald-600" /> : <ArrowUpRight className="size-3.5 text-sky-600" />}{category}</span>; }
function Metric({ label, value, detail }: { label: string; value: string; detail: string }) { return <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50"><p className="text-sm text-zinc-500">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-zinc-500">{detail}</p></div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-zinc-50 p-3"><p className="text-xs text-zinc-500">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div>; }
function getCategory(description: string): TransactionRow["category"] { const value = description.toLowerCase(); if (value.includes("redemption") || value.includes("perk") || value.includes("gift")) return "Redemption"; if (value.includes("purchase")) return "Purchase"; if (value.includes("earn") || value.includes("reward")) return "Earn"; return "Adjustment"; }
function formatMoney(value: number, currency = "USD") { return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value); }
function formatDate(value: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(`${value}T00:00:00`)); }
