import Link from "next/link";
import { notFound } from "next/navigation";
import { PrototypePhoneAppPreview } from "@/components/v2/app-preview/prototype-phone-app-preview";
import { V2Shell } from "@/components/v2/shared/v2-shell";
import { v2Routes } from "@/lib/v2/routes";
import {
  getDistributorBySlug,
  getPrototypeStateForDistributor,
  getTransactionsForDistributor,
} from "@/lib/v2/service";

export default async function DistributorAppPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  const transactions = getTransactionsForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return (
    <V2Shell scope={distributor.name} role="cardholder">
      <main className="mx-auto grid max-w-7xl gap-8 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_430px]">
        <div>
          <p className="text-sm font-medium text-teal-700">mCards App / Distributor App</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-normal">{distributor.name} app preview</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Single-distributor app mode pulls card design, branding, and activity from the distributor setup.
          </p>
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            <Link href={v2Routes.distributorLanding(distributor.slug)} className="rounded-md border bg-white p-4 text-sm font-medium hover:bg-zinc-50">
              Public landing
            </Link>
            <Link href={v2Routes.distributorPromote(distributor.slug)} className="rounded-md border bg-white p-4 text-sm font-medium hover:bg-zinc-50">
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
    </V2Shell>
  );
}
