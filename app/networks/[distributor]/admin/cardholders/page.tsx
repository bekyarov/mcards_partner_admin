import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { CardholdersManager } from "@/components/distributor/cardholders-manager";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getCardholdersForDistributor, getDistributorBySlug } from "@/lib/network-builder/service";

export default async function DistributorCardholdersPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title={capitalize(profile.memberPlural)}
      description={`Search ${profile.memberPlural}, inspect issue status, and add or invite ${profile.memberPlural}.`}
    >
      <CardholdersManager
        distributor={distributor}
        initialCardholders={getCardholdersForDistributor(distributor.id)}
        memberSingular={profile.memberSingular}
        memberPlural={profile.memberPlural}
      />
    </AdminFrame>
  );
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
