"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CloudUpload, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { PageBuilderCardDesigner } from "@/components/admin/page-builder-studio";
import {
  networks,
  type CardBackgroundStyle,
  type CardNetworkConfig,
} from "@/components/network-brand-page";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { loadConfigurationWorkspace } from "@/modules/program-config";

type Workspace = Awaited<ReturnType<typeof loadConfigurationWorkspace>>;
type Configuration = Workspace["configurations"][number];

type CardProductDocument = {
  name: string;
  description?: string;
  cardArtAssetId?: string;
  splashScreenAssetId?: string;
  termsUrl?: string;
  networkLabel?: string;
  providerStyling?: {
    gradientStart: string | null;
    gradientMiddle: string | null;
    gradientEnd: string | null;
  };
  presentation?: {
    logoMark: string;
    cardholder: string;
    lastFour: string;
    cardBase: string;
    cardGlow: string;
    backgroundStyle?: CardBackgroundStyle;
  };
};

export function CardDesigner({
  canPublish,
  canWrite,
  configuration,
  defaultDocument,
  organizationId,
}: {
  canPublish: boolean;
  canWrite: boolean;
  configuration: Configuration;
  defaultDocument: Record<string, unknown>;
  organizationId: string;
}) {
  const router = useRouter();
  const source = (
    configuration.draft?.document ?? defaultDocument
  ) as CardProductDocument;
  const initialDraft = useMemo(() => createDraft(source), [source]);
  const [draft, setDraft] = useState(initialDraft);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const approvedVersion = configuration.submissions.find(
    ({ status, versionId }) =>
      status === "approved" &&
      versionId !== configuration.publication?.versionId
  );

  async function saveDraft() {
    await run("save", async () => {
      const response = await fetch(
        `/api/v1/distributors/${organizationId}/configuration/card_product`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "X-Request-ID": crypto.randomUUID(),
          },
          body: JSON.stringify({
            schemaVersion: configuration.schemaVersion,
            expectedRevision: configuration.draft?.revision ?? 0,
            document: documentFromDraft(source, draft),
          }),
        }
      );
      await requireResponse(response, "Card draft could not be saved.");
      setDirty(false);
      toast.success("Card presentation draft saved");
      router.refresh();
    });
  }

  async function submitForReview() {
    if (!configuration.draft || dirty) return;
    await run("submit", async () => {
      const response = await fetch(
        `/api/v1/distributors/${organizationId}/configuration/card_product/submit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Request-ID": crypto.randomUUID(),
          },
          body: JSON.stringify({
            expectedRevision: configuration.draft!.revision,
          }),
        }
      );
      await requireResponse(response, "Card draft could not be submitted.");
      toast.success("Card presentation submitted for approval");
      router.refresh();
    });
  }

  async function publishApproved() {
    if (!approvedVersion) return;
    await run("publish", async () => {
      const response = await fetch(
        `/api/v1/distributors/${organizationId}/configuration/card_product/publish`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Request-ID": crypto.randomUUID(),
          },
          body: JSON.stringify({
            versionId: approvedVersion.versionId,
            reason: "Publish the approved card presentation.",
          }),
        }
      );
      await requireResponse(
        response,
        "Approved card presentation could not be published."
      );
      toast.success("Card presentation published");
      router.refresh();
    });
  }

  async function applyToProvider() {
    await run("provider", async () => {
      const response = await fetch(
        `/api/v1/distributors/${organizationId}/configuration/provider/styling`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
            "X-Request-ID": crypto.randomUUID(),
          },
          body: "{}",
        }
      );
      const result = await requireResponse(
        response,
        "Published styling could not be applied to mCards."
      ) as { status?: string; reconciliationStatus?: string };
      toast.success(
        `mCards styling ${result.status ?? "submitted"} · ${
          result.reconciliationStatus ?? "reconciliation pending"
        }`
      );
      router.refresh();
    });
  }

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-zinc-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Status
            active={Boolean(configuration.draft)}
            label={
              configuration.draft
                ? `Draft r${configuration.draft.revision}`
                : "No saved draft"
            }
          />
          <Status
            active={Boolean(configuration.publication)}
            label={
              configuration.publication
                ? "Published"
                : "Not published"
            }
          />
          {dirty ? (
            <span className="font-medium text-amber-700">Unsaved changes</span>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {canWrite ? (
            <>
              <Button
                disabled={busy !== null || !dirty}
                onClick={saveDraft}
                type="button"
                variant="outline"
              >
                <Save className="size-4" />
                {busy === "save" ? "Saving…" : "Save draft"}
              </Button>
              <Button
                disabled={
                  busy !== null || dirty || !configuration.draft
                }
                onClick={submitForReview}
                type="button"
                variant="outline"
              >
                <Send className="size-4" />
                {busy === "submit" ? "Submitting…" : "Submit for review"}
              </Button>
            </>
          ) : null}
          {canPublish ? (
            <>
              <Button
                disabled={busy !== null || !approvedVersion}
                onClick={publishApproved}
                type="button"
              >
                <CheckCircle2 className="size-4" />
                {busy === "publish" ? "Publishing…" : "Publish approved"}
              </Button>
              <Button
                disabled={busy !== null || !configuration.publication}
                onClick={applyToProvider}
                type="button"
                variant="outline"
              >
                <CloudUpload className="size-4" />
                {busy === "provider" ? "Applying…" : "Apply to mCards"}
              </Button>
            </>
          ) : null}
        </div>
      </section>

      <div
        className={cn(
          !canWrite && "pointer-events-none opacity-80"
        )}
      >
        <PageBuilderCardDesigner
          allowLocalImageUploads={false}
          initialDraft={initialDraft}
          onDraftChange={(next) => {
            setDraft(next);
            setDirty(true);
          }}
        />
      </div>
    </div>
  );
}

function createDraft(document: CardProductDocument): CardNetworkConfig {
  const base = networks[0];
  const presentation = document.presentation;
  const cardBase =
    presentation?.cardBase ??
    document.providerStyling?.gradientStart ??
    base.colors.card;
  const cardGlow =
    presentation?.cardGlow ??
    document.providerStyling?.gradientEnd ??
    base.colors.cardGlow;
  return {
    ...base,
    id: "configured-card",
    name: document.name,
    logoMark: presentation?.logoMark ?? document.name.slice(0, 1).toUpperCase(),
    cardLabel: document.networkLabel ?? document.name,
    cardholder: presentation?.cardholder ?? "Supporter",
    lastFour: presentation?.lastFour ?? "9024",
    cardBackgroundStyle: presentation?.backgroundStyle,
    colors: {
      ...base.colors,
      primary: cardGlow,
      card: cardBase,
      cardGlow,
    },
  };
}

function documentFromDraft(
  source: CardProductDocument,
  draft: CardNetworkConfig
): CardProductDocument {
  return {
    name: source.name,
    description: source.description ?? "",
    ...(source.cardArtAssetId
      ? { cardArtAssetId: source.cardArtAssetId }
      : {}),
    ...(source.splashScreenAssetId
      ? { splashScreenAssetId: source.splashScreenAssetId }
      : {}),
    ...(source.termsUrl ? { termsUrl: source.termsUrl } : {}),
    networkLabel: draft.cardLabel,
    providerStyling: {
      gradientStart: draft.colors.card,
      gradientMiddle: source.providerStyling?.gradientMiddle ?? null,
      gradientEnd: draft.colors.cardGlow,
    },
    presentation: {
      logoMark: draft.logoMark.trim() || source.name.slice(0, 1),
      cardholder: draft.cardholder.trim() || "Supporter",
      lastFour: /^\d{4}$/.test(draft.lastFour) ? draft.lastFour : "9024",
      cardBase: draft.colors.card,
      cardGlow: draft.colors.cardGlow,
      ...(draft.cardBackgroundStyle
        ? { backgroundStyle: draft.cardBackgroundStyle }
        : {}),
    },
  };
}

function Status({ active, label }: { active: boolean; label: string }) {
  return (
    <span
      className={cn(
        "rounded-full border px-2.5 py-1 font-medium",
        active
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-zinc-200 bg-zinc-50 text-zinc-600"
      )}
    >
      {label}
    </span>
  );
}

async function requireResponse(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as {
    error?: {
      code?: string;
      message?: string;
      details?: { fields?: Array<{ message?: string }> };
    };
  } | null;
  if (response.ok) return body;
  throw new Error(
    body?.error?.details?.fields?.[0]?.message ??
    body?.error?.message ??
    body?.error?.code ??
    fallback
  );
}
