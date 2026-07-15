import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Copy, QrCode, Send, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { CardPreview } from "@/components/shared/card-preview";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";
import { getCardForDistributor, getDistributorBySlug, getNetwork } from "@/lib/network-builder/service";

export default async function DistributorPromotePage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const network = getNetwork();
  const card = getCardForDistributor(distributor.id);
  if (!card) notFound();

  const publicUrl = routes.distributorLanding(distributor.slug);

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Launch / Promote"
      title={`Promote ${distributor.name}`}
      description="Share the cardholder sign-up link, track setup progress, and jump into customer-facing previews."
      actions={(
        <Button asChild variant="outline">
          <Link href={routes.partnerAdmin}>Back to {network.name}</Link>
        </Button>
      )}
    >
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-4">
            <AdminSection title="Share cardholder sign-up" className="p-4">
              <div className="mt-4 flex flex-col gap-3 rounded-md border bg-zinc-50 p-3 md:flex-row md:items-center md:justify-between">
                <code className="text-sm">{publicUrl}</code>
                <Button variant="outline" size="sm"><Copy className="size-4" />Copy</Button>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <Button variant="outline"><QrCode className="size-4" />QR code</Button>
                <Button variant="outline"><Share2 className="size-4" />Social share</Button>
                <Button><Send className="size-4" />Invite cardholders</Button>
              </div>
            </AdminSection>

            <AdminSection title="Setup checklist" className="p-4">
              <div className="mt-4 grid gap-3">
                {["Design configured", "Features selected", "Terms configured", "Landing published", "First cardholder invited"].map((item, index) => (
                  <div key={item} className="flex items-center gap-3 rounded-md border p-3 text-sm">
                    <CheckCircle2 className={`size-4 ${index < 4 ? "text-emerald-700" : "text-zinc-300"}`} />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </AdminSection>
          </div>

          <aside className="space-y-4">
            <div className="rounded-md border bg-white p-4">
              <h2 className="font-semibold">Card preview</h2>
              <div className="mt-4"><CardPreview card={card} /></div>
            </div>
            <div className="grid gap-3">
              <Button asChild variant="outline"><Link href={routes.distributorLanding(distributor.slug)}>Open public landing</Link></Button>
              <Button asChild variant="outline"><Link href={routes.distributorApp(distributor.slug)}>Open app preview</Link></Button>
            </div>
          </aside>
        </section>
    </AdminFrame>
  );
}
