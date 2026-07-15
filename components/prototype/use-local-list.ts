"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

export function useLocalList<T>(key: string, initialItems: T[]) {
  const initialSnapshot = useMemo(() => JSON.stringify(initialItems), [initialItems]);

  const subscribe = useCallback((notify: () => void) => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === key) notify();
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener(key, notify);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(key, notify);
    };
  }, [key]);

  const getSnapshot = useCallback(() => window.localStorage.getItem(key) ?? initialSnapshot, [initialSnapshot, key]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => initialSnapshot);

  const items = useMemo(() => {
    try {
      return JSON.parse(snapshot) as T[];
    } catch {
      return initialItems;
    }
  }, [initialItems, snapshot]);

  const setItems = useCallback((nextItems: T[]) => {
    window.localStorage.setItem(key, JSON.stringify(nextItems));
    window.dispatchEvent(new Event(key));
  }, [key]);

  return {
    items,
    setItems,
    reset: () => {
      window.localStorage.removeItem(key);
      window.dispatchEvent(new Event(key));
    },
  };
}
