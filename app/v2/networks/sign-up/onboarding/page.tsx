import { DistributorWizard } from "@/components/v2/admin/distributor-wizard";
import { V2Shell } from "@/components/v2/shared/v2-shell";

export default function SelfServeOnboardingPage() {
  return (
    <V2Shell scope="Self-serve onboarding" role="prospect">
      <main className="mx-auto max-w-7xl px-4 py-6">
        <p className="text-sm font-medium text-teal-700">Path A — Self-serve</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-normal">Build your card network</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          This reuses the distributor wizard model, with owner-friendly copy and a launch/pending-review finish.
        </p>
        <div className="mt-6">
          <DistributorWizard />
        </div>
      </main>
    </V2Shell>
  );
}
