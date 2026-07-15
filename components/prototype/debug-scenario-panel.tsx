"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronRight, CreditCard, LayoutDashboard, Settings2, X } from "lucide-react";
import { roleLabel } from "@/lib/network-builder/permissions";
import { routes } from "@/lib/network-builder/routes";
import type { Role } from "@/lib/network-builder/types";
import { usePrototypeRole } from "./use-prototype-role";

const roleKey = "mcards-role";
const roles: Role[] = ["partner_admin", "partner_staff", "network_admin", "network_staff", "cardholder", "prospect"];

export function DebugScenarioPanel({ fallbackRole }: { fallbackRole: Role }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const role = usePrototypeRole(fallbackRole);
  const isNetworkAdmin = pathname.includes("/admin") && !pathname.startsWith(routes.partnerAdmin);
  const activeScenario = isNetworkAdmin ? "Distributor Admin" : "Partner Admin";

  return (
    <>
      {open ? (
        <div className="fixed bottom-20 right-4 z-50 w-[300px] overflow-hidden rounded-xl border border-white/10 bg-[#111111] text-white shadow-2xl shadow-zinc-950/30">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <p className="text-sm font-semibold">Prototype scenarios</p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="grid size-7 place-items-center rounded-md text-zinc-400 hover:bg-white/10 hover:text-white"
          aria-label="Close prototype scenarios"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="divide-y divide-white/10">
        <Link href={routes.partnerAdmin} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5">
          <span className="flex items-center gap-3">
            <LayoutDashboard className="size-4 text-zinc-300" />
            <span className="text-sm font-medium">Partner Admin</span>
          </span>
          <span className="flex items-center gap-2 text-xs text-zinc-400">
            {activeScenario === "Partner Admin" ? "Active" : "Open"}
            <ChevronRight className="size-4" />
          </span>
        </Link>

        <Link href={routes.distributorAdmin("nova-market")} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5">
          <span className="flex items-center gap-3">
            <CreditCard className="size-4 text-zinc-300" />
            <span className="text-sm font-medium">Distributor Admin</span>
          </span>
          <span className="flex items-center gap-2 text-xs text-zinc-400">
            {activeScenario === "Distributor Admin" ? "Active" : "Open"}
            <ChevronRight className="size-4" />
          </span>
        </Link>

        <label className="flex items-center justify-between gap-3 px-4 py-3">
          <span>
            <span className="block text-sm font-medium">Role</span>
            <span className="text-xs text-zinc-400">{roleLabel(role)}</span>
          </span>
          <select
            className="h-9 rounded-md border border-white/10 bg-[#191919] px-2 text-sm font-medium text-white outline-none"
            value={role}
            onChange={(event) => {
              window.localStorage.setItem(roleKey, event.target.value);
              window.dispatchEvent(new Event(roleKey));
            }}
          >
            {roles.map((option) => (
              <option key={option} value={option}>{roleLabel(option)}</option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
          <span className="flex items-center gap-3">
            <Settings2 className="size-4 text-zinc-300" />
            <span className="font-medium">Scenario</span>
          </span>
          <span className="text-zinc-400">{activeScenario}</span>
        </div>
      </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="fixed bottom-4 right-4 z-50 grid size-12 place-items-center rounded-full border border-white/10 bg-[#111111] text-white shadow-2xl shadow-zinc-950/30 hover:bg-[#1d1d1d]"
        aria-label="Open prototype scenarios"
      >
        <Settings2 className="size-5" />
      </button>
    </>
  );
}
