"use client";

import { type KeyboardEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Activity, CreditCard, LayoutGrid, Settings2, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { key: "transactions", label: "Transactions", icon: Activity },
  { key: "cardholders", label: "Cardholders", icon: UsersRound },
  { key: "benefits", label: "Card benefits", icon: CreditCard },
  { key: "features", label: "Features", icon: LayoutGrid },
  { key: "configuration", label: "Configuration", icon: Settings2 },
] as const;

type TabKey = (typeof tabs)[number]["key"];

export function DistributorDetailTabs({
  initialTab = "transactions",
  panels,
}: {
  initialTab?: TabKey;
  panels: Record<TabKey, ReactNode>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const active = tabs.some(({ key }) => key === requestedTab)
    ? requestedTab as TabKey
    : initialTab;

  function select(key: TabKey) {
    const next = new URLSearchParams(searchParams.toString());
    if (key === "transactions") next.delete("tab");
    else next.set("tab", key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let target = index;
    if (event.key === "ArrowRight") target = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") target = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = tabs.length - 1;
    else return;
    event.preventDefault();
    const key = tabs[target]!.key;
    select(key);
    document.getElementById(`distributor-tab-${key}`)?.focus();
  }
  return <div>
    <div className="mb-6 overflow-x-auto border-b border-zinc-200">
      <div aria-label="Distributor detail sections" className="flex min-w-max gap-1" role="tablist">
        {tabs.map(({ key, label, icon: Icon }, index) => <button aria-controls={`distributor-panel-${key}`} aria-selected={active === key} className={cn("relative inline-flex h-12 items-center gap-2 px-3 text-sm font-medium transition-colors", active === key ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-800")} id={`distributor-tab-${key}`} key={key} onClick={() => select(key)} onKeyDown={(event) => moveFocus(event, index)} role="tab" tabIndex={active === key ? 0 : -1} type="button"><Icon className="size-4" />{label}{active === key ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-zinc-950" /> : null}</button>)}
      </div>
    </div>
    {tabs.map(({ key }) => <div aria-labelledby={`distributor-tab-${key}`} hidden={active !== key} id={`distributor-panel-${key}`} key={key} role="tabpanel">{panels[key]}</div>)}
  </div>;
}
