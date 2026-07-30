"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export type LyraReadSurface =
  | "cardholders"
  | "cards"
  | "transactions"
  | "merchants"
  | "campaigns"
  | "currency"
  | "round-ups";

const labels: Record<LyraReadSurface, string> = {
  cardholders: "Cardholders",
  cards: "Cards & accounts",
  transactions: "Transactions",
  merchants: "Locations & terminals",
  campaigns: "Provider campaigns",
  currency: "Currency & balances",
  "round-ups": "Round-ups",
};

function endpoint(organizationId: string, surface: LyraReadSurface) {
  const root = `/api/v1/distributors/${organizationId}/operations`;
  const paths: Record<LyraReadSurface, string> = {
    cardholders: "/cardholders?perPage=40",
    cards: "/cards?perPage=20",
    transactions: "/activity/transactions?perPage=40",
    merchants: "/activity/merchant-references?perPage=40",
    campaigns: "/activity/campaigns?perPage=40",
    currency: "/activity/currency?perPage=40",
    "round-ups": "/activity/round-ups",
  };
  return `${root}${paths[surface]}`;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function label(value: unknown, index: number) {
  const item = record(value);
  return (
    ["displayName", "name", "title", "merchantName", "id"]
      .map((key) => item?.[key])
      .find((candidate) => typeof candidate === "string") ?? `Item ${index + 1}`
  );
}

function collections(model: Record<string, unknown>) {
  const result: { key: string; items: unknown[] }[] = [];
  for (const [key, value] of Object.entries(model)) {
    if (Array.isArray(value)) result.push({ key, items: value });
    const nested = record(value);
    if (!nested) continue;
    for (const [nestedKey, nestedValue] of Object.entries(nested)) {
      if (Array.isArray(nestedValue)) {
        result.push({ key: `${key} ${nestedKey}`, items: nestedValue });
      }
    }
  }
  return result.slice(0, 8);
}

export function LyraReadConsole({
  organizationId,
  surfaces,
  labelOverrides,
}: {
  organizationId: string;
  surfaces: readonly LyraReadSurface[];
  labelOverrides?: Partial<Record<LyraReadSurface, string>>;
}) {
  const [surface, setSurface] = useState(surfaces[0]);
  const [model, setModel] = useState<Record<string, unknown> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void fetch(endpoint(organizationId, surface), {
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => ({
        ok: response.ok,
        body: await response.json().catch(() => null),
      }))
      .then(({ ok, body }) => {
        if (!active) return;
        if (!ok) {
          setErrorCode(
            String(record(record(body)?.error)?.code ?? "provider_unavailable")
          );
          setModel(null);
          setState("error");
          return;
        }
        setModel(record(body));
        setState("ready");
      })
      .catch(() => {
        if (!active) return;
        setErrorCode("network_unavailable");
        setModel(null);
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [organizationId, revision, surface]);

  const groups = model ? collections(model) : [];
  const coverage = record(model?.coverage);
  const freshness = record(model?.freshness);
  return (
    <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Operational data">
          {surfaces.map((item) => (
            <Button
              aria-selected={surface === item}
              key={item}
              onClick={() => {
                setState("loading");
                setSurface(item);
              }}
              role="tab"
              size="sm"
              variant={surface === item ? "default" : "outline"}
            >
              {labelOverrides?.[item] ?? labels[item]}
            </Button>
          ))}
        </div>
        <Button
          disabled={state === "loading"}
          onClick={() => {
            setState("loading");
            setRevision((value) => value + 1);
          }}
          size="sm"
          variant="ghost"
        >
          <RefreshCw className="mr-2 size-4" /> Refresh
        </Button>
      </div>
      {state === "loading" ? (
        <p aria-live="polite" className="p-6 text-sm text-zinc-600">
          Loading mapped provider data…
        </p>
      ) : null}
      {state === "error" ? (
        <div className="m-4 flex gap-3 rounded-md border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="size-5 shrink-0 text-amber-700" />
          <p className="text-sm text-amber-950">
            This is not an empty result. The provider read is degraded (
            <code>{errorCode}</code>). Check connection, mapping, and sync health.
          </p>
        </div>
      ) : null}
      {state === "ready" ? (
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap gap-5 text-xs text-zinc-600">
            <span>Source: {String(model?.source ?? "mCards")}</span>
            <span>Scope: {String(model?.scope ?? "mapped resources")}</span>
            {freshness?.lastSuccessAt ? (
              <span>Last success: {String(freshness.lastSuccessAt)}</span>
            ) : null}
          </div>
          {coverage?.explanation ? (
            <p className="rounded-md bg-zinc-50 p-3 text-sm text-zinc-700">
              {String(coverage.explanation)}
            </p>
          ) : null}
          {!groups.length || groups.every(({ items }) => !items.length) ? (
            <p className="rounded-md border border-dashed p-5 text-sm text-zinc-600">
              The mapped read succeeded and returned no records in this bounded scope.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {groups.map(({ key, items }) => (
                <article className="rounded-md border p-4" key={key}>
                  <h2 className="font-medium capitalize">
                    {key.replaceAll("_", " ")} ({items.length})
                  </h2>
                  <ul className="mt-3 divide-y">
                    {items.slice(0, 10).map((item, index) => (
                      <li className="py-2 text-sm" key={`${key}-${index}`}>
                        {String(label(item, index))}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
