"use client";

import { useRouter } from "next/navigation";
import { LogOut, UserRound } from "lucide-react";
import { signOut, useSession } from "@/lib/auth-client";
import { portalConfig, type Portal } from "@/lib/auth/portals";

export function AccountMenu({ portal, compact = false }: { portal: Portal | "cardholder"; compact?: boolean }) {
  const router = useRouter();
  const { data } = useSession();

  const handleSignOut = async () => {
    await signOut();
    router.replace(portal === "cardholder" ? "/" : portalConfig[portal].entryPath);
    router.refresh();
  };

  return (
    <div className={`flex items-center gap-2 ${compact ? "" : "border-t border-[var(--app-border)] p-3"}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-200 text-zinc-600">
        <UserRound className="size-4" />
      </span>
      {!compact ? (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold text-[var(--app-sidebar-text)]">{data?.user.name || "Signed in"}</span>
          <span className="block truncate text-[11px] text-[var(--app-muted)]">{data?.user.email}</span>
        </span>
      ) : null}
      <button
        className="grid size-9 shrink-0 place-items-center rounded-md text-zinc-500 hover:bg-white hover:text-zinc-950"
        type="button"
        onClick={handleSignOut}
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
