"use client";

import { useMemo } from "react";
import { PageBuilderCardDesigner } from "@/components/v2/admin/page-builder-studio";
import { networks, type CardNetworkConfig } from "@/components/network-brand-page";
import type { PrototypeDistributorState } from "./use-prototype-distributor-state";
import { usePrototypeDistributorState } from "./use-prototype-distributor-state";

export function CardDesigner({
  slug,
  initialState,
}: {
  slug: string;
  initialState: PrototypeDistributorState;
}) {
  const { state, actions } = usePrototypeDistributorState(slug, initialState);
  const initialDraft = useMemo(() => createDraftFromDistributorState(state), [state]);

  const handleDraftChange = (draft: CardNetworkConfig) => {
    actions.setCard({
      ...state.card,
      name: `${draft.name} Card`,
      design: {
        ...state.card.design,
        label: draft.cardLabel,
        numberPreview: `••••  ••••  ${draft.lastFour}`,
        gradientFrom: draft.colors.card,
        gradientTo: draft.colors.cardGlow,
      },
    });
  };

  return <PageBuilderCardDesigner initialDraft={initialDraft} onDraftChange={handleDraftChange} />;
}

function createDraftFromDistributorState(state: PrototypeDistributorState): CardNetworkConfig {
  const base = networks[0];
  const numberParts = state.card.design.numberPreview.match(/\d+/g) ?? [];
  const lastFour = numberParts.at(-1)?.slice(-4) ?? "1234";

  return {
    ...base,
    name: state.card.design.label,
    logoMark: state.card.design.label.slice(0, 1).toUpperCase(),
    cardLabel: state.card.design.label,
    cardholder: "Supporter",
    lastFour,
    colors: {
      ...base.colors,
      primary: state.card.design.gradientTo,
      card: state.card.design.gradientFrom,
      cardGlow: state.card.design.gradientTo,
    },
  };
}
