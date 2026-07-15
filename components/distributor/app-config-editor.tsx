"use client";

import Link from "next/link";
import { ExternalLink, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DistributorLanding } from "@/components/public/distributor-landing";
import { routes } from "@/lib/network-builder/routes";
import { can } from "@/lib/network-builder/permissions";
import { usePrototypeRole } from "@/components/prototype/use-prototype-role";
import type { Distributor } from "@/lib/network-builder/types";
import type { PrototypeDistributorState } from "./use-prototype-distributor-state";
import { usePrototypeDistributorState } from "./use-prototype-distributor-state";

export function AppConfigEditor({
  slug,
  distributor,
  initialState,
}: {
  slug: string;
  distributor: Distributor;
  initialState: PrototypeDistributorState;
}) {
  const { state, actions } = usePrototypeDistributorState(slug, initialState);
  const role = usePrototypeRole("network_admin");
  const canEdit = can(role, "app_config:update");
  const { appConfig, card } = state;

  const updateAppConfig = (patch: Partial<typeof appConfig>) => actions.setAppConfig({ ...appConfig, ...patch });
  const updateTheme = (patch: Partial<typeof appConfig.theme>) => updateAppConfig({ theme: { ...appConfig.theme, ...patch } });
  const updateLanding = (patch: Partial<typeof appConfig.landing>) => updateAppConfig({ landing: { ...appConfig.landing, ...patch } });
  const updateSection = (index: number, patch: Partial<typeof appConfig.landing.sections[number]>) => {
    const sections = appConfig.landing.sections.map((section, currentIndex) =>
      currentIndex === index ? { ...section, ...patch } : section,
    );
    updateLanding({ sections });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[480px_minmax(0,1fr)]">
      <section className="rounded-md border bg-white p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">App & Landing Config</h2>
            <p className="mt-1 text-sm leading-6 text-zinc-600">Edit the distributor-facing page and app theme from one place.</p>
          </div>
          <Button variant="outline" onClick={actions.reset}>
            <RotateCcw className="size-4" />
            Reset
          </Button>
        </div>

        {!canEdit ? (
          <div className="mt-5 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Current prototype role can inspect app and landing config but cannot edit it.
          </div>
        ) : null}
        <fieldset disabled={!canEdit} className="mt-5 grid gap-4 disabled:opacity-60">
          <Field label="Eyebrow"><Input value={appConfig.landing.eyebrow} onChange={(event) => updateLanding({ eyebrow: event.target.value })} /></Field>
          <Field label="Title"><Input value={appConfig.landing.title} onChange={(event) => updateLanding({ title: event.target.value })} /></Field>
          <Field label="Description"><Input value={appConfig.landing.description} onChange={(event) => updateLanding({ description: event.target.value })} /></Field>
          <Field label="CTA label"><Input value={appConfig.landing.ctaLabel} onChange={(event) => updateLanding({ ctaLabel: event.target.value })} /></Field>
          <div className="grid gap-3 md:grid-cols-3">
            <ColorField label="Primary" value={appConfig.theme.primary} onChange={(value) => updateTheme({ primary: value })} />
            <ColorField label="Secondary" value={appConfig.theme.secondary} onChange={(value) => updateTheme({ secondary: value })} />
            <ColorField label="Accent" value={appConfig.theme.accent} onChange={(value) => updateTheme({ accent: value })} />
          </div>
          {appConfig.landing.sections.map((section, index) => (
            <div key={index} className="rounded-md border p-3">
              <p className="mb-3 text-sm font-semibold">Section {index + 1}</p>
              <div className="grid gap-3">
                <Field label="Title"><Input value={section.title} onChange={(event) => updateSection(index, { title: event.target.value })} /></Field>
                <Field label="Body"><Input value={section.body} onChange={(event) => updateSection(index, { body: event.target.value })} /></Field>
              </div>
            </div>
          ))}
        </fieldset>
      </section>

      <aside className="space-y-4">
        <div className="rounded-md border bg-white p-3">
          <div className="mb-3 flex items-center justify-between gap-3 px-2 pt-1">
            <h2 className="font-semibold">Public preview</h2>
            <Button asChild variant="outline" size="sm">
              <Link href={routes.distributorLanding(slug)}>
                Open
                <ExternalLink className="size-4" />
              </Link>
            </Button>
          </div>
          <div className="max-h-[720px] overflow-auto rounded-md border">
            <div className="origin-top-left scale-[0.72] [width:138.888%]">
              <DistributorLanding distributor={distributor} appConfig={appConfig} card={card} />
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-medium">{label}{children}</label>;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <span className="flex gap-2">
        <input className="h-9 w-12 rounded-md border" type="color" value={value} onChange={(event) => onChange(event.target.value)} />
        <Input value={value} onChange={(event) => onChange(event.target.value)} />
      </span>
    </label>
  );
}
