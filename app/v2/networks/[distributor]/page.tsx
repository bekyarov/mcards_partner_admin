import { notFound } from "next/navigation";
import { PrototypeDistributorLanding } from "@/components/v2/public/prototype-distributor-landing";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/v2/service";

export default async function DistributorPublicPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return <PrototypeDistributorLanding slug={distributor.slug} distributor={distributor} initialState={prototypeState} />;
}
