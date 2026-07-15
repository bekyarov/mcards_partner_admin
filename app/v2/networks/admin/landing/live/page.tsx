"use client";

import { useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { BadgeCheck } from "lucide-react";
import { NetworkBrandPage, type CardNetworkConfig } from "@/components/network-brand-page";
import { Button } from "@/components/ui/button";
import { partnerSiteNetworkConfig } from "@/components/v2/admin/page-builder-data";

type LivePage = "homepage" | "signup";
type PreviewPayload = {
  draft?: CardNetworkConfig;
  selectedPage?: LivePage;
};

const previewStorageKey = "mcards-network-builder-preview";

function subscribeToPreviewStore(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getPreviewSnapshot() {
  return window.localStorage.getItem(previewStorageKey) ?? "";
}

function getServerPreviewSnapshot() {
  return "";
}

function parsePreviewPayload(snapshot: string): Required<PreviewPayload> {
  if (!snapshot) return { draft: partnerSiteNetworkConfig, selectedPage: "homepage" };

  try {
    const parsed = JSON.parse(snapshot) as CardNetworkConfig | PreviewPayload;
    if ("draft" in parsed && parsed.draft) {
      return {
        draft: parsed.draft,
        selectedPage: parsed.selectedPage ?? "homepage",
      };
    }

    return { draft: parsed as CardNetworkConfig, selectedPage: "homepage" };
  } catch {
    return { draft: partnerSiteNetworkConfig, selectedPage: "homepage" };
  }
}

export default function V2LandingLivePreviewPage() {
  const previewSnapshot = useSyncExternalStore(
    subscribeToPreviewStore,
    getPreviewSnapshot,
    getServerPreviewSnapshot,
  );
  const { draft, selectedPage } = parsePreviewPayload(previewSnapshot);

  return (
    <main className="min-h-screen bg-[#efefeb] text-black">
      {selectedPage === "homepage" ? (
        <NetworkBrandPage network={draft} />
      ) : draft.siteType === "partner" ? (
        <PartnerApplicationPage network={draft} />
      ) : (
        <CardholderSignupPage network={draft} />
      )}
    </main>
  );
}

function pageTheme(network: CardNetworkConfig) {
  return {
    "--builder-ink": network.colors.ink,
    "--builder-surface": network.colors.surface,
    "--builder-tint": network.colors.tint,
    "--builder-primary": network.colors.primary,
    "--builder-accent": network.colors.accent,
    "--builder-secondary": network.colors.secondary,
    "--builder-card": network.colors.card,
    "--builder-card-glow": network.colors.cardGlow,
  } as CSSProperties;
}

function PartnerApplicationPage({ network }: { network: CardNetworkConfig }) {
  return (
    <main className="min-h-screen bg-[var(--builder-surface)] text-[var(--builder-ink)]" style={pageTheme(network)}>
      <header className="flex min-h-16 items-center justify-between gap-3 bg-[var(--builder-tint)] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-md bg-[var(--builder-secondary)] text-xs font-bold text-white">
            {network.logoMark}
          </div>
          <span className="truncate font-semibold">{network.name}</span>
        </div>
        <Button className="h-9 shrink-0 bg-[var(--builder-primary)] px-3 text-xs text-white hover:bg-[var(--builder-primary)]/90">
          Apply
        </Button>
      </header>

      <section className="bg-[var(--builder-secondary)] px-4 py-14 text-white sm:px-6 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_430px] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-accent)]">{network.tagline}</p>
            <h1 className="mt-5 max-w-4xl text-5xl font-semibold leading-none sm:text-7xl">
              Apply to launch your card network
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-white/75 sm:text-xl">
              Tell us about your organization, audience, and launch goals. The partner team can use this profile to review fit and provision the distributor workspace.
            </p>
          </div>
          <div className="rounded-md border border-white/10 bg-white/10 p-5 backdrop-blur">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/50">Launch profile</p>
            <div className="mt-5 grid gap-3">
              {["Organization name", "Work email", "Organization type", "Estimated audience size"].map((field) => (
                <div className="rounded-md border border-white/10 bg-white px-4 py-3 text-sm text-black/45" key={field}>
                  {field}
                </div>
              ))}
              <Button className="mt-2 h-11 bg-[var(--builder-primary)] text-white hover:bg-[var(--builder-primary)]/90">
                {network.primaryCta}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">What happens next</p>
            <h2 className="mt-3 max-w-xl text-4xl font-semibold">From application to live distributor workspace</h2>
            <p className="mt-4 max-w-2xl leading-7 text-black/60">
              The application flow captures enough context to generate launch requirements, approval tasks, and a first distributor configuration.
            </p>
          </div>
          <div className="grid gap-3">
            {network.builderInputs.slice(0, 6).map((item) => (
              <div className="flex items-center gap-3 rounded-md border border-black/10 bg-white p-4 shadow-sm" key={item}>
                <BadgeCheck className="size-4 text-[var(--builder-primary)]" />
                <span className="text-sm font-medium text-black/70">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function CardholderSignupPage({ network }: { network: CardNetworkConfig }) {
  return (
    <main className="min-h-screen bg-[var(--builder-surface)] text-[var(--builder-ink)]" style={pageTheme(network)}>
      <header className="flex min-h-16 items-center justify-between gap-3 bg-[var(--builder-tint)] px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-md bg-[var(--builder-secondary)] text-xs font-bold text-white">
            {network.logoMark}
          </div>
          <span className="truncate font-semibold">{network.name}</span>
        </div>
        <Button className="h-9 shrink-0 bg-[var(--builder-primary)] px-3 text-xs text-white hover:bg-[var(--builder-primary)]/90">
          Sign up
        </Button>
      </header>

      <section className="bg-[var(--builder-secondary)] px-4 py-14 text-white sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-accent)]">{network.tagline}</p>
          <h1 className="mt-5 max-w-3xl text-5xl font-semibold leading-none sm:text-7xl">
            Create your {network.name} supporter account
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-white/75 sm:text-xl">
            Sign up for the branded card, rewards, and supporter access in one guided flow.
          </p>
        </div>
      </section>
    </main>
  );
}
