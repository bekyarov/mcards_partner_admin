"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Cardholder = {
  id: string;
  displayName: string;
  email: string | null;
  cards: {
    id: string;
    programTitle: string;
    lastFour: string | null;
    status: string;
  }[];
};

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function OperationalCardholderControls({
  organizationId,
}: {
  organizationId: string;
}) {
  const [cardholderId, setCardholderId] = useState("");
  const [cardholder, setCardholder] = useState<Cardholder | null>(null);
  const [selectedCardId, setSelectedCardId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const response = await fetch(
      `/api/v1/distributors/${organizationId}/operations/cardholders/${cardholderId}`,
      { cache: "no-store" }
    );
    const body = await response.json().catch(() => null);
    setBusy(false);
    if (!response.ok) {
      setError(String(object(object(body)?.error)?.code ?? "cardholder_load_failed"));
      return;
    }
    const item = object(body)?.item as Cardholder | undefined;
    if (!item) {
      setError("cardholder_load_failed");
      return;
    }
    setCardholder(item);
    setSelectedCardId(item.cards[0]?.id ?? "");
  }

  async function updateProfile() {
    const patch = Object.fromEntries(
      Object.entries({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
      }).filter(([, value]) => value)
    );
    if (!cardholder || !Object.keys(patch).length) return;
    await mutate(
      `/api/v1/distributors/${organizationId}/operations/cardholders/${cardholder.id}`,
      "PATCH",
      { cardholder: patch },
      "Profile command recorded and reconciled."
    );
  }

  async function updateCard(action: "enable" | "disable") {
    if (!cardholder || !selectedCardId) return;
    await mutate(
      `/api/v1/distributors/${organizationId}/operations/cardholders/${cardholder.id}/cards/${selectedCardId}/status`,
      "POST",
      { action, confirmed: true, reason },
      `Card ${action} command recorded and reconciled.`
    );
  }

  async function mutate(
    url: string,
    method: string,
    body: unknown,
    success: string
  ) {
    setBusy(true);
    setError(null);
    setMessage(null);
    const response = await fetch(url, {
      method,
      headers: {
        "content-type": "application/json",
        "idempotency-key": crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    setBusy(false);
    if (!response.ok) {
      setError(String(object(object(result)?.error)?.code ?? "provider_command_failed"));
      return;
    }
    const status = String(object(result)?.status ?? "unknown");
    const reconciliation = String(
      object(result)?.reconciliationStatus ?? "unknown"
    );
    setMessage(`${success} Status: ${status}; read-back: ${reconciliation}.`);
    await load();
  }

  return (
    <section className="rounded-lg border bg-white shadow-sm">
      <div className="border-b p-5">
        <h2 className="font-semibold">Guarded cardholder controls</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Platform/support only. Commands use one provider attempt, authoritative
          read-back, immutable idempotency, and PII-safe audit fingerprints.
          Cardholder self-service is disabled under D12.
        </p>
      </div>
      <div className="space-y-5 p-5">
        <div className="flex gap-2">
          <Input
            aria-label="Provider cardholder UUID"
            onChange={(event) => setCardholderId(event.target.value)}
            placeholder="Provider cardholder UUID"
            value={cardholderId}
          />
          <Button disabled={busy || !cardholderId} onClick={load}>
            Load mapped cardholder
          </Button>
        </div>
        {error ? (
          <p className="flex items-center gap-2 rounded-md bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="size-4" /> {error}
          </p>
        ) : null}
        {message ? (
          <p className="flex items-center gap-2 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="size-4" /> {message}
          </p>
        ) : null}
        {cardholder ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <form
              className="space-y-3 rounded-md border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void updateProfile();
              }}
            >
              <h3 className="font-medium">Profile patch</h3>
              <p className="text-xs text-zinc-500">
                Current: {cardholder.displayName} · {cardholder.email ?? "no email"}
              </p>
              <Input placeholder="First name (leave blank to retain)" value={firstName} onChange={(event) => setFirstName(event.target.value)} />
              <Input placeholder="Last name (leave blank to retain)" value={lastName} onChange={(event) => setLastName(event.target.value)} />
              <Input placeholder="Email (leave blank to retain)" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              <Button disabled={busy || !(firstName || lastName || email)} type="submit">
                Confirm profile update
              </Button>
            </form>
            <div className="space-y-3 rounded-md border p-4">
              <h3 className="font-medium">Card status</h3>
              <select
                className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                onChange={(event) => setSelectedCardId(event.target.value)}
                value={selectedCardId}
              >
                {cardholder.cards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.programTitle} · •••• {card.lastFour ?? "—"} · {card.status}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Required operational reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <div className="flex gap-2">
                <Button disabled={busy || reason.trim().length < 8} onClick={() => void updateCard("enable")}>
                  Confirm enable
                </Button>
                <Button disabled={busy || reason.trim().length < 8} onClick={() => void updateCard("disable")} variant="destructive">
                  Confirm disable
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
