import { notFound } from "next/navigation";
import { PrototypeDistributorLanding } from "@/components/public/prototype-distributor-landing";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/network-builder/service";

export default async function DistributorPublicPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return <PrototypeDistributorLanding slug={distributor.slug} distributor={distributor} initialState={prototypeState} />;
}
