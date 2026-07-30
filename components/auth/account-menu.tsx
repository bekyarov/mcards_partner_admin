"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, UserRound } from "lucide-react";
import { useWorkspace } from "@/components/auth/workspace-provider";
import { signOut, useSession } from "@/lib/auth-client";
import { portalConfig, type Portal } from "@/lib/auth/portals";
import { roleLabel } from "@/lib/network-builder/permissions";
import type { Role } from "@/lib/network-builder/types";

export function AccountMenu({ portal, role, compact = false }: { portal: Portal | "cardholder"; role: Role; compact?: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data } = useSession();
  const workspaceContext = useWorkspace();

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    router.replace(portal === "cardholder" ? "/" : portalConfig[portal].entryPath);
    router.refresh();
  };

  if (compact) return <button aria-label="Sign out" className="grid size-9 place-items-center rounded-md text-zinc-500 hover:bg-white hover:text-zinc-950" onClick={handleSignOut} title="Sign out" type="button"><LogOut className="size-4" /></button>;

  const name = data?.user.name || workspaceContext?.user.name || "Signed-in user";
  const email = data?.user.email || workspaceContext?.user.email || "";
  const roleSummary = workspaceContext
    ? workspaceContext.selectedWorkspace.roleTemplateKeys
        .map((roleKey) => roleLabelFromKey(roleKey))
        .join(", ") || "No active role"
    : roleLabel(role);
  return <div className="hidden border-t border-[var(--app-border)] p-3 lg:block">
    <div className="rounded-lg border border-zinc-200 bg-white p-3 shadow-sm">
      <div className="flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-950 text-white"><UserRound className="size-4" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-zinc-950">{name}</span><span className="block truncate text-[11px] text-zinc-500">{email}</span></span>
        <button aria-label="Sign out" className="grid size-8 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950" onClick={handleSignOut} title="Sign out" type="button"><LogOut className="size-3.5" /></button>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-y border-zinc-100 py-2 text-[11px]"><span className="text-zinc-500">Role</span><span className="truncate rounded-full bg-violet-50 px-2 py-1 font-medium text-violet-700">{roleSummary}</span></div>
    </div>
  </div>;
}

function roleLabelFromKey(roleKey: string) {
  return roleKey
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
