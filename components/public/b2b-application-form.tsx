"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocalList } from "@/components/prototype/use-local-list";
import { routes } from "@/lib/network-builder/routes";
import type { Application, Distributor } from "@/lib/network-builder/types";

export function B2BApplicationForm({ initialApplications }: { initialApplications: Application[] }) {
  const [company, setCompany] = useState("River North Retail");
  const [contact, setContact] = useState("Sofia Marin");
  const [desiredType, setDesiredType] = useState<Distributor["type"]>("retail");
  const [submitted, setSubmitted] = useState(false);
  const { items, setItems } = useLocalList<Application>("mcards-applications", initialApplications);

  const submit = () => {
    setItems([
      ...items,
      {
        id: `app-${Date.now()}`,
        company,
        contact,
        desiredType,
        status: "new",
        submittedAt: new Date().toISOString().slice(0, 10),
      },
    ]);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="rounded-md border bg-white p-5">
        <CheckCircle2 className="size-8 text-emerald-700" />
        <h2 className="mt-3 text-xl font-semibold">Application submitted</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">It is now visible in the Partner Admin distributor pipeline.</p>
        <Button asChild className="mt-4" variant="outline"><Link href={routes.distributors}>Open distributor pipeline</Link></Button>
      </div>
    );
  }

  return (
    <div className="rounded-md border bg-white p-5">
      <h2 className="text-xl font-semibold">Apply / Talk to us</h2>
      <div className="mt-4 grid gap-3">
        <label className="grid gap-2 text-sm font-medium">Company<Input value={company} onChange={(event) => setCompany(event.target.value)} /></label>
        <label className="grid gap-2 text-sm font-medium">Contact<Input value={contact} onChange={(event) => setContact(event.target.value)} /></label>
        <label className="grid gap-2 text-sm font-medium">
          Desired type
          <select className="h-9 rounded-md border bg-white px-3 text-sm" value={desiredType} onChange={(event) => setDesiredType(event.target.value as Distributor["type"])}>
            <option value="retail">Retail</option>
            <option value="hospitality">Hospitality</option>
            <option value="membership">Membership</option>
            <option value="nonprofit">Nonprofit</option>
            <option value="church">Church</option>
            <option value="school">School</option>
            <option value="sports_team">Sports team</option>
          </select>
        </label>
        <Button onClick={submit}><Send className="size-4" />Submit application</Button>
      </div>
    </div>
  );
}
