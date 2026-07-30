"use client";

import { useMemo, type ComponentProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { DistributorLaunchOverview } from "@/components/distributor/distributor-launch-overview";
import { CardPreview } from "@/components/shared/card-preview";
import { distributorOperationQueryOptions } from "@/lib/client/admin-query";
import type { CardProduct } from "@/lib/network-builder/types";

type CardsOverview = {
  programs: Array<{
    id: string;
    title: string;
    imageUrl: string | null;
  }>;
};

function useProgramCard(organizationId: string, card: CardProduct) {
  const result = useQuery(
    distributorOperationQueryOptions<CardsOverview>(
      organizationId,
      "card-presentation",
      `/api/v1/distributors/${organizationId}/operations/cards?perPage=1`
    )
  );

  return useMemo(() => {
    const program = result.data?.programs[0];
    if (!program) return card;

    return {
      ...card,
      name: program.title || card.name,
      design: {
        ...card.design,
        label: program.title || card.design.label,
        backgroundImageUrl:
          program.imageUrl ?? card.design.backgroundImageUrl,
      },
    };
  }, [card, result.data]);
}

export function DistributorProgramLaunchOverview({
  organizationId,
  ...props
}: ComponentProps<typeof DistributorLaunchOverview> & {
  organizationId: string;
}) {
  const card = useProgramCard(organizationId, props.card);
  return (
    <DistributorLaunchOverview
      {...props}
      card={card}
    />
  );
}

export function DistributorProgramCardPreview({
  card,
  organizationId,
}: {
  card: CardProduct;
  organizationId: string;
}) {
  const resolvedCard = useProgramCard(organizationId, card);
  return <CardPreview card={resolvedCard} />;
}
