import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ChevronRight, Clock3, LockKeyhole, ShieldCheck } from "lucide-react";
import { AdminFrame } from "@/components/admin/admin-frame";
import { DistributorDetailTabs } from "@/components/admin/distributor-detail-tabs";
import { CardPreview } from "@/components/shared/card-preview";
import { Button } from "@/components/ui/button";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { createPrototypeDistributor, normalizeDistributorSlug } from "@/lib/network-builder/prototype-created-distributors";
import { routes } from "@/lib/network-builder/routes";
import { getApplicationById, getNetwork } from "@/lib/network-builder/service";

export default async function ApplicationDetailPage({ params }: { params: Promise<{ application: string }> }) {
  const { application: id } = await params;
  const application = getApplicationById(id);
  if (!application) notFound();

  const network = getNetwork();
  const slug = normalizeDistributorSlug(application.company);
  const preview = createPrototypeDistributor({ slug, name: application.company, type: application.desiredType });
  const reviewing = application.status === "reviewing" || application.status === "approved";

  return <AdminFrame
    actions={<><ApplicationStatus reviewing={reviewing} /><Button><CheckCircle2 className="size-4" />Approve distributor</Button></>}
    breadcrumbs={<nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-zinc-500"><Link className="hover:text-zinc-950" href={routes.distributors}>Distributors</Link><ChevronRight className="size-3.5" /><span className="text-zinc-700">{application.company}</span></nav>}
    description={`/${slug} · ${application.desiredType}. Review the application and proposed card program before launch.`}
    navItems={partnerAdminNav()}
    preferProvidedTitle
    role="partner_admin"
    scope={network.name}
    title={application.company}
  >
    <ApplicationOverview company={application.company} card={preview.state.card} />
    <div className="mt-8">
      <DistributorDetailTabs panels={{
        transactions: <LockedPanel title="Transactions unlock after launch" description="Transaction activity will appear here once the distributor is approved and its card program is live." />,
        cardholders: <LockedPanel title="Cardholders unlock after launch" description="Cardholder records and invitations become available after approval and provisioning." />,
        benefits: <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]"><section className="rounded-lg border bg-white p-5"><h2 className="font-semibold">Proposed card benefits</h2><p className="mt-1 text-sm text-zinc-500">These terms will carry into the launched distributor profile.</p><dl className="mt-6 grid gap-4"><ProfileField label="Expiry and renewal" value={preview.state.card.terms.expiry} /><ProfileField label="Redemption" value={preview.state.card.terms.redemption} /><ProfileField label="Additional terms" value={preview.state.card.terms.notes} /></dl></section><section className="rounded-lg border bg-white p-5"><h2 className="font-semibold">Proposed capabilities</h2><div className="mt-5 grid gap-3">{preview.state.features.map((feature) => <div className="flex items-start gap-3 rounded-md border p-3" key={feature.key}><ShieldCheck className={`mt-0.5 size-4 ${feature.entitled ? "text-emerald-700" : "text-zinc-300"}`} /><div><p className="text-sm font-medium">{feature.label}</p><p className="mt-1 text-sm text-zinc-500">{feature.description}</p></div></div>)}</div></section></div>,
        configuration: <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]"><section className="rounded-lg border bg-white p-4"><h2 className="font-semibold">Proposed card setup</h2><div className="mt-4"><CardPreview card={preview.state.card} /></div></section><div className="space-y-4"><section className="rounded-lg border bg-white p-5"><div className="flex items-start justify-between gap-4"><div><h2 className="font-semibold">Distributor profile</h2><p className="mt-1 text-sm text-zinc-500">This profile continues through approval and provisioning.</p></div><ApplicationStatus reviewing={reviewing} /></div><dl className="mt-5 grid gap-4 sm:grid-cols-2"><ProfileField label="Organization" value={application.company} /><ProfileField label="Primary contact" value={application.contact} /><ProfileField label="Distributor type" value={application.desiredType.replace("_", " ")} capitalize /><ProfileField label="Submitted" value={application.submittedAt} /></dl></section><LockedPanel compact title="Launch configuration unavailable" description="Approval will unlock owner invitations, public surfaces, wallet settings, and distributor administration." /></div></div>,
      }} />
    </div>
  </AdminFrame>;
}

function ApplicationOverview({ company, card }: { company: string; card: ReturnType<typeof createPrototypeDistributor>["state"]["card"] }) {
  return <section className="relative grid min-h-[430px] place-items-center overflow-hidden rounded-xl border border-zinc-200 bg-[radial-gradient(circle_at_72%_32%,#ffffff_0%,#f4f4f5_48%,#e4e4e7_100%)] p-8"><div className="absolute -bottom-5 -left-8 w-[320px] rotate-[-3deg] opacity-60 shadow-2xl"><CardPreview card={card} /></div><div className="relative z-10 max-w-lg rounded-xl border border-zinc-200 bg-white/90 p-8 text-center shadow-xl backdrop-blur"><span className="mx-auto grid size-12 place-items-center rounded-full bg-zinc-950 text-white"><LockKeyhole className="size-5" /></span><p className="mt-5 text-xs font-semibold uppercase tracking-[.14em] text-zinc-500">Application preview</p><h2 className="mt-2 text-2xl font-semibold">{company} is awaiting launch</h2><p className="mt-3 text-sm leading-6 text-zinc-600">Approve this application to publish its site, open the cardholder app, and enable distributor administration.</p></div></section>;
}

function LockedPanel({ compact = false, description, title }: { compact?: boolean; description: string; title: string }) {
  return <section className={`grid place-items-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50/70 text-center ${compact ? "min-h-36 p-6" : "min-h-72 p-10"}`}><div className="max-w-md"><LockKeyhole className="mx-auto size-6 text-zinc-400" /><h2 className="mt-4 font-semibold">{title}</h2><p className="mt-2 text-sm leading-6 text-zinc-500">{description}</p></div></section>;
}

function ApplicationStatus({ reviewing }: { reviewing: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${reviewing ? "border-sky-200 bg-sky-50 text-sky-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}><Clock3 className="size-3.5" />{reviewing ? "reviewing" : "application"}</span>;
}

function ProfileField({ capitalize = false, label, value }: { capitalize?: boolean; label: string; value: string }) {
  return <div className="rounded-md border border-zinc-200 bg-zinc-50/60 p-3"><dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</dt><dd className={`mt-2 text-sm font-medium ${capitalize ? "capitalize" : ""}`}>{value}</dd></div>;
}
