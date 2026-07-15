import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";

export default function GroupUsersPage() {
  const network = getNetwork();
  const users = [
    { name: "Ari Santos", email: "ari@mcards.example", role: "Partner Admin" },
    { name: "Lena Moore", email: "lena@mcards.example", role: "Network Staff" },
  ];

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="User Management"
      title="Portal users"
      description="Invite partner admins and network staff, assign roles, and revoke access."
    >
      <AdminSection title="Users" description="Prototype access list.">
        <div className="divide-y">
          {users.map((user) => (
            <div key={user.email} className="grid gap-1 p-4 md:grid-cols-[minmax(0,1fr)_180px]">
              <div>
                <p className="font-medium">{user.name}</p>
                <p className="text-sm text-zinc-500">{user.email}</p>
              </div>
              <p className="text-sm font-medium text-zinc-700">{user.role}</p>
            </div>
          ))}
        </div>
      </AdminSection>
    </AdminFrame>
  );
}
