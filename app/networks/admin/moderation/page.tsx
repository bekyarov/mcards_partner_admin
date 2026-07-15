import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { Button } from "@/components/ui/button";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";

export default function GroupModerationPage() {
  const network = getNetwork();
  const items = ["Landing copy review", "Distributor profile update", "Cardholder import warning"];

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Moderation"
      title="Review queue"
      description="Approve or reject distributor-submitted content before it goes live across the network."
    >
      <AdminSection title="Pending review" description="Prototype moderation items.">
        <div className="divide-y">
          {items.map((item, index) => (
            <div key={item} className="grid gap-2 p-4 md:grid-cols-[minmax(0,1fr)_160px] md:items-center">
              <div>
                <p className="font-medium">{item}</p>
                <p className="mt-1 text-sm text-zinc-500">Submitted by Distributor {index + 1} for network review.</p>
              </div>
              <div className="flex gap-2 md:justify-end">
                <Button variant="outline">Reject</Button>
                <Button variant="outline">Approve</Button>
              </div>
            </div>
          ))}
        </div>
      </AdminSection>
    </AdminFrame>
  );
}
