"use client";

import { useEffect, useState } from "react";
import { Check, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type CurrencyTab = "setup" | "earning" | "offers";

type CurrencySettings = {
  name: string;
  unit: string;
  everydayRate: number;
  partnerRate: number;
  welcomeBonus: number;
  multiplier: number;
  offers: string[];
};

const offerCatalog = [
  { key: "dining", eyebrow: "Dining · This week", title: "Dining", detail: "Earn more at participating restaurants.", multiplier: 3 },
  { key: "groceries", eyebrow: "Groceries · Ongoing", title: "Groceries", detail: "Boosted earn at partner grocers.", multiplier: 2 },
  { key: "fuel", eyebrow: "Travel · This month", title: "Fuel", detail: "Extra currency at participating stations.", multiplier: 4 },
  { key: "local", eyebrow: "Local · Weekend", title: "Local favorites", detail: "Activate offers near you before paying.", multiplier: 5 },
];

export function CustomCurrencyManager({ distributorId, initialName }: { distributorId: string; initialName: string }) {
  const storageKey = `mcards-custom-currency:${distributorId}`;
  const [tab, setTab] = useState<CurrencyTab>("setup");
  const [saved, setSaved] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [settings, setSettings] = useState<CurrencySettings>({
    name: `${initialName} Points`,
    unit: "pts",
    everydayRate: 1,
    partnerRate: 3,
    welcomeBonus: 500,
    multiplier: 2,
    offers: ["dining", "groceries"],
  });

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return;
    try {
      const parsed = JSON.parse(stored) as Partial<CurrencySettings>;
      const frame = window.requestAnimationFrame(() => {
        setSettings((current) => ({ ...current, ...parsed }));
        setEnabled(true);
      });
      return () => window.cancelAnimationFrame(frame);
    } catch {
      window.localStorage.removeItem(storageKey);
    }
  }, [storageKey]);

  const update = <K extends keyof CurrencySettings>(key: K, value: CurrencySettings[K]) => {
    setSaved(false);
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const save = () => {
    window.localStorage.setItem(storageKey, JSON.stringify(settings));
    setSaved(true);
  };

  const disable = () => {
    window.localStorage.removeItem(storageKey);
    setEnabled(false);
    setSaved(false);
  };

  const toggleOffer = (key: string) => {
    update("offers", settings.offers.includes(key) ? settings.offers.filter((item) => item !== key) : [...settings.offers, key]);
  };

  if (!enabled) {
    return (
      <section className="flex flex-col items-start justify-between gap-4 rounded-md border border-dashed border-zinc-300 bg-zinc-50/60 p-4 sm:flex-row sm:items-center">
        <div className="flex gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white text-teal-700 shadow-sm"><Sparkles className="size-5" /></span>
          <div>
            <h3 className="font-semibold text-zinc-950">Create your custom currency</h3>
            <p className="mt-1 text-sm leading-6 text-zinc-500">Optionally add a branded points currency with your own earning rules and offers.</p>
          </div>
        </div>
        <Button onClick={() => setEnabled(true)}><Plus className="size-4" />Create currency</Button>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
      <div className="flex flex-col gap-4 border-b border-zinc-200 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-zinc-950 text-white"><Sparkles className="size-5" /></span>
          <div>
            <h2 className="font-semibold text-zinc-950">Your custom currency</h2>
            <p className="mt-1 text-sm leading-6 text-zinc-500">Create a branded reward currency, configure earning rules, and manage cardholder offers.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">Active</span>
          <Button onClick={disable} variant="outline">Disable</Button>
          <Button onClick={save}>{saved ? <Check className="size-4" /> : null}{saved ? "Saved" : "Save changes"}</Button>
        </div>
      </div>

      <div className="p-5">
        <div className="grid grid-cols-3 rounded-md border border-zinc-200 bg-zinc-50 p-1">
          {([[
            "setup", "Setup",
          ], ["earning", "Earning rules"], ["offers", `Offers (${settings.offers.length})`]] as [CurrencyTab, string][]).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setTab(value)} className={cn("h-9 rounded-md px-2 text-sm font-semibold transition-colors", tab === value ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-950")}>{label}</button>
          ))}
        </div>

        {tab === "setup" ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
            <Field label="Currency name"><Input value={settings.name} onChange={(event) => update("name", event.target.value)} /></Field>
            <Field label="Currency unit"><Input value={settings.unit} onChange={(event) => update("unit", event.target.value)} /></Field>
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Cardholder preview</p>
              <p className="mt-2 font-semibold text-zinc-950">{settings.name || "Your currency"}</p>
              <p className="mt-1 text-sm text-zinc-600">Balance: 2,480 {settings.unit || "units"}</p>
            </div>
          </div>
        ) : null}

        {tab === "earning" ? (
          <div className="mt-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField label={`Everyday earn / $1 (${settings.unit || "units"})`} value={settings.everydayRate} onChange={(value) => update("everydayRate", value)} />
              <NumberField label={`Partner earn / $1 (${settings.unit || "units"})`} value={settings.partnerRate} onChange={(value) => update("partnerRate", value)} />
              <NumberField label={`Welcome bonus (${settings.unit || "units"})`} value={settings.welcomeBonus} onChange={(value) => update("welcomeBonus", value)} />
            </div>
            <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-700">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Sample cardholder math</p>
              <div className="mt-2 grid gap-1 sm:grid-cols-3"><p>$25 everyday spend → <strong>+{25 * settings.everydayRate} {settings.unit}</strong></p><p>$80 partner spend → <strong>+{80 * settings.partnerRate} {settings.unit}</strong></p><p>Welcome → <strong>+{settings.welcomeBonus} {settings.unit}</strong></p></div>
            </div>
          </div>
        ) : null}

        {tab === "offers" ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {offerCatalog.map((offer) => {
              const selected = settings.offers.includes(offer.key);
              return <button key={offer.key} type="button" onClick={() => toggleOffer(offer.key)} className={cn("rounded-md border p-3 text-left transition-colors", selected ? "border-zinc-950 bg-zinc-50 shadow-sm" : "border-zinc-200 hover:border-zinc-400")}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-zinc-500">{offer.eyebrow}</p><p className="mt-1 font-semibold">{offer.title}</p></div><span className="rounded-full bg-zinc-950 px-2 py-1 text-xs font-semibold text-white">{offer.multiplier}x {settings.unit}</span></div><p className="mt-1 text-sm text-zinc-600">{offer.detail}</p><p className={cn("mt-3 text-xs font-semibold", selected ? "text-emerald-700" : "text-zinc-500")}>{selected ? "Included" : "Select offer"}</p></button>;
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium text-zinc-950"><span>{label}</span>{children}</label>;
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <Field label={label}><Input min={0} type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} /></Field>;
}
