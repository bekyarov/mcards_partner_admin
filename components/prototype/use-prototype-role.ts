"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Role } from "@/lib/network-builder/types";

const key = "mcards-role";

function subscribe(notify: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === key) notify();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(key, notify);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(key, notify);
  };
}

export function usePrototypeRole(fallback: Role) {
  const getSnapshot = useCallback(() => window.localStorage.getItem(key) ?? fallback, [fallback]);
  return useSyncExternalStore(subscribe, getSnapshot, () => fallback) as Role;
}
