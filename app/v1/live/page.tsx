"use client";

import { useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { BadgeCheck } from "lucide-react";

import { NetworkBrandPage, networks, type CardNetworkConfig } from "@/components/network-brand-page";
import { Button } from "@/components/ui/button";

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
  if (!snapshot) return { draft: networks[0], selectedPage: "homepage" };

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
    return { draft: networks[0], selectedPage: "homepage" };
  }
}

export default function LivePagesPage() {
  const previewSnapshot = useSyncExternalStore(
    subscribeToPreviewStore,
    getPreviewSnapshot,
    getServerPreviewSnapshot,
  );
  const { draft, selectedPage } = parsePreviewPayload(previewSnapshot);

  return (
    <main className="min-h-screen bg-[#efefeb] text-black">
      {selectedPage === "homepage" ? <NetworkBrandPage network={draft} /> : <LiveSignupPage network={draft} />}
    </main>
  );
}

function LiveSignupPage({ network }: { network: CardNetworkConfig }) {
  return (
    <main className="min-h-screen bg-[var(--builder-surface)] text-[var(--builder-ink)]" style={{
      "--builder-ink": network.colors.ink,
      "--builder-surface": network.colors.surface,
      "--builder-tint": network.colors.tint,
      "--builder-primary": network.colors.primary,
      "--builder-accent": network.colors.accent,
      "--builder-secondary": network.colors.secondary,
      "--builder-card": network.colors.card,
      "--builder-card-glow": network.colors.cardGlow,
    } as CSSProperties}>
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
            Create your {network.name} member account
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-white/75 sm:text-xl">
            Sign up for the branded card, rewards, and member access in one guided flow.
          </p>
        </div>
      </section>

      <section className="px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_0.9fr]">
          <div className="rounded-md border border-black/10 bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">Join {network.name}</p>
            <h2 className="mt-3 text-3xl font-semibold">Create your member card</h2>
            <div className="mt-6 grid gap-3">
              {["Full name", "Email", "Campus or organization"].map((field) => (
                <div className="rounded-md border border-black/10 px-3 py-3 text-sm text-black/45" key={field}>
                  {field}
                </div>
              ))}
              <Button className="bg-[var(--builder-primary)] text-white hover:bg-[var(--builder-primary)]/90">
                {network.primaryCta}
              </Button>
            </div>
          </div>

          <div className="grid gap-3">
            <h2 className="text-2xl font-semibold">Everything included with {network.name}</h2>
            {network.memberBenefits.slice(0, 4).map((item) => (
              <div className="flex items-center gap-3 rounded-md border border-black/10 bg-white p-3" key={item}>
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
