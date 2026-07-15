"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, MailCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardPreview } from "@/components/shared/card-preview";
import { useLocalList } from "@/components/prototype/use-local-list";
import { routes } from "@/lib/network-builder/routes";
import type { CardProduct, Cardholder, Distributor } from "@/lib/network-builder/types";

export function CardholderSignupFlow({
  distributor,
  card,
  initialCardholders,
}: {
  distributor: Distributor;
  card: CardProduct;
  initialCardholders: Cardholder[];
}) {
  const [step, setStep] = useState<"form" | "verify" | "welcome">("form");
  const [name, setName] = useState("Mira Popescu");
  const [email, setEmail] = useState("mira@example.com");
  const [phone, setPhone] = useState("+40 723 555 019");
  const { items, setItems } = useLocalList<Cardholder>(`mcards-cardholders:${distributor.id}`, initialCardholders);

  const submit = () => setStep("verify");
  const verify = () => {
    const exists = items.some((item) => item.email === email);
    if (!exists) {
      setItems([
        ...items,
        {
          id: `ch-${Date.now()}`,
          distributorId: distributor.id,
          name,
          email,
          phone,
          status: "active",
          cardIssuedAt: new Date().toISOString().slice(0, 10),
        },
      ]);
    }
    setStep("welcome");
  };

  return (
    <main className="min-h-screen bg-[#f5f7f6]">
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">{distributor.name}</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-normal md:text-6xl">Join the card program</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-zinc-600">
            Sign up, verify your contact details, and receive a digital card ready for the app preview.
          </p>
          <div className="mt-8 rounded-md border bg-white p-5">
            {step === "form" ? (
              <div className="grid gap-4">
                <h2 className="text-xl font-semibold">Your details</h2>
                <label className="grid gap-2 text-sm font-medium">Name<Input value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label className="grid gap-2 text-sm font-medium">Email<Input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <label className="grid gap-2 text-sm font-medium">Phone<Input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                <Button onClick={submit}>Continue</Button>
              </div>
            ) : null}
            {step === "verify" ? (
              <div className="grid gap-4">
                <MailCheck className="size-8 text-teal-700" />
                <h2 className="text-xl font-semibold">Verify your email</h2>
                <p className="text-sm leading-6 text-zinc-600">Prototype OTP sent to {email}. Use any six digits to continue.</p>
                <Input defaultValue="123456" />
                <Button onClick={verify}>Verify and issue card</Button>
              </div>
            ) : null}
            {step === "welcome" ? (
              <div className="grid gap-4">
                <CheckCircle2 className="size-9 text-emerald-700" />
                <h2 className="text-xl font-semibold">Your card is ready</h2>
                <p className="text-sm leading-6 text-zinc-600">The new cardholder now appears in Distributor Admin → Cardholders.</p>
                <div className="flex flex-wrap gap-3">
                  <Button asChild>
                    <Link href={routes.distributorApp(distributor.slug)}>
                      <Smartphone className="size-4" />
                      Open app preview
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href={routes.distributorCardholders(distributor.slug)}>View admin cardholders</Link>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        <aside className="rounded-md border bg-white p-5">
          <h2 className="font-semibold">Issued card</h2>
          <div className="mt-4"><CardPreview card={card} /></div>
          <div className="mt-5 rounded-md bg-zinc-50 p-3 text-sm text-zinc-600">
            {items.length} cardholders currently visible in this prototype browser.
          </div>
        </aside>
      </section>
    </main>
  );
}
