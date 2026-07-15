"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Mail,
  MessageSquareText,
  Play,
  Sparkles,
  Upload,
  UsersRound,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { OneTimeCampaigns } from "@/components/distributor/one-time-campaigns";
import { cn } from "@/lib/utils";

type Journey = {
  id: string;
  name: string;
  description: string;
  audience: string;
  status: "Live" | "Draft";
  channels: ("email" | "sms" | "push")[];
  accent: string;
};

const journeys: Journey[] = [
  {
    id: "welcome",
    name: "Member welcome",
    description: "Convert newly imported contacts into cardholders.",
    audience: "New contacts",
    status: "Live",
    channels: ["email", "sms"],
    accent: "bg-violet-500",
  },
  {
    id: "activation",
    name: "Card activation",
    description: "Nudge signed-up members to add and use their card.",
    audience: "Card not used",
    status: "Live",
    channels: ["email", "push", "sms"],
    accent: "bg-blue-500",
  },
  {
    id: "winback",
    name: "30-day win-back",
    description: "Bring cardholders back after a quiet month.",
    audience: "Inactive 30d",
    status: "Draft",
    channels: ["push", "email"],
    accent: "bg-amber-500",
  },
  {
    id: "invitation-reminder",
    name: "Invitation reminder",
    description: "Follow up with contacts who did not open or accept their first invitation.",
    audience: "Invite not accepted",
    status: "Draft",
    channels: ["email", "sms"],
    accent: "bg-rose-500",
  },
  {
    id: "first-purchase",
    name: "First purchase celebration",
    description: "Thank new cardholders and show them how their first payment made an impact.",
    audience: "First card payment",
    status: "Draft",
    channels: ["push", "email"],
    accent: "bg-emerald-500",
  },
  {
    id: "reward-ready",
    name: "Reward ready",
    description: "Notify members when a new reward or cardholder benefit becomes available.",
    audience: "Eligible members",
    status: "Draft",
    channels: ["push", "email", "sms"],
    accent: "bg-fuchsia-500",
  },
  {
    id: "milestone",
    name: "Cardholder milestone",
    description: "Celebrate loyalty after a spending or membership milestone is reached.",
    audience: "Milestone reached",
    status: "Draft",
    channels: ["push", "email"],
    accent: "bg-cyan-500",
  },
  {
    id: "expiring-card",
    name: "Card expiry reminder",
    description: "Help members replace an expiring card before recurring activity is interrupted.",
    audience: "Card expires in 30d",
    status: "Draft",
    channels: ["email", "push", "sms"],
    accent: "bg-orange-500",
  },
];

export function PromoteHub({
  distributorName,
  distributorSlug,
  cardholderCount,
  payingCardholderCount,
}: {
  distributorName: string;
  distributorSlug: string;
  cardholderCount: number;
  payingCardholderCount: number;
}) {
  const [activeJourney, setActiveJourney] = useState<Journey | null>(null);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({ welcome: true, activation: true });
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const contacts = Math.max(cardholderCount * 14, 2840);
  const invited = Math.max(cardholderCount * 9, 1916);
  const signedUp = Math.max(cardholderCount * 3, 628);
  const cardholders = Math.max(cardholderCount, 214);
  const paying = Math.min(cardholders, Math.max(payingCardholderCount, 126));

  const handleFile = (file?: File) => {
    if (!file) return;
    setUploadedFile(file.name);
    toast.success(`${file.name} is ready to import`);
  };

  return (
    <div className="space-y-7">
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(310px,.7fr)]">
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-zinc-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-zinc-950">Member conversion</h2>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Last 30 days</span>
              </div>
              <p className="mt-1 text-sm text-zinc-500">From known audience to active spenders</p>
            </div>
            <button className="flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900">View report <ArrowRight className="size-3.5" /></button>
          </div>
          <div className="grid gap-7 p-5 lg:grid-cols-[minmax(0,1fr)_170px] lg:items-center">
            <HorizontalFunnel contacts={contacts} invited={invited} signedUp={signedUp} cardholders={cardholders} paying={paying} />
            <div className="rounded-lg bg-zinc-50 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Overall conversion</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">{((paying / contacts) * 100).toFixed(1)}%</p>
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-700"><Sparkles className="size-3.5" /> +1.8% this month</p>
              <div className="mt-4 border-t border-zinc-200 pt-3 text-xs leading-5 text-zinc-500">Best opportunity: follow up with {invited - signedUp} invited members.</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-600"><UsersRound className="size-5" /></div><div><h2 className="text-lg font-semibold text-zinc-950">Grow your audience</h2><p className="mt-1 text-sm leading-5 text-zinc-500">Complete these steps to start turning members into active {distributorName} cardholders.</p></div></div>
          <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(event) => handleFile(event.target.files?.[0])} />
          <div className="mt-5 overflow-hidden rounded-lg border border-zinc-200">
            <TodoAction number="1" title={uploadedFile ?? "Upload contact list"} detail="CSV or Excel · up to 25 MB" icon={Upload} active={!uploadedFile} done={!!uploadedFile} onClick={() => inputRef.current?.click()} />
            <TodoAction number="2" title="Connect your audience source" detail="Keep contacts in sync automatically" icon={Zap} disabled={!uploadedFile} onClick={() => toast("List integrations are coming soon")} />
            <TodoAction number="3" title="Activate a welcome journey" detail="Start converting new contacts" icon={Play} disabled={!uploadedFile} onClick={() => setActiveJourney(journeys[0])} />
          </div>
          <p className="mt-3 text-xs text-zinc-400">{uploadedFile ? "1 of 3 steps complete" : "Start with your existing contact list"}</p>
        </div>
      </section>

      <section>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2"><h2 className="text-lg font-semibold text-zinc-950">Automated journeys</h2><span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">{journeys.length}</span></div>
            <p className="mt-1 text-sm text-zinc-500">Always-on campaigns that respond to member behavior.</p>
          </div>
          <Link href={`/networks/${distributorSlug}/admin/promote/journeys`} className="text-xs font-semibold text-zinc-600 hover:text-zinc-950">See all</Link>
        </div>
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
          {journeys.slice(0, 4).map((journey) => (
            <article key={journey.id} className="group grid gap-4 border-b border-zinc-100 p-4 last:border-b-0 hover:bg-zinc-50/70 md:grid-cols-[minmax(240px,1.3fr)_minmax(180px,1fr)_110px_150px] md:items-center">
              <button onClick={() => setActiveJourney(journey)} className="flex items-center gap-3 text-left">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white", journey.accent)}><Play className="ml-0.5 size-3.5 fill-current" /></span>
                <span><span className="block text-sm font-semibold text-zinc-950">{journey.name}</span><span className="mt-0.5 block text-xs text-zinc-500">Preview workflow</span></span>
              </button>
              <p className="text-sm leading-5 text-zinc-500">{journey.description}</p>
              <div className="flex items-center gap-1.5">{journey.channels.map((channel) => <ChannelIcon key={channel} channel={channel} />)}</div>
              <div className="flex items-center justify-between gap-3 md:justify-end">
                <span className="rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-600 md:hidden">{journey.audience}</span>
                <div className="flex items-center gap-2">
                  <span className={cn("text-xs font-medium", enabled[journey.id] ? "text-emerald-700" : "text-zinc-400")}>{enabled[journey.id] ? "On" : "Off"}</span>
                  <button
                    role="switch"
                    aria-checked={!!enabled[journey.id]}
                    onClick={() => setEnabled((current) => ({ ...current, [journey.id]: !current[journey.id] }))}
                    className={cn("relative h-5 w-9 rounded-full transition", enabled[journey.id] ? "bg-emerald-500" : "bg-zinc-200")}
                  ><span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition", enabled[journey.id] ? "left-[18px]" : "left-0.5")} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <OneTimeCampaigns compact seeAllHref={`/networks/${distributorSlug}/admin/promote/campaigns`} />

      {activeJourney ? <WorkflowPanel journey={activeJourney} onClose={() => setActiveJourney(null)} /> : null}
    </div>
  );
}

export function AutomatedJourneysLibrary() {
  const [activeJourney, setActiveJourney] = useState<Journey | null>(null);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({ welcome: true, activation: true });

  return (
    <>
      <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold">All automated journeys</h2><p className="mt-1 text-sm text-zinc-500">Premade lifecycle automations curated by mCards.</p></div><span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600">{journeys.length} journeys</span></div>
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
        {journeys.map((journey) => (
          <article key={journey.id} className="grid gap-4 border-b border-zinc-100 p-4 last:border-b-0 hover:bg-zinc-50/70 md:grid-cols-[minmax(240px,1.3fr)_minmax(180px,1fr)_120px_170px] md:items-center">
            <button onClick={() => setActiveJourney(journey)} className="flex items-center gap-3 text-left"><span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-white", journey.accent)}><Play className="ml-0.5 size-3.5 fill-current" /></span><span><span className="block text-sm font-semibold">{journey.name}</span><span className="mt-0.5 block text-xs text-zinc-500">Preview workflow</span></span></button>
            <p className="text-sm leading-5 text-zinc-500">{journey.description}</p>
            <div className="flex items-center gap-1.5">{journey.channels.map((channel) => <ChannelIcon key={channel} channel={channel} />)}</div>
            <div className="flex items-center justify-between gap-3"><span className="rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-600">{journey.audience}</span><button role="switch" aria-checked={!!enabled[journey.id]} onClick={() => setEnabled((current) => ({ ...current, [journey.id]: !current[journey.id] }))} className={cn("relative h-5 w-9 shrink-0 rounded-full transition", enabled[journey.id] ? "bg-emerald-500" : "bg-zinc-200")}><span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition", enabled[journey.id] ? "left-[18px]" : "left-0.5")} /></button></div>
          </article>
        ))}
      </div>
      {activeJourney ? <WorkflowPanel journey={activeJourney} onClose={() => setActiveJourney(null)} /> : null}
    </>
  );
}

function HorizontalFunnel({ contacts, invited, signedUp, cardholders, paying }: { contacts: number; invited: number; signedUp: number; cardholders: number; paying: number }) {
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const stages = [
    { label: "Contacts", value: contacts, height: "100%", conversion: "100%", color: "bg-zinc-800", hoverColor: "group-hover:bg-zinc-950" },
    { label: "Invited", value: invited, height: "78%", conversion: "67.5%", color: "bg-zinc-700", hoverColor: "group-hover:bg-indigo-600" },
    { label: "Signed up", value: signedUp, height: "52%", conversion: "32.8%", color: "bg-violet-600", hoverColor: "group-hover:bg-fuchsia-600" },
    { label: "Cardholders", value: cardholders, height: "38%", conversion: "34.1%", color: "bg-violet-500", hoverColor: "group-hover:bg-blue-500" },
    { label: "Paying", value: paying, height: "27%", conversion: "58.9%", color: "bg-emerald-500", hoverColor: "group-hover:bg-teal-500" },
  ];
  return <div className="min-w-0 overflow-x-auto px-1 pb-1 pt-10"><div className="grid min-w-[540px] grid-cols-5 gap-2"><div className="col-span-5 mb-1 flex items-center gap-2"><span className="size-2 rounded-full bg-violet-500" /><span className="text-[10px] font-medium text-zinc-500">Overall · {((paying / contacts) * 100).toFixed(1)}%</span></div>{stages.map((stage, index) => {
    const previousValue = index === 0 ? contacts : stages[index - 1].value;
    const dropOff = Math.max(0, previousValue - stage.value);
    const isHovered = hoveredStage === index;
    const isDimmed = hoveredStage !== null && !isHovered;
    return <button
      type="button"
      key={stage.label}
      onMouseEnter={() => setHoveredStage(index)}
      onMouseLeave={() => setHoveredStage(null)}
      onFocus={() => setHoveredStage(index)}
      onBlur={() => setHoveredStage(null)}
      className={cn("group relative min-w-0 text-left outline-none transition duration-300", isHovered && "-translate-y-1", isDimmed && "opacity-45")}
      aria-label={`${stage.label}: ${stage.value.toLocaleString()}, ${stage.conversion} conversion`}
    >
      <div className={cn("pointer-events-none absolute -top-10 left-1/2 z-10 w-max max-w-40 -translate-x-1/2 rounded-md bg-zinc-950 px-2.5 py-1.5 text-center text-[10px] leading-4 text-white shadow-lg transition duration-200", isHovered ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0")}>
        <span className="block font-semibold">{stage.value.toLocaleString()} {stage.label.toLowerCase()}</span>
        <span className="text-zinc-300">{index === 0 ? "Audience baseline" : `${dropOff.toLocaleString()} dropped off`}</span>
        <span className="absolute left-1/2 top-full -ml-1 border-4 border-transparent border-t-zinc-950" />
      </div>
      <div className={cn("flex h-36 items-end overflow-hidden rounded-t-md bg-zinc-50 transition duration-300", isHovered && "bg-violet-50 ring-2 ring-violet-200 ring-offset-2")}>
        <div className={cn("relative w-full rounded-t-md transition-all duration-300 ease-out group-hover:brightness-110", stage.color, stage.hoverColor, isHovered && "shadow-[0_-8px_24px_rgba(124,58,237,0.18)]")} style={{ height: stage.height }}>
          <span className={cn("absolute left-1/2 top-2 -translate-x-1/2 rounded bg-white/95 px-1.5 py-1 text-center text-[9px] font-semibold leading-none text-zinc-800 shadow-sm transition duration-200", isHovered && "scale-110")}><span className="block">{stage.conversion}</span><span className="mt-0.5 block font-normal text-zinc-500">{stage.value.toLocaleString()}</span></span>
        </div>
      </div>
      <div className={cn("border-t pt-2 transition-colors", isHovered ? "border-violet-500" : "border-zinc-200")}><p className={cn("truncate text-[11px] font-medium transition-colors", isHovered ? "text-violet-700" : "text-zinc-700")}>{index + 1} {stage.label}</p></div>
    </button>;
  })}</div></div>;
}

function TodoAction({ number, title, detail, icon: Icon, active, done, disabled, onClick }: { number: string; title: string; detail: string; icon: typeof Upload; active?: boolean; done?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button disabled={disabled} onClick={onClick} className={cn("flex w-full items-center gap-3 border-b border-zinc-100 p-3 text-left transition last:border-0", active && "bg-violet-50/60 hover:bg-violet-50", !active && !disabled && "hover:bg-zinc-50", disabled && "cursor-not-allowed opacity-45")}><span className={cn("grid size-8 shrink-0 place-items-center rounded-md text-xs font-semibold", done ? "bg-emerald-50 text-emerald-600" : active ? "bg-violet-600 text-white" : "bg-zinc-100 text-zinc-500")}>{done ? <CheckCircle2 className="size-4" /> : number}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-zinc-900">{title}</span><span className="block text-xs text-zinc-500">{detail}</span></span><span className="grid size-8 place-items-center rounded-md border border-zinc-200 bg-white text-zinc-500"><Icon className="size-3.5" /></span><ChevronRight className="size-3.5 text-zinc-400" /></button>;
}

function ChannelIcon({ channel }: { channel: Journey["channels"][number] }) {
  const Icon = channel === "email" ? Mail : channel === "sms" ? MessageSquareText : Bell;
  return <span title={channel} className="grid size-6 place-items-center rounded bg-zinc-100 text-zinc-500"><Icon className="size-3" /></span>;
}

function WorkflowPanel({ journey, onClose }: { journey: Journey; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/25 backdrop-blur-[1px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="flex h-full w-full max-w-2xl flex-col bg-zinc-50 shadow-2xl">
        <header className="flex items-center justify-between border-b border-zinc-200 bg-white px-5 py-4"><div><div className="flex items-center gap-2"><span className={cn("size-2 rounded-full", journey.accent)} /><h2 className="font-semibold">{journey.name}</h2><span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">{journey.status}</span></div><p className="mt-1 text-xs text-zinc-500">Workflow preview · {journey.audience}</p></div><button onClick={onClose} className="grid size-8 place-items-center rounded-md hover:bg-zinc-100"><X className="size-4" /></button></header>
        <div className="relative flex-1 overflow-auto p-8" style={{ backgroundImage: "radial-gradient(#d4d4d8 1px, transparent 1px)", backgroundSize: "20px 20px" }}>
          <div className="mx-auto flex max-w-sm flex-col items-center">
            <WorkflowNode icon={UsersRound} eyebrow="TRIGGER" title={journey.audience} detail="Member enters the audience" tone="violet" />
            <Connector label="Immediately" />
            <WorkflowNode icon={Mail} eyebrow="EMAIL" title={journey.id === "winback" ? "We miss you" : "Your card is waiting"} detail="Personalized welcome message" tone="blue" />
            <Connector label="Wait 2 days" />
            <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 text-center shadow-sm"><p className="text-[10px] font-semibold uppercase tracking-wider text-amber-700">Condition</p><p className="mt-1 text-sm font-medium">Has the member activated their card?</p></div>
            <div className="grid w-full grid-cols-2 gap-8"><Connector label="Yes" /><Connector label="No" /></div>
            <div className="grid w-[125%] grid-cols-2 gap-4">
              <div className="rounded-xl border border-emerald-200 bg-white p-3 text-center shadow-sm"><Check className="mx-auto size-4 text-emerald-600" /><p className="mt-1 text-xs font-medium">Exit journey</p></div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3 text-center shadow-sm"><MessageSquareText className="mx-auto size-4 text-violet-600" /><p className="mt-1 text-xs font-medium">Send SMS reminder</p></div>
            </div>
          </div>
        </div>
        <footer className="flex items-center justify-between border-t border-zinc-200 bg-white px-5 py-3"><p className="flex items-center gap-1.5 text-xs text-zinc-500"><Clock3 className="size-3.5" /> Last edited today</p><div className="flex gap-2"><Button variant="outline" size="sm">Edit workflow</Button><Button size="sm" onClick={() => toast.success("Journey launched") }><Play className="size-3.5" /> Launch</Button></div></footer>
      </aside>
    </div>
  );
}

function WorkflowNode({ icon: Icon, eyebrow, title, detail, tone }: { icon: typeof Mail; eyebrow: string; title: string; detail: string; tone: "violet" | "blue" }) {
  return <div className="flex w-full items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm"><span className={cn("grid size-10 place-items-center rounded-lg", tone === "violet" ? "bg-violet-50 text-violet-600" : "bg-blue-50 text-blue-600")}><Icon className="size-4" /></span><div><p className="text-[9px] font-semibold tracking-wider text-zinc-400">{eyebrow}</p><p className="text-sm font-semibold">{title}</p><p className="text-xs text-zinc-500">{detail}</p></div></div>;
}

function Connector({ label }: { label: string }) {
  return <div className="flex h-16 flex-col items-center justify-center"><span className="h-4 w-px bg-zinc-300" /><span className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[9px] text-zinc-500">{label}</span><span className="h-4 w-px bg-zinc-300" /><ArrowDown className="-mt-1 size-3 text-zinc-400" /></div>;
}
