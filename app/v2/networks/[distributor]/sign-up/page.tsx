import { notFound } from "next/navigation";
import { CardholderSignupFlow } from "@/components/v2/cardholder/cardholder-signup-flow";
import { getCardForDistributor, getCardholdersForDistributor, getDistributorBySlug } from "@/lib/v2/service";

export default async function DistributorSignupPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const card = getCardForDistributor(distributor.id);
  if (!card) notFound();

  return (
    <CardholderSignupFlow
      distributor={distributor}
      card={card}
      initialCardholders={getCardholdersForDistributor(distributor.id)}
    />
  );
}
