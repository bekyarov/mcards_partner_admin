"use client";

import { Bell, Mail, MessageSquareText, Plus, Send } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const channels = [
  { icon: Mail, title: "Email", detail: "2,840 reachable", color: "bg-blue-50 text-blue-600" },
  { icon: MessageSquareText, title: "SMS", detail: "1,924 reachable", color: "bg-violet-50 text-violet-600" },
  { icon: Bell, title: "Push", detail: "608 reachable", color: "bg-amber-50 text-amber-600" },
];

const recentCampaigns = [
  { name: "August cardholder preview", channels: "Email · Push", sent: "—", engagement: "—", date: "Draft", status: "Draft" },
  { name: "Summer member update", channels: "Email · Push", sent: "2,716", engagement: "48.2%", date: "Jul 8", status: "Sent" },
  { name: "New cardholder benefit", channels: "Email · SMS · Push", sent: "2,403", engagement: "56.7%", date: "Jun 24", status: "Sent" },
  { name: "Weekend reward reminder", channels: "Push", sent: "592", engagement: "31.4%", date: "Jun 14", status: "Sent" },
  { name: "Card activation reminder", channels: "Email · SMS", sent: "814", engagement: "42.8%", date: "Jun 3", status: "Sent" },
  { name: "May community news", channels: "Email", sent: "2,621", engagement: "46.1%", date: "May 28", status: "Sent" },
  { name: "Member survey", channels: "Email · Push", sent: "2,112", engagement: "38.9%", date: "May 17", status: "Sent" },
  { name: "New reward partners", channels: "Push · SMS", sent: "1,756", engagement: "51.3%", date: "May 5", status: "Sent" },
];

export function OneTimeCampaigns({ compact = false, seeAllHref }: { compact?: boolean; seeAllHref?: string }) {
  const visibleCampaigns = compact ? recentCampaigns.slice(0, 4) : recentCampaigns;
  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-zinc-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-semibold">One-time campaigns</h2><p className="mt-1 text-sm text-zinc-500">Send an announcement or promotion across one or more channels.</p></div>
        <Button size="sm" onClick={() => toast.success("Campaign draft created")}><Send className="size-4" /> New campaign</Button>
      </div>
      <div className="grid gap-px bg-zinc-100 sm:grid-cols-3">
        {channels.map(({ icon: Icon, title, detail, color }) => (
          <button key={title} onClick={() => toast(`${title} selected`)} className="flex items-center gap-3 bg-white p-4 text-left transition hover:bg-zinc-50">
            <span className={`grid size-9 place-items-center rounded-lg ${color}`}><Icon className="size-4" /></span>
            <span className="flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-zinc-500">{detail}</span></span><Plus className="size-4 text-zinc-400" />
          </button>
        ))}
      </div>
      <div className="border-t border-zinc-100">
          <div className="flex items-center justify-between px-5 py-4"><div><h3 className="text-sm font-semibold">{compact ? "Recent campaigns" : "All campaigns"}</h3><p className="mt-0.5 text-xs text-zinc-500">Delivery and engagement across all channels</p></div>{compact && seeAllHref ? <Link href={seeAllHref} className="text-xs font-semibold text-zinc-600 hover:text-zinc-950">See all</Link> : null}</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-y border-zinc-100 bg-zinc-50 text-[11px] uppercase tracking-wider text-zinc-500"><tr><th className="px-5 py-2.5 font-medium">Campaign</th><th className="px-4 py-2.5 font-medium">Channels</th><th className="px-4 py-2.5 font-medium">Status</th><th className="px-4 py-2.5 font-medium">Delivered</th><th className="px-4 py-2.5 font-medium">Engagement</th><th className="px-5 py-2.5 text-right font-medium">Updated</th></tr></thead>
              <tbody className="divide-y divide-zinc-100">{visibleCampaigns.map((campaign) => <tr key={campaign.name} className="hover:bg-zinc-50"><td className="px-5 py-3 font-medium">{campaign.name}</td><td className="px-4 py-3 text-zinc-500">{campaign.channels}</td><td className="px-4 py-3"><span className={campaign.status === "Draft" ? "rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700" : "rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700"}>{campaign.status}</span></td><td className="px-4 py-3 text-zinc-600">{campaign.sent}</td><td className="px-4 py-3"><span className="font-medium text-emerald-700">{campaign.engagement}</span></td><td className="px-5 py-3 text-right text-zinc-500">{campaign.date}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
    </section>
  );
}
