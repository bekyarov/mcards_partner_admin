"use client";

import { PhoneAppPreview } from "@/components/app-preview/phone-app-preview";
import type { Distributor, Transaction } from "@/lib/network-builder/types";
import type { PrototypeDistributorState } from "../distributor/use-prototype-distributor-state";
import { usePrototypeDistributorState } from "../distributor/use-prototype-distributor-state";

export function PrototypePhoneAppPreview({
  slug,
  distributor,
  initialState,
  transactions,
}: {
  slug: string;
  distributor: Distributor;
  initialState: PrototypeDistributorState;
  transactions: Transaction[];
}) {
  const { state } = usePrototypeDistributorState(slug, initialState);

  return (
    <PhoneAppPreview
      distributor={distributor}
      appConfig={state.appConfig}
      card={state.card}
      transactions={transactions}
    />
  );
}
