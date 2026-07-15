"use client";

import Link from "next/link";
import { Copy, ExternalLink, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { B2BApplicationForm } from "@/components/public/b2b-application-form";
import { useLocalList } from "@/components/prototype/use-local-list";
import { routes } from "@/lib/network-builder/routes";
import type { Application, LandingContent, Network } from "@/lib/network-builder/types";

type NetworkLandingDraft = LandingContent & {
  primaryCta: string;
  secondaryCta: string;
};

const storageKey = "mcards-network-landing";

export function NetworkLandingBuilder({
  network,
  initialApplications,
}: {
  network: Network;
  initialApplications: Application[];
}) {
  const initialDraft: NetworkLandingDraft = {
    ...network.landing,
    primaryCta: "Create your card network",
    secondaryCta: "Apply / Talk to us",
  };
  const { items, setItems, reset } = useLocalList<NetworkLandingDraft>(storageKey, [initialDraft]);
  const draft = items[0] ?? initialDraft;
  const setDraft = (nextDraft: NetworkLandingDraft) => setItems([nextDraft]);
  const updateDraft = (patch: Partial<NetworkLandingDraft>) => setDraft({ ...draft, ...patch });
  const updateSection = (index: number, patch: Partial<LandingContent["sections"][number]>) => {
    updateDraft({
      sections: draft.sections.map((section, currentIndex) =>
        currentIndex === index ? { ...section, ...patch } : section,
      ),
    });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[480px_minmax(0,1fr)]">
      <section className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 bg-zinc-50/80 px-4 py-3">
          <div>
            <h2 className="font-semibold">B2B sales page builder</h2>
            <p className="mt-1 text-sm text-zinc-500">Edit the public page distributors use to start or apply.</p>
          </div>
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw className="size-4" />
            Reset
          </Button>
        </div>
        <div className="grid gap-4 p-4">
          <Field label="Eyebrow"><Input value={draft.eyebrow} onChange={(event) => updateDraft({ eyebrow: event.target.value })} /></Field>
          <Field label="Title"><Input value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} /></Field>
          <Field label="Description"><Input value={draft.description} onChange={(event) => updateDraft({ description: event.target.value })} /></Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Primary CTA"><Input value={draft.primaryCta} onChange={(event) => updateDraft({ primaryCta: event.target.value })} /></Field>
            <Field label="Secondary CTA"><Input value={draft.secondaryCta} onChange={(event) => updateDraft({ secondaryCta: event.target.value })} /></Field>
          </div>
          {draft.sections.map((section, index) => (
            <div key={index} className="rounded-md border border-zinc-200 bg-zinc-50/50 p-3">
              <p className="mb-3 text-sm font-semibold">Section {index + 1}</p>
              <div className="grid gap-3">
                <Field label="Title"><Input value={section.title} onChange={(event) => updateSection(index, { title: event.target.value })} /></Field>
                <Field label="Body"><Input value={section.body} onChange={(event) => updateSection(index, { body: event.target.value })} /></Field>
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="space-y-4">
        <div className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
          <div className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/80 px-4 py-3">
            <div>
              <h2 className="font-semibold">Preview & share</h2>
              <p className="mt-1 text-sm text-zinc-500">Public URL: {routes.b2bSignup}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm">
                <Copy className="size-4" />
                Copy
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={routes.b2bSignup}>
                  Open
                  <ExternalLink className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
          <div className="max-h-[760px] overflow-auto bg-[#eef2f1] p-3">
            <div className="origin-top-left scale-[0.72] overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm [width:138.888%]">
              <B2BSalesPreview network={network} draft={draft} initialApplications={initialApplications} />
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function B2BSalesPreview({
  network,
  draft,
  initialApplications,
}: {
  network: Network;
  draft?: NetworkLandingDraft;
  initialApplications: Application[];
}) {
  const content: NetworkLandingDraft = draft ?? {
    ...network.landing,
    primaryCta: "Create your card network",
    secondaryCta: "Apply / Talk to us",
  };

  return (
    <main className="bg-white">
      <section className="mx-auto grid min-h-[640px] max-w-7xl items-center gap-10 px-4 py-14 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">{content.eyebrow}</p>
          <h1 className="mt-5 max-w-3xl text-5xl font-semibold leading-[1.03] tracking-normal md:text-7xl">
            {content.title}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-600">{content.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={routes.b2bOnboarding}>{content.primaryCta}</Link>
            </Button>
            <Button variant="outline" size="lg">{content.secondaryCta}</Button>
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-md border bg-[#f5f7f6] p-5">
            <h2 className="font-semibold">{network.name}</h2>
            <div className="mt-5 grid gap-3">
              {content.sections.map((section) => (
                <div key={section.title} className="rounded-md border bg-white p-4">
                  <p className="font-medium">{section.title}</p>
                  <p className="mt-1 text-sm text-zinc-600">{section.body}</p>
                </div>
              ))}
            </div>
          </div>
          <B2BApplicationForm initialApplications={initialApplications} />
        </div>
      </section>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium">{label}{children}</label>;
}
