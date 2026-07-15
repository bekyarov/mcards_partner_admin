"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardPreview } from "@/components/shared/card-preview";
import { routes } from "@/lib/network-builder/routes";
import type { CardProduct, Distributor, Invitation } from "@/lib/network-builder/types";

export function InvitationClaimFlow({
  invitation,
  distributor,
  card,
}: {
  invitation: Invitation;
  distributor: Distributor;
  card: CardProduct;
}) {
  const [step, setStep] = useState<"credentials" | "review" | "active">("credentials");

  if (invitation.status === "expired" || invitation.status === "revoked") {
    return <StateMessage title={`Invitation ${invitation.status}`} body="Ask the Partner Admin to resend the owner invitation." />;
  }

  return (
    <main className="min-h-screen bg-[#f5f7f6]">
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="rounded-md border bg-white p-5">
          {step === "credentials" ? (
            <div className="grid gap-4">
              <KeyRound className="size-8 text-teal-700" />
              <h1 className="text-2xl font-semibold">Claim {distributor.name}</h1>
              <p className="text-sm leading-6 text-zinc-600">Set credentials for {invitation.email} and accept the distributor admin role.</p>
              <Input defaultValue={invitation.email} />
              <Input type="password" defaultValue="prototype-password" />
              <Button onClick={() => setStep("review")}>Continue to review</Button>
            </div>
          ) : null}
          {step === "review" ? (
            <div className="grid gap-4">
              <FileText className="size-8 text-teal-700" />
              <h1 className="text-2xl font-semibold">Review setup</h1>
              <p className="text-sm leading-6 text-zinc-600">The Partner Admin provisioned your card, terms, features, and public landing setup.</p>
              <div className="rounded-md border bg-zinc-50 p-3 text-sm">
                <p><span className="font-medium">Distributor:</span> {distributor.name}</p>
                <p><span className="font-medium">Owner:</span> {invitation.email}</p>
                <p><span className="font-medium">Card:</span> {card.name}</p>
              </div>
              <Button onClick={() => setStep("active")}>Confirm and activate</Button>
            </div>
          ) : null}
          {step === "active" ? (
            <div className="grid gap-4">
              <CheckCircle2 className="size-9 text-emerald-700" />
              <h1 className="text-2xl font-semibold">Distributor activated</h1>
              <p className="text-sm leading-6 text-zinc-600">You now land in the promote checklist to share the cardholder sign-up link.</p>
              <Button asChild><Link href={routes.distributorPromote(distributor.slug)}>Open promote page</Link></Button>
            </div>
          ) : null}
        </div>
        <aside className="rounded-md border bg-white p-5">
          <h2 className="font-semibold">Provisioned card</h2>
          <div className="mt-4"><CardPreview card={card} /></div>
        </aside>
      </section>
    </main>
  );
}

function StateMessage({ title, body }: { title: string; body: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7f6] p-4">
      <div className="max-w-md rounded-md border bg-white p-6 text-center">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600">{body}</p>
      </div>
    </main>
  );
}
