"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ExternalLink,
  Globe2,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";
import { AdminFrame } from "@/components/admin/admin-frame";
import {
  PermissionGate,
  useWorkspace,
} from "@/components/auth/workspace-provider";
import { Button } from "@/components/ui/button";
import {
  distributorAdminNav,
  partnerAdminNav,
} from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";

type PageFrameProps = {
  actions?: ReactNode;
  children: ReactNode;
  description?: string;
  hidePageHeader?: boolean;
  title: string;
};

export function DistributorAdminPageFrame({
  actions,
  children,
  description,
  hidePageHeader,
  title,
}: PageFrameProps) {
  const workspace = useWorkspace()?.selectedWorkspace;
  if (!workspace || workspace.type !== "distributor") return null;
  return (
    <AdminFrame
      actions={actions}
      description={description}
      hidePageHeader={hidePageHeader}
      navItems={distributorAdminNav(workspace.organizationId)}
      preferProvidedTitle
      role="network_admin"
      scope={workspace.name}
      title={title}
    >
      {children}
    </AdminFrame>
  );
}

export function PartnerAdminPageFrame({
  actions,
  children,
  description,
  hidePageHeader,
  title,
}: PageFrameProps) {
  const workspace = useWorkspace()?.selectedWorkspace;
  if (!workspace || workspace.type !== "partner") return null;
  return (
    <AdminFrame
      actions={actions}
      description={description}
      hidePageHeader={hidePageHeader}
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={workspace.name}
      title={title}
    >
      {children}
    </AdminFrame>
  );
}

export function DistributorPublicLandingAction() {
  const organizationId = useWorkspace()?.selectedWorkspace.organizationId;
  if (!organizationId) return null;
  return (
    <PermissionGate permission="distributor.sites.read">
      <Button asChild variant="outline">
        <Link
          href={routes.distributorLanding(organizationId)}
          rel="noreferrer"
          target="_blank"
        >
          <Globe2 className="size-4" />
          Public landing
          <ExternalLink className="size-4" />
        </Link>
      </Button>
    </PermissionGate>
  );
}

export function AdminContentLoading({
  label = "Loading live data…",
  variant = "table",
}: {
  label?: string;
  variant?: "cards" | "form" | "table" | "workspace";
}) {
  if (variant === "workspace") {
    return (
      <section aria-busy="true" aria-label={label} className="space-y-4">
        <div className="flex min-h-10 items-center justify-between gap-3">
          <p className="text-sm text-zinc-500">{label}</p>
          <div className="flex gap-2">
            <Button disabled size="sm" variant="outline">
              <Save className="size-4" />
              Save draft
            </Button>
            <Button disabled size="sm">
              <Send className="size-4" />
              Publish
            </Button>
          </div>
        </div>
        <div className="grid min-h-[560px] gap-4 lg:grid-cols-[240px_minmax(0,1fr)_320px]">
          <div className="animate-pulse rounded-xl border bg-white" />
          <div className="animate-pulse rounded-xl border bg-zinc-100" />
          <div className="animate-pulse rounded-xl border bg-white" />
        </div>
        <span className="sr-only">{label}</span>
      </section>
    );
  }

  return (
    <section
      aria-busy="true"
      aria-label={label}
      className="space-y-4"
    >
      <div className="flex min-h-10 items-center justify-between gap-3">
        <p className="text-sm text-zinc-500">{label}</p>
        <div className="flex gap-2">
          {variant === "form" ? (
            <>
              <Button disabled size="sm" variant="outline">
                <Save className="size-4" />
                Save draft
              </Button>
              <Button disabled size="sm">
                <Send className="size-4" />
                Publish
              </Button>
            </>
          ) : (
            <Button disabled size="sm" variant="outline">
              <RefreshCw className="size-4 animate-spin" />
              Refresh
            </Button>
          )}
        </div>
      </div>
      {variant === "cards" ? (
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              className="h-28 animate-pulse rounded-xl border bg-white"
              key={item}
            />
          ))}
        </div>
      ) : null}
      {variant === "form" ? (
        <div className="space-y-4 rounded-xl border bg-white p-5">
          <div className="h-9 animate-pulse rounded bg-zinc-100" />
          <div className="h-9 animate-pulse rounded bg-zinc-100" />
          <div className="h-9 w-36 animate-pulse rounded bg-zinc-100" />
        </div>
      ) : null}
      {variant === "table" || variant === "cards" ? (
        <div className="overflow-hidden rounded-xl border bg-white">
          <div className="h-12 animate-pulse border-b bg-zinc-50" />
          {[0, 1, 2, 3, 4].map((item) => (
            <div
              className="h-14 animate-pulse border-b border-zinc-100 bg-white last:border-0"
              key={item}
            />
          ))}
        </div>
      ) : null}
      <span className="sr-only">{label}</span>
    </section>
  );
}
