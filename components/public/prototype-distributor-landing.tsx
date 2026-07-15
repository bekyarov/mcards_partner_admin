"use client";

import { DistributorLanding } from "@/components/public/distributor-landing";
import type { Distributor } from "@/lib/network-builder/types";
import type { PrototypeDistributorState } from "../distributor/use-prototype-distributor-state";
import { usePrototypeDistributorState } from "../distributor/use-prototype-distributor-state";

export function PrototypeDistributorLanding({
  slug,
  distributor,
  initialState,
}: {
  slug: string;
  distributor: Distributor;
  initialState: PrototypeDistributorState;
}) {
  const { state } = usePrototypeDistributorState(slug, initialState);

  return <DistributorLanding distributor={distributor} appConfig={state.appConfig} card={state.card} />;
}
