import Link from "next/link";
import { notFound } from "next/navigation";
import { PrototypePhoneAppPreview } from "@/components/app-preview/prototype-phone-app-preview";
import { AppShell } from "@/components/shared/app-shell";
import { routes } from "@/lib/network-builder/routes";
import {
  getDistributorBySlug,
  getPrototypeStateForDistributor,
  getTransactionsForDistributor,
} from "@/lib/network-builder/service";

export default async function DistributorAppPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  const transactions = getTransactionsForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return (
    <AppShell scope={distributor.name} role="cardholder">
      <main className="mx-auto grid max-w-7xl gap-8 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_430px]">
        <div>
          <p className="text-sm font-medium text-teal-700">mCards App / Distributor App</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-normal">{distributor.name} app preview</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Single-distributor app mode pulls card design, branding, and activity from the distributor setup.
          </p>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <Link href={routes.distributorLanding(distributor.slug)} className="rounded-md border bg-white p-4 text-sm font-medium hover:bg-zinc-50">
              Public landing
            </Link>
            <Link href={routes.distributorPromote(distributor.slug)} className="rounded-md border bg-white p-4 text-sm font-medium hover:bg-zinc-50">
              Distributor promote page
            </Link>
          </div>
        </div>
        <PrototypePhoneAppPreview
          slug={distributor.slug}
          distributor={distributor}
          initialState={prototypeState}
          transactions={transactions}
        />
      </main>
    </AppShell>
  );
}
