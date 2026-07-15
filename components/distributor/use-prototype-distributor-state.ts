"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { prototypeDistributorStateStorageKey } from "@/lib/network-builder/prototype-created-distributors";
import type { AppConfig, CardProduct, FeatureEntitlement } from "@/lib/network-builder/types";

export type PrototypeDistributorState = {
  card: CardProduct;
  appConfig: AppConfig;
  features: FeatureEntitlement[];
};

export function usePrototypeDistributorState(slug: string, initialState: PrototypeDistributorState) {
  const key = prototypeDistributorStateStorageKey(slug);
  const initialSnapshot = useMemo(() => JSON.stringify(initialState), [initialState]);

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

  const getSnapshot = useCallback(() => {
    return window.localStorage.getItem(key) ?? initialSnapshot;
  }, [initialSnapshot, key]);

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => initialSnapshot);

  const state = useMemo(() => {
    try {
      return JSON.parse(snapshot) as PrototypeDistributorState;
    } catch {
      return initialState;
    }
  }, [initialState, snapshot]);

  const saveState = useCallback((nextState: PrototypeDistributorState) => {
    window.localStorage.setItem(key, JSON.stringify(nextState));
    window.dispatchEvent(new Event(key));
  }, [key]);

  const actions = useMemo(() => ({
    setCard: (card: CardProduct) => saveState({ ...state, card }),
    setAppConfig: (appConfig: AppConfig) => saveState({ ...state, appConfig }),
    setFeatures: (features: FeatureEntitlement[]) => saveState({ ...state, features }),
    reset: () => {
      window.localStorage.removeItem(key);
      window.dispatchEvent(new Event(key));
    },
  }), [key, saveState, state]);

  return { state, actions };
}
