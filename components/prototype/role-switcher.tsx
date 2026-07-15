"use client";

import type { Role } from "@/lib/network-builder/types";
import { roleLabel } from "@/lib/network-builder/permissions";
import { usePrototypeRole } from "./use-prototype-role";

const key = "mcards-role";
const roles: Role[] = ["partner_admin", "partner_staff", "network_admin", "network_staff", "cardholder", "prospect"];

export function RoleSwitcher({ fallback = "partner_admin" }: { fallback?: Role }) {
  const role = usePrototypeRole(fallback);

  return (
    <label className="inline-flex items-center gap-2 rounded-md border bg-white px-3 py-2 text-sm">
      <span className="font-medium text-zinc-600">Role</span>
      <select
        className="bg-transparent font-semibold outline-none"
        value={role}
        onChange={(event) => {
          window.localStorage.setItem(key, event.target.value);
          window.dispatchEvent(new Event(key));
        }}
      >
        {roles.map((option) => (
          <option key={option} value={option}>{roleLabel(option)}</option>
        ))}
      </select>
    </label>
  );
}
