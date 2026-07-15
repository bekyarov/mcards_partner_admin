import { DistributorWizard } from "@/components/admin/distributor-wizard";
import { AppShell } from "@/components/shared/app-shell";

export default function SelfServeOnboardingPage() {
  return (
    <AppShell scope="Self-serve onboarding" role="prospect">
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
    </AppShell>
  );
}
