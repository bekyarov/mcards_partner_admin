"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Globe2,
  Megaphone,
  PencilLine,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { anonymousAvatar, anonymousId, merchantName, transactionCategory } from "@/components/distributor/activity-ledger";
// import { MarketplacePhonePreview } from "@/components/distributor/features-editor";
// import { CardPreview } from "@/components/shared/card-preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { AppConfig, CardProduct, Distributor, Transaction } from "@/lib/network-builder/types";

type Task = {
  title: string;
  description: string;
  href: string;
  action: string;
  complete: boolean;
  icon: "palette" | "layout" | "users" | "campaign" | "settings";
};

export function DistributorLaunchOverview({
  distributor,
  // appConfig,
  // card,
  tasks,
  stats,
  transactions = [],
  recentActivity,
  previewOnly = false,
  adminHref,
  siteThumbnail,
}: {
  distributor: Distributor;
  appConfig: AppConfig;
  card: CardProduct;
  tasks: Task[];
  stats?: ReactNode;
  transactions?: Transaction[];
  recentActivity?: ReactNode;
  previewOnly?: boolean;
  adminHref?: string;
  siteThumbnail?: {
    siteId: string;
    publishedVersionId: string | null;
    status: "pending" | "ready" | "failed" | null;
    url: string | null;
  } | null;
}) {
  const router = useRouter();
  const thumbnailCaptureVersion = useRef<string | null>(null);
  const [isThumbnailGenerating, setIsThumbnailGenerating] = useState(false);
  const completeCount = tasks.filter((task) => task.complete).length;
  const progress = Math.round((completeCount / tasks.length) * 100);
  const publicUrl = `/networks/${distributor.slug}`;
  const landingTask = tasks.find((task) => task.icon === "layout");
  const campaignTask = tasks.find((task) => task.icon === "campaign");

  const requestThumbnail = useCallback(async ({
    force,
    notify,
  }: {
    force: boolean;
    notify: boolean;
  }) => {
    if (
      !siteThumbnail?.publishedVersionId ||
      (siteThumbnail.status === "ready" && siteThumbnail.url)
    ) {
      return;
    }

    setIsThumbnailGenerating(true);
    try {
      const response = await fetch(
        `/api/v1/sites/${siteThumbnail.siteId}/thumbnail`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            organizationId: distributor.id,
            siteType: "distributor",
            retry: force,
          }),
        }
      );
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          result?.error?.message ?? "The site preview could not be generated."
        );
      }
      router.refresh();
      if (result?.thumbnail?.status === "failed") {
        throw new Error(
          "Site preview generation failed. Check the thumbnail service and try again."
        );
      }
      if (
        result?.thumbnail?.status === "ready" &&
        !result.thumbnail.url
      ) {
        throw new Error(
          "The site preview exists but is temporarily unavailable. Try refreshing it again."
        );
      }
      if (notify) {
        toast.success(
          result?.thumbnail?.status === "ready"
            ? "Site preview generated"
            : "Site preview generation started"
        );
      }
    } catch (error) {
      if (notify) {
        toast.error(
          error instanceof Error
            ? error.message
            : "The site preview could not be generated."
        );
      }
    } finally {
      setIsThumbnailGenerating(false);
    }
  }, [
    distributor.id,
    router,
    siteThumbnail?.publishedVersionId,
    siteThumbnail?.siteId,
    siteThumbnail?.status,
    siteThumbnail?.url,
  ]);

  useEffect(() => {
    if (
      siteThumbnail?.status !== "pending" ||
      !siteThumbnail.publishedVersionId ||
      thumbnailCaptureVersion.current === siteThumbnail.publishedVersionId
    ) {
      return;
    }
    thumbnailCaptureVersion.current = siteThumbnail.publishedVersionId;
    void requestThumbnail({ force: false, notify: false });
  }, [requestThumbnail, siteThumbnail?.publishedVersionId, siteThumbnail?.status]);

  return (
    <section className={cn(previewOnly ? "" : "mt-6 space-y-6")}>
      <div>
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-[radial-gradient(circle_at_72%_32%,#ffffff_0%,#f4f4f5_48%,#e4e4e7_100%)]">
            {stats ? <div className="grid gap-3 p-4 pb-0 md:grid-cols-2 lg:grid-cols-4">{stats}</div> : null}
            <div className="relative h-[540px]">
            <div className="absolute bottom-10 left-1/2 h-[475px] w-[1180px] -translate-x-1/2">
            <div className="absolute bottom-0 left-0 h-[450px] w-[740px] overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 shadow-[0_24px_60px_rgba(0,0,0,0.2)]">
              <Link
                aria-label={`Open ${distributor.name} public site`}
                className="group absolute inset-0"
                href={publicUrl}
                target="_blank"
              >
                <div className="absolute inset-x-0 top-0 z-10 flex h-9 items-center gap-2 border-b border-white/10 bg-zinc-950 px-3">
                  <div className="flex gap-1.5"><span className="size-2 rounded-full bg-red-400" /><span className="size-2 rounded-full bg-amber-400" /><span className="size-2 rounded-full bg-emerald-400" /></div>
                  <div className="ml-2 min-w-0 flex-1 truncate rounded bg-white/10 px-3 py-1 text-[10px] text-white/60">mcards.com/{distributor.slug}</div>
                  <ExternalLink className="size-3 text-white/60 transition-colors group-hover:text-white" />
                </div>
                <SiteThumbnailPreview
                  distributorName={distributor.name}
                  publicUrl={publicUrl}
                  thumbnail={siteThumbnail}
                />
              </Link>
              {siteThumbnail?.publishedVersionId &&
              !(
                siteThumbnail.status === "ready" && siteThumbnail.url
              ) ? (
                <Button
                  className="absolute bottom-3 left-1/2 z-30 -translate-x-1/2 bg-white shadow-sm hover:bg-zinc-50"
                  disabled={isThumbnailGenerating}
                  onClick={() => {
                    void requestThumbnail({ force: true, notify: true });
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <RefreshCw
                    className={cn(
                      "size-3.5",
                      isThumbnailGenerating && "animate-spin"
                    )}
                  />
                  {isThumbnailGenerating
                    ? siteThumbnail.status === "ready"
                      ? "Refreshing preview…"
                      : "Generating preview…"
                    : siteThumbnail.status === "failed"
                      ? "Retry preview"
                      : siteThumbnail.status === "ready"
                        ? "Refresh preview"
                        : "Generate preview"}
                </Button>
              ) : null}
            </div>

            {/* Temporarily hidden because the hero preview already includes the phone.
            <div className="absolute bottom-0 left-[660px] z-10 h-[350px] w-[170px]">
              <div className="w-[370px] origin-top-left scale-[.46]">
                <MarketplacePhonePreview distributor={distributor} appConfig={appConfig} card={card} />
              </div>
            </div>
            */}

            <div className="absolute right-0 top-5 z-30 w-[290px]">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">Quick actions</p>
              <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-zinc-300 [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r">
                <QuickAction href={publicUrl} icon={Globe2} label="Live site" detail="Open" external />
                <AppQrAction distributor={distributor} />
                <QuickAction href={landingTask?.href ?? publicUrl} icon={PencilLine} label="Edit site" detail="Customize" />
                <QuickAction href={adminHref ?? campaignTask?.href ?? publicUrl} icon={adminHref ? ShieldCheck : Megaphone} label={adminHref ? "Open admin" : "Campaign"} detail={adminHref ? "Manage" : "Launch"} />
              </div>
            </div>

            {/* Temporarily hidden because the hero preview already includes the card.
            <div className="absolute bottom-[-4px] left-[-80px] z-20 w-[250px] drop-shadow-[0_24px_26px_rgba(0,0,0,0.3)]">
              <CardPreview card={card} />
            </div>
            <div className="absolute bottom-[-6px] left-[-90px] h-6 w-[300px] rounded-full bg-black/10 blur-xl" />
            */}
            </div>
            </div>
          </div>
      </div>

      {!previewOnly ? (
        <div className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
          <div className="border-b border-zinc-100 px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold text-zinc-950">Finish onboarding</h2>
                <p className="mt-1 text-sm text-zinc-500">Complete these actions to get your card program ready to launch.</p>
              </div>
              <span className="shrink-0 text-sm font-medium text-zinc-500">{completeCount} of {tasks.length}</span>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-zinc-100" aria-label={`${progress}% of onboarding complete`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
              <div className="h-full rounded-full bg-zinc-800 transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          </div>
          <div>
          {tasks.map((task, index) => {
            const isCurrent = index === tasks.findIndex((item) => !item.complete);
            return (
              <details className="group border-b border-zinc-100 last:border-b-0" key={task.title} open={isCurrent}>
                <summary className={cn("flex cursor-pointer list-none items-center gap-3 p-4 transition-colors hover:bg-zinc-50 [&::-webkit-details-marker]:hidden", isCurrent && "bg-zinc-50/70")}>
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-md border text-xs font-semibold", task.complete ? "border-zinc-200 bg-white text-zinc-600" : isCurrent ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-zinc-100 text-zinc-500")}>
                    {task.complete ? <Check className="size-4" /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-zinc-900">{task.title}</span>
                    <span className="mt-0.5 block text-xs text-zinc-500">{task.complete ? "Completed" : isCurrent ? "Recommended next step" : "Not started"}</span>
                  </span>
                  <Button asChild className="relative z-10" size="sm" variant="outline">
                    <Link href={task.href}>{task.action}</Link>
                  </Button>
                  <ChevronDown className="size-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <div className="grid gap-4 bg-zinc-50/50 px-4 pb-4 pt-1 sm:grid-cols-[32px_minmax(0,1fr)] sm:items-center">
                  <span aria-hidden="true" />
                  <p className="text-sm leading-6 text-zinc-600">{task.description}</p>
                </div>
              </details>
            );
          })}
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
          <div className="border-b border-zinc-100 px-5 py-4">
            <h2 className="font-semibold text-zinc-950">Recent activity</h2>
            <p className="mt-1 text-sm text-zinc-500">Latest transactions from this card program.</p>
          </div>
          {recentActivity ?? (
            <>
          <div className="divide-y divide-zinc-100">
            {transactions.length ? transactions.slice(0, 5).map((transaction) => (
              <div className="flex items-center gap-3 p-4" key={transaction.id}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                  {anonymousAvatar(transaction.cardholderId)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-zinc-900">{transaction.description}</span>
                  <span className="mt-0.5 block truncate text-xs text-zinc-500">{merchantName(transaction.description, distributor.name)} · {transactionCategory(transaction.description)}</span>
                  <span className="mt-0.5 block font-mono text-[11px] text-zinc-400">{anonymousId(transaction.cardholderId)} · {transaction.createdAt}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-zinc-900">
                  {new Intl.NumberFormat("en-US", { style: "currency", currency: transaction.currency }).format(transaction.amount)}
                </span>
              </div>
            )) : (
              <div className="p-8 text-center text-sm text-zinc-500">No recent transactions.</div>
            )}
          </div>
          <div className="border-t border-zinc-100 p-3">
            <Button asChild className="w-full" variant="ghost">
              <Link href={`/networks/${distributor.slug}/admin/transactions`}>View all activity</Link>
            </Button>
          </div>
            </>
          )}
        </div>
        </div>
      ) : null}
    </section>
  );
}

function SiteThumbnailPreview({
  distributorName,
  publicUrl,
  thumbnail,
}: {
  distributorName: string;
  publicUrl: string;
  thumbnail?: {
    siteId: string;
    publishedVersionId: string | null;
    status: "pending" | "ready" | "failed" | null;
    url: string | null;
  } | null;
}) {
  if (thumbnail?.status === "ready" && thumbnail.url) {
    return (
      // This is a short-lived private Storage URL generated on the server.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        alt={`${distributorName} published website preview`}
        className="pointer-events-none absolute inset-x-0 bottom-0 top-9 h-[calc(100%_-_2.25rem)] w-full bg-white object-cover object-top"
        src={thumbnail.url}
      />
    );
  }

  if (thumbnail?.publishedVersionId) {
    return (
      <>
        <iframe
          aria-label={`${distributorName} live website preview`}
          className="pointer-events-none absolute inset-x-0 bottom-0 top-9 h-[calc(100%_-_2.25rem)] w-full bg-white"
          src={publicUrl}
          tabIndex={-1}
          title={`${distributorName} live website preview`}
        />
        <span className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-full border border-zinc-200 bg-white/90 px-2.5 py-1 text-[10px] font-medium text-zinc-600 shadow-sm backdrop-blur">
          {thumbnail.status === "failed"
            ? "Live preview"
            : "Refreshing preview…"}
        </span>
      </>
    );
  }

  const content = !thumbnail?.publishedVersionId
    ? {
        title: "No published preview yet",
        detail: "Publish the site to create its first thumbnail.",
      }
    : thumbnail.status === "failed"
      ? {
          title: "Preview unavailable",
          detail: "The published site is live. Retry its thumbnail job.",
        }
      : {
          title: "Creating published preview",
          detail: "The latest site thumbnail is being generated.",
        };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 top-9 grid h-[calc(100%_-_2.25rem)] place-items-center bg-white">
      <div className="max-w-xs text-center">
        <Globe2 className="mx-auto size-8 text-zinc-300" />
        <p className="mt-3 text-sm font-semibold text-zinc-800">
          {content.title}
        </p>
        <p className="mt-1 text-xs leading-5 text-zinc-500">
          {content.detail}
        </p>
      </div>
    </div>
  );
}

function AppQrAction({ distributor }: { distributor: Distributor }) {
  const [qr, setQr] = useState({ appUrl: `/networks/${distributor.slug}/app`, dataUrl: "" });

  useEffect(() => {
    const absoluteUrl = new URL(`/networks/${distributor.slug}/app`, window.location.origin).toString();
    QRCode.toDataURL(absoluteUrl, { width: 640, margin: 2, errorCorrectionLevel: "H", color: { dark: "#09090b", light: "#ffffff" } })
      .then((dataUrl) => setQr({ appUrl: absoluteUrl, dataUrl }))
      .catch(() => setQr({ appUrl: absoluteUrl, dataUrl: "" }));
  }, [distributor.slug]);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className="group flex h-[132px] flex-col justify-between border-b border-zinc-300 bg-transparent p-5 text-left transition-colors hover:bg-white/60" type="button">
          <span className="flex items-start justify-between"><QrCode className="size-6 text-zinc-900" /><span className="text-xs text-zinc-400">Open</span></span>
          <span><span className="block text-base font-semibold text-zinc-950">Open app</span><span className="mt-1 block text-sm text-zinc-500">Scan QR</span></span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-sm text-center sm:max-w-sm">
        <DialogHeader className="text-center sm:text-center">
          <DialogTitle>Open {distributor.name} app</DialogTitle>
          <DialogDescription>Scan this code with a phone camera to open the live cardholder app.</DialogDescription>
        </DialogHeader>
        <div className="mx-auto mt-2 grid size-[280px] place-items-center rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
          {qr.dataUrl ? <Image alt={`QR code for ${distributor.name} app`} className="size-full" height={256} src={qr.dataUrl} unoptimized width={256} /> : <QrCode className="size-12 animate-pulse text-zinc-300" />}
        </div>
        <p className="mx-auto max-w-xs break-all text-xs leading-5 text-zinc-500">{qr.appUrl}</p>
      </DialogContent>
    </Dialog>
  );
}

function QuickAction({
  detail,
  external = false,
  href,
  icon: Icon,
  label,
}: {
  detail: string;
  external?: boolean;
  href: string;
  icon: typeof Globe2;
  label: string;
}) {
  return (
    <Link
      className="group flex h-[132px] flex-col justify-between border-zinc-300 bg-transparent p-5 transition-colors hover:bg-white/60"
      href={href}
      target={external ? "_blank" : undefined}
    >
      <span className="flex items-start justify-between">
        <Icon className="size-6 text-zinc-900" />
        {external ? <ExternalLink className="size-3.5 text-zinc-400 group-hover:text-zinc-700" /> : null}
      </span>
      <span><span className="block text-base font-semibold text-zinc-950">{label}</span><span className="mt-1 block text-sm text-zinc-500">{detail}</span></span>
    </Link>
  );
}
