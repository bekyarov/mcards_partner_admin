"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adminQueryKeys,
  fetchPrivateJson,
  privateQueryOptions,
} from "@/lib/client/admin-query";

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

export function OperationalCardholderControls({
  organizationId,
}: {
  organizationId: string;
}) {
  const queryClient = useQueryClient();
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
    const normalizedId = cardholderId.trim();
    try {
      const body = await queryClient.fetchQuery(
        privateQueryOptions<{ item?: Cardholder }>({
          queryKey: adminQueryKeys.distributorCardholder(
            organizationId,
            normalizedId
          ),
          url: `/api/v1/distributors/${organizationId}/operations/cardholders/${normalizedId}`,
          fallback: "Cardholder load failed",
        })
      );
      if (!body.item) throw new Error("cardholder_load_failed");
      setCardholder(body.item);
      setSelectedCardId(body.item.cards[0]?.id ?? "");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "cardholder_load_failed"
      );
    } finally {
      setBusy(false);
    }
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
    try {
      const result = await fetchPrivateJson<Record<string, unknown>>(
        url,
        {
          method,
          headers: {
            "content-type": "application/json",
            "idempotency-key": crypto.randomUUID(),
          },
          body: JSON.stringify(body),
        },
        "Provider command failed"
      );
      const status = String(result.status ?? "unknown");
      const reconciliation = String(
        result.reconciliationStatus ?? "unknown"
      );
      setMessage(`${success} Status: ${status}; read-back: ${reconciliation}.`);
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.distributor(organizationId),
      });
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "provider_command_failed"
      );
    } finally {
      setBusy(false);
    }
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
          <div className="grid gap-5">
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
