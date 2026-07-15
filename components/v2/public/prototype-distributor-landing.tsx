"use client";

import { DistributorLanding } from "@/components/v2/public/distributor-landing";
import type { Distributor } from "@/lib/v2/types";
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
