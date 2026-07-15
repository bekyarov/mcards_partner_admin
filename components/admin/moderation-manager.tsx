"use client";

import { useMemo, useState } from "react";
import { Building2, CheckCircle2, Clock3, Eye, FileCheck2, Search, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Distributor } from "@/lib/network-builder/types";
import { cn } from "@/lib/utils";

type RequestType = "Landing page" | "Distributor profile" | "Card design" | "Campaign" | "Data import";
type ReviewStatus = "pending" | "approved" | "rejected";

type ModerationRequest = {
  id: string;
  distributorId: string;
  type: RequestType;
  title: string;
  summary: string;
  submittedBy: string;
  submittedAt: string;
  priority: "standard" | "high";
  status: ReviewStatus;
  field: string;
  previousValue?: string;
  proposedValue: string;
  reason: string;
};

const initialRequests: ModerationRequest[] = [
  { id: "mod-1", distributorId: "dist-nova", type: "Landing page", title: "Summer rewards hero copy", summary: "New seasonal headline, supporting copy, and primary call to action.", submittedBy: "Elena Marin", submittedAt: "Jul 15, 2026 · 10:42", priority: "standard", status: "pending", field: "Homepage hero", previousValue: "Rewards that fit your everyday", proposedValue: "More summer, more rewards\nEarn 2× points at participating Nova Market locations through August 31.", reason: "Align the public site with the approved summer campaign." },
  { id: "mod-2", distributorId: "dist-aria", type: "Distributor profile", title: "Business details and support hours", summary: "Updates the public description, contact number, and weekend support hours.", submittedBy: "Marcus Lee", submittedAt: "Jul 15, 2026 · 09:18", priority: "standard", status: "pending", field: "Public profile", previousValue: "Member support Monday–Friday", proposedValue: "Member support Monday–Saturday, 08:00–20:00\n+1 404 555 0140", reason: "The support team expanded its operating schedule." },
  { id: "mod-3", distributorId: "dist-river-city", type: "Card design", title: "Founders card artwork", summary: "Replaces the default card face with the approved club crest and navy gradient.", submittedBy: "Noah Williams", submittedAt: "Jul 14, 2026 · 16:03", priority: "high", status: "pending", field: "Digital card face", previousValue: "Default network card", proposedValue: "River City crest · Navy #102A43 to Blue #2457A7 · White typography", reason: "Required before the founders cohort invitation is sent." },
  { id: "mod-4", distributorId: "dist-home-depot", type: "Campaign", title: "Weekend activation bonus", summary: "A 500-point welcome bonus limited to newly activated cardholders.", submittedBy: "Priya Shah", submittedAt: "Jul 14, 2026 · 11:27", priority: "high", status: "pending", field: "Campaign rules", proposedValue: "Award 500 points after the first qualifying purchase. Valid Jul 18–20. One award per cardholder.", reason: "Increase first-purchase conversion during launch weekend." },
  { id: "mod-5", distributorId: "dist-nova", type: "Data import", title: "Cardholder import exception", summary: "Import contains 18 records missing a mobile number and requires an exception.", submittedBy: "Elena Marin", submittedAt: "Jul 13, 2026 · 14:51", priority: "standard", status: "approved", field: "Import validation", proposedValue: "Allow 18 of 1,246 records without mobile numbers; email identifiers are present and unique.", reason: "Legacy members only supplied email contact details." },
  { id: "mod-6", distributorId: "dist-aria", type: "Campaign", title: "Referral reward terms", summary: "Changes the reward window from 14 to 30 days.", submittedBy: "Marcus Lee", submittedAt: "Jul 12, 2026 · 13:05", priority: "standard", status: "rejected", field: "Campaign terms", previousValue: "Referral must activate within 14 days", proposedValue: "Referral must activate within 30 days", reason: "Match the longer onboarding sequence for membership organizations." },
];

export function ModerationManager({ distributors }: { distributors: Distributor[] }) {
  const [requests, setRequests] = useState(initialRequests);
  const [query, setQuery] = useState("");
  const [distributorId, setDistributorId] = useState("all");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("pending");
  const [selected, setSelected] = useState<ModerationRequest | null>(null);
  const distributorById = useMemo(() => new Map(distributors.map((item) => [item.id, item])), [distributors]);

  const filtered = useMemo(() => requests.filter((request) => {
    const distributor = distributorById.get(request.distributorId);
    const haystack = [request.title, request.summary, request.type, request.submittedBy, distributor?.name].join(" ").toLowerCase();
    return (!query || haystack.includes(query.toLowerCase()))
      && (distributorId === "all" || request.distributorId === distributorId)
      && (type === "all" || request.type === type)
      && (status === "all" || request.status === status);
  }), [distributorById, distributorId, query, requests, status, type]);

  const updateStatus = (id: string, nextStatus: ReviewStatus) => {
    setRequests((current) => current.map((request) => request.id === id ? { ...request, status: nextStatus } : request));
    setSelected((current) => current?.id === id ? { ...current, status: nextStatus } : current);
  };

  const pendingCount = requests.filter((item) => item.status === "pending").length;
  const highPriorityCount = requests.filter((item) => item.status === "pending" && item.priority === "high").length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric icon={Clock3} label="Awaiting review" value={pendingCount} detail="Across the network" />
        <Metric icon={ShieldCheck} label="High priority" value={highPriorityCount} detail="Needs attention" tone="amber" />
        <Metric icon={FileCheck2} label="Resolved" value={requests.length - pendingCount} detail="In this review period" tone="green" />
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/60">
        <div className="border-b border-zinc-200 p-4">
          <div className="flex flex-col gap-3 xl:flex-row">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" placeholder="Search requests, submitters, or distributors" />
            </div>
            <FilterSelect label="Distributor" value={distributorId} onChange={setDistributorId}>
              <option value="all">All distributors</option>
              {distributors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </FilterSelect>
            <FilterSelect label="Request type" value={type} onChange={setType}>
              <option value="all">All request types</option>
              {["Landing page", "Distributor profile", "Card design", "Campaign", "Data import"].map((item) => <option key={item}>{item}</option>)}
            </FilterSelect>
            <FilterSelect label="Status" value={status} onChange={setStatus}>
              <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
            </FilterSelect>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
              <tr><th className="px-4 py-3 font-medium">Request</th><th className="px-4 py-3 font-medium">Distributor</th><th className="px-4 py-3 font-medium">Type</th><th className="px-4 py-3 font-medium">Submitted</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {filtered.map((request) => (
                <tr key={request.id} className="hover:bg-zinc-50/70">
                  <td className="max-w-sm px-4 py-4"><div className="flex items-center gap-2"><p className="font-medium text-zinc-950">{request.title}</p>{request.priority === "high" ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">High</span> : null}</div><p className="mt-1 line-clamp-1 text-zinc-500">{request.summary}</p></td>
                  <td className="px-4 py-4"><DistributorLogo distributor={distributorById.get(request.distributorId)} showName /></td>
                  <td className="px-4 py-4 text-zinc-600">{request.type}</td>
                  <td className="px-4 py-4"><p>{request.submittedAt.split(" · ")[0]}</p><p className="mt-1 text-xs text-zinc-500">by {request.submittedBy}</p></td>
                  <td className="px-4 py-4"><StatusPill status={request.status} /></td>
                  <td className="px-4 py-4"><Button size="sm" variant="outline" onClick={() => setSelected(request)}><Eye className="size-4" />Preview</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length ? <div className="p-10 text-center text-sm text-zinc-500">No moderation requests match these filters.</div> : null}
        </div>
      </section>

      <RequestPreview request={selected} distributor={selected ? distributorById.get(selected.distributorId) : undefined} onOpenChange={(open) => !open && setSelected(null)} onStatusChange={updateStatus} />
    </div>
  );
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return <label className="grid gap-1 text-xs font-medium text-zinc-500"><span className="sr-only">{label}</span><select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="h-9 min-w-44 rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 shadow-xs outline-none focus:border-zinc-400">{children}</select></label>;
}

function Metric({ icon: Icon, label, value, detail, tone = "blue" }: { icon: typeof Clock3; label: string; value: number; detail: string; tone?: "blue" | "amber" | "green" }) {
  const colors = { blue: "bg-sky-50 text-sky-700", amber: "bg-amber-50 text-amber-700", green: "bg-emerald-50 text-emerald-700" };
  return <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50"><div className="flex items-start justify-between"><div><p className="text-sm text-zinc-500">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-zinc-500">{detail}</p></div><span className={cn("rounded-lg p-2", colors[tone])}><Icon className="size-5" /></span></div></div>;
}

function StatusPill({ status }: { status: ReviewStatus }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize", status === "pending" && "bg-amber-50 text-amber-800", status === "approved" && "bg-emerald-50 text-emerald-700", status === "rejected" && "bg-rose-50 text-rose-700")}>{status}</span>;
}

function RequestPreview({ request, distributor, onOpenChange, onStatusChange }: { request: ModerationRequest | null; distributor?: Distributor; onOpenChange: (open: boolean) => void; onStatusChange: (id: string, status: ReviewStatus) => void }) {
  return <Dialog open={Boolean(request)} onOpenChange={onOpenChange}><DialogContent className="!inset-y-0 !left-auto !right-0 !top-0 h-screen !max-w-xl !translate-x-0 !translate-y-0 content-start overflow-y-auto rounded-none border-y-0 border-r-0 p-0 sm:w-full">{request ? <>
    <DialogHeader className="border-b px-6 py-5 pr-14"><div className="mb-2"><DistributorLogo distributor={distributor} showName /></div><div className="flex items-center gap-2"><StatusPill status={request.status} />{request.priority === "high" ? <span className="text-xs font-medium text-amber-700">High priority</span> : null}</div><DialogTitle className="mt-1">{request.title}</DialogTitle><DialogDescription>{request.type}</DialogDescription></DialogHeader>
    <div className="grid gap-5 p-6">
      <div className="grid grid-cols-2 gap-3"><Detail label="Submitted by" value={request.submittedBy} /><Detail label="Submitted" value={request.submittedAt} /></div>
      <div><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Request summary</p><p className="mt-2 text-sm leading-6 text-zinc-700">{request.summary}</p></div>
      <div className="overflow-hidden rounded-lg border border-zinc-200"><div className="border-b bg-zinc-50 px-4 py-3"><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Preview · {request.field}</p></div>{request.previousValue ? <div className="border-b p-4"><p className="text-xs font-medium text-zinc-500">Current</p><p className="mt-2 whitespace-pre-line text-sm leading-6 text-zinc-500 line-through decoration-zinc-300">{request.previousValue}</p></div> : null}<div className="bg-emerald-50/40 p-4"><p className="text-xs font-medium text-emerald-700">Proposed</p><p className="mt-2 whitespace-pre-line text-sm font-medium leading-6 text-zinc-900">{request.proposedValue}</p></div></div>
      <div className="rounded-lg border border-zinc-200 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Submission note</p><p className="mt-2 text-sm leading-6 text-zinc-700">{request.reason}</p></div>
      <label className="grid gap-2 text-sm font-medium">Reviewer note<textarea className="min-h-24 resize-y rounded-md border border-zinc-200 p-3 text-sm font-normal outline-none focus:border-zinc-400" placeholder="Add an internal note or explain the decision…" /></label>
      <div className="flex gap-2 border-t pt-5"><Button className="flex-1" variant="outline" onClick={() => onStatusChange(request.id, "rejected")}><XCircle className="size-4" />Reject</Button><Button className="flex-1" onClick={() => onStatusChange(request.id, "approved")}><CheckCircle2 className="size-4" />Approve</Button></div>
    </div>
  </> : null}</DialogContent></Dialog>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-zinc-50 p-3"><p className="text-xs text-zinc-500">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div>;
}

function DistributorLogo({ distributor, showName = false }: { distributor?: Distributor; showName?: boolean }) {
  return <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-full text-white shadow-sm" style={{ backgroundColor: distributor?.brand.primary ?? "#71717a" }}><Building2 className="size-4" aria-hidden="true" /></span>{showName ? <span className="font-medium text-zinc-900">{distributor?.name ?? "Unknown distributor"}</span> : null}</div>;
}
