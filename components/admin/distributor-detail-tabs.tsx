"use client";

import { useState, type ReactNode } from "react";
import { Activity, CreditCard, Settings2, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { key: "transactions", label: "Transactions", icon: Activity },
  { key: "cardholders", label: "Cardholders", icon: UsersRound },
  { key: "benefits", label: "Card benefits", icon: CreditCard },
  { key: "configuration", label: "Configuration", icon: Settings2 },
] as const;

type TabKey = (typeof tabs)[number]["key"];

export function DistributorDetailTabs({ panels }: { panels: Record<TabKey, ReactNode> }) {
  const [active, setActive] = useState<TabKey>("transactions");
  return <div>
    <div className="mb-6 overflow-x-auto border-b border-zinc-200">
      <div aria-label="Distributor detail sections" className="flex min-w-max gap-1" role="tablist">
        {tabs.map(({ key, label, icon: Icon }) => <button aria-controls={`distributor-panel-${key}`} aria-selected={active === key} className={cn("relative inline-flex h-12 items-center gap-2 px-3 text-sm font-medium transition-colors", active === key ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-800")} id={`distributor-tab-${key}`} key={key} onClick={() => setActive(key)} role="tab" type="button"><Icon className="size-4" />{label}{active === key ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-zinc-950" /> : null}</button>)}
      </div>
    </div>
    {tabs.map(({ key }) => <div aria-labelledby={`distributor-tab-${key}`} hidden={active !== key} id={`distributor-panel-${key}`} key={key} role="tabpanel">{panels[key]}</div>)}
  </div>;
}
