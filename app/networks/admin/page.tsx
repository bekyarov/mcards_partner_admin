import Link from "next/link";
import { Activity, Building2, Clock, CreditCard, ExternalLink, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { MetricTile } from "@/components/shared/metric-tile";
import { StatusBadge } from "@/components/shared/status-badge";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";
import { getApplications, getDistributors, getNetwork } from "@/lib/network-builder/service";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { loadPartnerOrganizationManagement } from "@/modules/organizations";

export default async function PartnerAdminPage() {
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace("partner");
    if (!selectedWorkspace) return null;
    const model = await loadPartnerOrganizationManagement(db, {
      userId: session.user.id,
      partnerOrganizationId: selectedWorkspace.organizationId,
      requestId: crypto.randomUUID(),
    });
    const active = model.distributors.filter(({ status }) => status === "active");
    const suspended = model.distributors.filter(({ status }) => status === "suspended");
    return (
      <AdminFrame
        scope={model.partner.name}
        role="partner_admin"
        navItems={partnerAdminNav()}
        title="Dashboard"
        description="Live organization and governance status for this Partner workspace."
        actions={model.permissions.canProvision ? (
          <Button asChild><Link href={routes.newDistributor}><Plus className="size-4" />New Distributor</Link></Button>
        ) : null}
      >
        <section className="grid gap-3 md:grid-cols-3">
          <MetricTile label="Governed Distributors" value={String(model.distributors.length)} detail="Current governance relationships" icon={Building2} tone="teal" />
          <MetricTile label="Active" value={String(active.length)} detail="Available workspaces" icon={Activity} tone="blue" />
          <MetricTile label="Suspended" value={String(suspended.length)} detail="Access and operations paused" icon={Clock} tone="amber" />
        </section>
        <AdminSection className="mt-6" title="Distributor organizations" description="Current durable organization records.">
          <div className="divide-y">
            {model.distributors.slice(0, 8).map((distributor) => (
              <div className="flex items-center justify-between gap-4 px-4 py-3" key={distributor.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{distributor.name}</p>
                  <p className="text-xs text-zinc-500">{distributor.vertical || "Unspecified vertical"} · {distributor.defaultCurrency}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium capitalize text-zinc-700">
                    {distributor.status}
                  </span>
                  {distributor.status === "active" ? (
                    <Button asChild size="sm" variant="outline"><Link href={routes.distributorAdmin(distributor.id)}>Open</Link></Button>
                  ) : null}
                </div>
              </div>
            ))}
            {model.distributors.length === 0 ? <p className="p-8 text-center text-sm text-zinc-500">No governed Distributors yet.</p> : null}
          </div>
        </AdminSection>
      </AdminFrame>
    );
  }

  const network = getNetwork();
  const distributors = getDistributors();
  const applications = getApplications();
  const navItems = partnerAdminNav();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={navItems}
      title={navItems[0].label}
      description="Manage distributor onboarding, statuses, application review, and the public network experience from one operational workspace."
      actions={(
        <Button asChild>
          <Link href={routes.newDistributor}>
            <Plus className="size-4" />
            New distributor
          </Link>
        </Button>
      )}
    >
        <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <MetricTile label="Distributors" value={String(network.stats.distributors)} detail="Across all statuses" icon={Building2} tone="teal" />
          <MetricTile label="Cardholders" value={network.stats.activeCardholders.toLocaleString()} detail="Active issued cards" icon={CreditCard} tone="blue" />
          <MetricTile label="Monthly volume" value={`$${Math.round(network.stats.monthlyTransactions / 1000)}k`} detail="Tracked this month" icon={Activity} tone="slate" />
          <MetricTile label="Applications" value={String(network.stats.pendingApplications)} detail="Awaiting review" icon={Clock} tone="amber" />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <AdminSection
            title="Distributors"
            description="Status, owner, and launch links."
            actions={(
              <Button asChild variant="outline" size="sm">
                <Link href={routes.distributors}>View all</Link>
              </Button>
            )}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-white text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Distributor</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Owner</th>
                    <th className="px-4 py-3 font-medium">Links</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {distributors.map((distributor) => (
                    <tr key={distributor.id}>
                      <td className="px-4 py-3">
                        <Link href={routes.distributorDetail(distributor.slug)} className="font-medium hover:underline">
                          {distributor.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 capitalize text-zinc-600">{distributor.type}</td>
                      <td className="px-4 py-3"><StatusBadge status={distributor.status} /></td>
                      <td className="px-4 py-3 text-zinc-600">{distributor.ownerEmail}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <Link href={routes.distributorLanding(distributor.slug)} className="text-teal-700 hover:underline">Landing</Link>
                          <Link href={routes.distributorAdmin(distributor.slug)} className="text-teal-700 hover:underline">Admin</Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSection>

          <aside className="space-y-4">
            <div className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
              <div className="border-b border-zinc-200 bg-white px-4 py-3">
                <h2 className="font-semibold">B2B Applications</h2>
                <p className="mt-1 text-sm text-zinc-500">Recent inbound prospects.</p>
              </div>
              <div className="p-4">
              <div className="mt-4 space-y-3">
                {applications.map((application) => (
                  <div key={application.id} className="rounded-md border border-zinc-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{application.company}</p>
                        <p className="text-sm text-zinc-500">{application.contact} · {application.desiredType}</p>
                      </div>
                      <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">{application.status}</span>
                    </div>
                  </div>
                ))}
              </div>
              <Button asChild className="mt-4 w-full" variant="outline">
                <Link href={routes.distributors}>
                  Open distributor pipeline
                  <ExternalLink className="size-4" />
                </Link>
              </Button>
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
              <div className="border-b border-zinc-200 bg-white px-4 py-3">
                <h2 className="font-semibold">Network landing</h2>
              </div>
              <div className="p-4">
              <p className="mt-2 text-sm leading-6 text-zinc-600">{network.landing.title}</p>
              <Button asChild className="mt-4 w-full" variant="outline">
                <Link href={routes.networkLandingEditor}>Edit network landing</Link>
              </Button>
              </div>
            </div>
          </aside>
        </section>
    </AdminFrame>
  );
}
