"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Coins,
  Plus,
  Save,
  Send,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { loadConfigurationWorkspace } from "@/modules/program-config";

type Workspace = Awaited<ReturnType<typeof loadConfigurationWorkspace>>;
type Configuration = Workspace["configurations"][number];
type CurrencyTab = "setup" | "earning" | "offers";
type OfferKey = "dining" | "groceries" | "fuel" | "local";

type CurrencyDocument = {
  code: string;
  singularName: string;
  pluralName: string;
  symbol: string;
  precision: number;
  symbolPosition: "prefix" | "suffix";
  iconAssetId?: string;
};

type BenefitDocument = {
  name: string;
  summary?: string;
  rewardModel: "none" | "cashback" | "points" | "custom_currency";
  eligibilitySummary?: string;
  termsUrl?: string;
  customCurrency?: {
    everydayRate: number;
    partnerRate: number;
    welcomeBonus: number;
    offers: OfferKey[];
  };
};

type CurrencySettings = CurrencyDocument & {
  everydayRate: number;
  partnerRate: number;
  welcomeBonus: number;
  offers: OfferKey[];
};

const offerCatalog: Array<{
  key: OfferKey;
  eyebrow: string;
  title: string;
  detail: string;
  multiplier: number;
}> = [
  {
    key: "dining",
    eyebrow: "Dining",
    title: "Dining boost",
    detail: "Promote higher earn at participating restaurants.",
    multiplier: 3,
  },
  {
    key: "groceries",
    eyebrow: "Everyday",
    title: "Groceries",
    detail: "Reward regular spend at mapped grocery partners.",
    multiplier: 2,
  },
  {
    key: "fuel",
    eyebrow: "Travel",
    title: "Fuel",
    detail: "Offer extra currency at participating stations.",
    multiplier: 4,
  },
  {
    key: "local",
    eyebrow: "Community",
    title: "Local favourites",
    detail: "Highlight earn opportunities at nearby merchants.",
    multiplier: 5,
  },
];

export function CustomCurrencyManager({
  benefitConfiguration,
  canPublish,
  canWrite,
  currencyConfiguration,
  defaultBenefitDocument,
  defaultCurrencyDocument,
  organizationId,
}: {
  benefitConfiguration: Configuration;
  canPublish: boolean;
  canWrite: boolean;
  currencyConfiguration: Configuration;
  defaultBenefitDocument: Record<string, unknown>;
  defaultCurrencyDocument: Record<string, unknown>;
  organizationId: string;
}) {
  const router = useRouter();
  const benefit = (
    benefitConfiguration.draft?.document ?? defaultBenefitDocument
  ) as BenefitDocument;
  const currency = (
    currencyConfiguration.draft?.document ?? defaultCurrencyDocument
  ) as CurrencyDocument;
  const initialSettings = useMemo(
    () => settingsFromDocuments(currency, benefit),
    [benefit, currency]
  );
  const [tab, setTab] = useState<CurrencyTab>("setup");
  const [enabled, setEnabled] = useState(
    benefit.rewardModel === "custom_currency"
  );
  const [settings, setSettings] = useState(initialSettings);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const approvedCurrency = publishable(currencyConfiguration);
  const approvedBenefit = publishable(benefitConfiguration);

  function update<K extends keyof CurrencySettings>(
    key: K,
    value: CurrencySettings[K]
  ) {
    setSettings((current) => ({ ...current, [key]: value }));
    setDirty(true);
  }

  function toggleOffer(key: OfferKey) {
    update(
      "offers",
      settings.offers.includes(key)
        ? settings.offers.filter((item) => item !== key)
        : [...settings.offers, key]
    );
  }

  async function save() {
    await run("save", async () => {
      await Promise.all([
        saveConfiguration(
          organizationId,
          currencyConfiguration,
          "currency_display",
          currencyDocument(settings)
        ),
        saveConfiguration(
          organizationId,
          benefitConfiguration,
          "benefit_program",
          benefitDocument(benefit, settings, "custom_currency")
        ),
      ]);
      setDirty(false);
      toast.success("Currency and earning configuration saved");
      router.refresh();
    });
  }

  async function disable() {
    await run("disable", async () => {
      await saveConfiguration(
        organizationId,
        benefitConfiguration,
        "benefit_program",
        benefitDocument(benefit, settings, "none")
      );
      setEnabled(false);
      setDirty(false);
      toast.success("Custom currency disabled");
      router.refresh();
    });
  }

  async function submit() {
    if (
      dirty ||
      !currencyConfiguration.draft ||
      !benefitConfiguration.draft
    ) return;
    await run("submit", async () => {
      await Promise.all([
        submitConfiguration(
          organizationId,
          "currency_display",
          currencyConfiguration.draft!.revision
        ),
        submitConfiguration(
          organizationId,
          "benefit_program",
          benefitConfiguration.draft!.revision
        ),
      ]);
      toast.success("Currency configuration submitted for approval");
      router.refresh();
    });
  }

  async function publish() {
    const targets = [
      approvedCurrency
        ? {
            kind: "currency_display",
            versionId: approvedCurrency.versionId,
          }
        : null,
      approvedBenefit
        ? {
            kind: "benefit_program",
            versionId: approvedBenefit.versionId,
          }
        : null,
    ].filter(
      (
        target
      ): target is { kind: string; versionId: string } => Boolean(target)
    );
    if (!targets.length) return;
    await run("publish", async () => {
      await Promise.all(
        targets.map(({ kind, versionId }) =>
          publishConfiguration(organizationId, kind, versionId)
        )
      );
      toast.success("Approved currency configuration published");
      router.refresh();
    });
  }

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(null);
    }
  }

  if (!enabled) {
    return (
      <section className="flex flex-col items-start justify-between gap-4 rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 p-5 sm:flex-row sm:items-center">
        <div className="flex gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-white text-teal-700 shadow-sm">
            <Sparkles className="size-5" />
          </span>
          <div>
            <h2 className="font-semibold text-zinc-950">
              Create a branded currency
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600">
              Define its display identity and earning model here. Provider
              balances remain read-only and restrictions are recorded as
              reviewed desired state.
            </p>
          </div>
        </div>
        {canWrite ? (
          <Button
            onClick={() => {
              setEnabled(true);
              setDirty(true);
            }}
            type="button"
          >
            <Plus className="size-4" />
            Create currency
          </Button>
        ) : null}
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-zinc-200 p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-zinc-950 text-white">
            <Coins className="size-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-zinc-950">
                Branded currency
              </h2>
              <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                Active
              </span>
              {dirty ? (
                <span className="text-xs font-medium text-amber-700">
                  Unsaved changes
                </span>
              ) : null}
            </div>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600">
              Manage the customer-facing currency definition and versioned
              earning configuration.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canWrite ? (
            <>
              <Button
                disabled={busy !== null}
                onClick={disable}
                type="button"
                variant="outline"
              >
                {busy === "disable" ? "Disabling…" : "Disable"}
              </Button>
              <Button
                disabled={busy !== null || !dirty}
                onClick={save}
                type="button"
                variant="outline"
              >
                <Save className="size-4" />
                {busy === "save" ? "Saving…" : "Save changes"}
              </Button>
              <Button
                disabled={
                  busy !== null ||
                  dirty ||
                  !currencyConfiguration.draft ||
                  !benefitConfiguration.draft
                }
                onClick={submit}
                type="button"
                variant="outline"
              >
                <Send className="size-4" />
                {busy === "submit" ? "Submitting…" : "Submit for review"}
              </Button>
            </>
          ) : null}
          {canPublish ? (
            <Button
              disabled={
                busy !== null || (!approvedCurrency && !approvedBenefit)
              }
              onClick={publish}
              type="button"
            >
              <CheckCircle2 className="size-4" />
              {busy === "publish" ? "Publishing…" : "Publish approved"}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="p-5">
        <div className="grid grid-cols-3 rounded-md border border-zinc-200 bg-zinc-50 p-1">
          {([
            ["setup", "Setup"],
            ["earning", "Earning rules"],
            ["offers", `Offers (${settings.offers.length})`],
          ] as Array<[CurrencyTab, string]>).map(([value, label]) => (
            <button
              className={cn(
                "h-9 rounded-md px-2 text-sm font-semibold transition-colors",
                tab === value
                  ? "bg-white text-zinc-950 shadow-sm"
                  : "text-zinc-500 hover:text-zinc-950"
              )}
              key={value}
              onClick={() => setTab(value)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "setup" ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Currency code">
              <Input
                disabled={!canWrite}
                maxLength={12}
                onChange={(event) =>
                  update("code", event.target.value.toUpperCase())
                }
                value={settings.code}
              />
            </Field>
            <Field label="Singular name">
              <Input
                disabled={!canWrite}
                onChange={(event) =>
                  update("singularName", event.target.value)
                }
                value={settings.singularName}
              />
            </Field>
            <Field label="Plural name">
              <Input
                disabled={!canWrite}
                onChange={(event) =>
                  update("pluralName", event.target.value)
                }
                value={settings.pluralName}
              />
            </Field>
            <Field label="Symbol">
              <Input
                disabled={!canWrite}
                maxLength={12}
                onChange={(event) => update("symbol", event.target.value)}
                value={settings.symbol}
              />
            </Field>
            <Field label="Precision">
              <Input
                disabled={!canWrite}
                max={4}
                min={0}
                onChange={(event) =>
                  update("precision", Number(event.target.value))
                }
                type="number"
                value={settings.precision}
              />
            </Field>
            <Field label="Symbol position">
              <select
                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
                disabled={!canWrite}
                onChange={(event) =>
                  update(
                    "symbolPosition",
                    event.target.value as "prefix" | "suffix"
                  )
                }
                value={settings.symbolPosition}
              >
                <option value="prefix">Before balance</option>
                <option value="suffix">After balance</option>
              </select>
            </Field>
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 md:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Cardholder preview
              </p>
              <p className="mt-2 font-semibold text-zinc-950">
                {settings.pluralName || "Currency"}
              </p>
              <p className="mt-1 text-sm text-zinc-600">
                Balance:{" "}
                {settings.symbolPosition === "prefix"
                  ? `${settings.symbol}2,480`
                  : `2,480 ${settings.symbol}`}
              </p>
            </div>
          </div>
        ) : null}

        {tab === "earning" ? (
          <div className="mt-5">
            <div className="grid gap-4 md:grid-cols-3">
              <NumberField
                disabled={!canWrite}
                label={`Everyday earn / 1 spend unit (${settings.symbol})`}
                onChange={(value) => update("everydayRate", value)}
                value={settings.everydayRate}
              />
              <NumberField
                disabled={!canWrite}
                label={`Partner earn / 1 spend unit (${settings.symbol})`}
                onChange={(value) => update("partnerRate", value)}
                value={settings.partnerRate}
              />
              <NumberField
                disabled={!canWrite}
                label={`Welcome bonus (${settings.symbol})`}
                onChange={(value) => update("welcomeBonus", value)}
                value={settings.welcomeBonus}
              />
            </div>
            <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Example
              </p>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                <p>
                  25 everyday spend →{" "}
                  <strong>
                    +{25 * settings.everydayRate} {settings.symbol}
                  </strong>
                </p>
                <p>
                  80 partner spend →{" "}
                  <strong>
                    +{80 * settings.partnerRate} {settings.symbol}
                  </strong>
                </p>
                <p>
                  Welcome →{" "}
                  <strong>
                    +{settings.welcomeBonus} {settings.symbol}
                  </strong>
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "offers" ? (
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {offerCatalog.map((offer) => {
              const selected = settings.offers.includes(offer.key);
              return (
                <button
                  className={cn(
                    "rounded-md border p-4 text-left transition-colors",
                    selected
                      ? "border-zinc-950 bg-zinc-50 shadow-sm"
                      : "border-zinc-200 hover:border-zinc-400"
                  )}
                  disabled={!canWrite}
                  key={offer.key}
                  onClick={() => toggleOffer(offer.key)}
                  type="button"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase text-zinc-500">
                        {offer.eyebrow}
                      </p>
                      <p className="mt-1 font-semibold">{offer.title}</p>
                    </div>
                    <span className="rounded-full bg-zinc-950 px-2 py-1 text-xs font-semibold text-white">
                      {offer.multiplier}x {settings.symbol}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-zinc-600">{offer.detail}</p>
                  <p
                    className={cn(
                      "mt-3 text-xs font-semibold",
                      selected ? "text-emerald-700" : "text-zinc-500"
                    )}
                  >
                    {selected ? "Included" : "Select offer"}
                  </p>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function settingsFromDocuments(
  currency: CurrencyDocument,
  benefit: BenefitDocument
): CurrencySettings {
  return {
    code: currency.code,
    singularName: currency.singularName,
    pluralName: currency.pluralName,
    symbol: currency.symbol,
    precision: currency.precision,
    symbolPosition: currency.symbolPosition,
    ...(currency.iconAssetId ? { iconAssetId: currency.iconAssetId } : {}),
    everydayRate: benefit.customCurrency?.everydayRate ?? 1,
    partnerRate: benefit.customCurrency?.partnerRate ?? 3,
    welcomeBonus: benefit.customCurrency?.welcomeBonus ?? 500,
    offers: benefit.customCurrency?.offers ?? ["dining", "groceries"],
  };
}

function currencyDocument(settings: CurrencySettings): CurrencyDocument {
  return {
    code: settings.code,
    singularName: settings.singularName,
    pluralName: settings.pluralName,
    symbol: settings.symbol,
    precision: settings.precision,
    symbolPosition: settings.symbolPosition,
    ...(settings.iconAssetId ? { iconAssetId: settings.iconAssetId } : {}),
  };
}

function benefitDocument(
  source: BenefitDocument,
  settings: CurrencySettings,
  rewardModel: "none" | "custom_currency"
): BenefitDocument {
  return {
    name: source.name,
    summary: source.summary ?? "",
    rewardModel,
    eligibilitySummary: source.eligibilitySummary ?? "",
    ...(source.termsUrl ? { termsUrl: source.termsUrl } : {}),
    customCurrency: {
      everydayRate: settings.everydayRate,
      partnerRate: settings.partnerRate,
      welcomeBonus: settings.welcomeBonus,
      offers: settings.offers,
    },
  };
}

function publishable(configuration: Configuration) {
  return configuration.submissions.find(
    ({ status, versionId }) =>
      status === "approved" &&
      versionId !== configuration.publication?.versionId
  );
}

async function saveConfiguration(
  organizationId: string,
  configuration: Configuration,
  kind: string,
  document: unknown
) {
  return request(
    `/api/v1/distributors/${organizationId}/configuration/${kind}`,
    {
      method: "PUT",
      body: JSON.stringify({
        schemaVersion: configuration.schemaVersion,
        expectedRevision: configuration.draft?.revision ?? 0,
        document,
      }),
    },
    "Configuration could not be saved."
  );
}

async function submitConfiguration(
  organizationId: string,
  kind: string,
  expectedRevision: number
) {
  return request(
    `/api/v1/distributors/${organizationId}/configuration/${kind}/submit`,
    {
      method: "POST",
      body: JSON.stringify({ expectedRevision }),
    },
    "Configuration could not be submitted."
  );
}

async function publishConfiguration(
  organizationId: string,
  kind: string,
  versionId: string
) {
  return request(
    `/api/v1/distributors/${organizationId}/configuration/${kind}/publish`,
    {
      method: "POST",
      body: JSON.stringify({
        versionId,
        reason: "Publish the approved Benefits currency configuration.",
      }),
    },
    "Configuration could not be published."
  );
}

async function request(
  url: string,
  init: RequestInit,
  fallback: string
) {
  const response = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Request-ID": crypto.randomUUID(),
      ...init.headers,
    },
  });
  const body = await response.json().catch(() => null) as {
    error?: {
      code?: string;
      message?: string;
      details?: { fields?: Array<{ message?: string }> };
    };
  } | null;
  if (response.ok) return body;
  throw new Error(
    body?.error?.details?.fields?.[0]?.message ??
    body?.error?.message ??
    body?.error?.code ??
    fallback
  );
}

function Field({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium text-zinc-950">
      <span>{label}</span>
      {children}
    </label>
  );
}

function NumberField({
  disabled,
  label,
  onChange,
  value,
}: {
  disabled: boolean;
  label: string;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <Field label={label}>
      <Input
        disabled={disabled}
        min={0}
        onChange={(event) => onChange(Number(event.target.value))}
        type="number"
        value={value}
      />
    </Field>
  );
}
