import { Activity, Building2, CreditCard, UsersRound } from "lucide-react";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { MetricTile } from "@/components/shared/metric-tile";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import {
  getApplications,
  getCardholders,
  getDistributors,
  getNetwork,
  getTransactions,
} from "@/lib/network-builder/service";

type ChartPoint = {
  label: string;
  value: number;
  detail?: string;
};

export default function GroupAnalyticsPage() {
  const network = getNetwork();
  const distributors = getDistributors();
  const cardholders = getCardholders();
  const applications = getApplications();
  const transactions = getTransactions();

  const activeCardholders = cardholders.filter((cardholder) => cardholder.status === "active");
  const openApplications = applications.filter((application) => application.status === "new" || application.status === "reviewing");
  const transactionVolume = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const averageTransaction = transactions.length > 0 ? transactionVolume / transactions.length : 0;

  const distributorGrowth = buildMonthlyCumulativeSeries(
    distributors.map((distributor) => distributor.createdAt),
  );
  const cardholderAcquisition = buildMonthlyCountSeries(
    cardholders.map((cardholder) => cardholder.cardIssuedAt).filter(Boolean) as string[],
  );
  const transactionVolumeSeries = buildDailyAmountSeries(transactions);
  const statusMix = buildStatusMix(distributors);

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Analytics"
      title="Network reporting"
      description="High-level performance and growth reporting across the partner network."
    >
      <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Distributors" value={String(distributors.length)} detail={`${statusMix.active ?? 0} active · ${statusMix.provisioned ?? 0} provisioned`} icon={Building2} tone="slate" />
        <MetricTile label="Cardholders" value={String(activeCardholders.length)} detail={`${cardholders.length} total records`} icon={UsersRound} tone="blue" />
        <MetricTile label="Volume" value={formatCurrency(transactionVolume)} detail={`${transactions.length} transactions · ${formatCurrency(averageTransaction)} avg`} icon={CreditCard} tone="teal" />
        <MetricTile label="Applications" value={String(openApplications.length)} detail={`${applications.length} total inbound`} icon={Activity} tone="amber" />
      </section>

      <AdminSection title="Network performance" description="Computed from the current distributor, cardholder, application, and transaction records." className="mt-6">
        <div className="grid gap-4 p-5 lg:grid-cols-3">
          <AnalyticsChart
            data={distributorGrowth}
            label="Distributor growth"
            summary={`${distributors.length} total`}
            tone="violet"
            valueFormatter={(value) => String(value)}
          />
          <AnalyticsChart
            data={cardholderAcquisition}
            label="Cardholder acquisition"
            summary={`${activeCardholders.length} active issued cards`}
            tone="blue"
            valueFormatter={(value) => String(value)}
          />
          <AnalyticsChart
            data={transactionVolumeSeries}
            label="Transaction volume"
            summary={formatCurrency(transactionVolume)}
            tone="teal"
            valueFormatter={formatCurrency}
          />
        </div>
      </AdminSection>

      <section className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <AdminSection title="Distributor status mix" description="Operational stage by distributor.">
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            {Object.entries(statusMix).map(([status, count]) => (
              <div key={status} className={`rounded-md border p-3 ${statusTone(status).surface}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium capitalize text-zinc-700">{status.replace("_", " ")}</p>
                  <p className="text-lg font-semibold text-zinc-950">{count}</p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className={`h-full rounded-full ${statusTone(status).bar}`}
                    style={{ width: `${Math.max(8, (count / distributors.length) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </AdminSection>

        <AdminSection title="Top volume" description="Fixture transaction leaders.">
          <div className="divide-y divide-zinc-200">
            {buildDistributorVolume(distributors, transactions).map((item, index) => (
              <div key={item.label} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3"><span className={`size-2.5 shrink-0 rounded-full ${volumeRankColors[index] ?? "bg-zinc-400"}`} /><p className="truncate text-sm font-medium text-zinc-800">{item.label}</p></div>
                <p className="text-sm font-semibold text-teal-700">{formatCurrency(item.value)}</p>
              </div>
            ))}
          </div>
        </AdminSection>
      </section>
    </AdminFrame>
  );
}

function AnalyticsChart({
  data,
  label,
  summary,
  tone,
  valueFormatter,
}: {
  data: ChartPoint[];
  label: string;
  summary: string;
  tone: "violet" | "blue" | "teal";
  valueFormatter: (value: number) => string;
}) {
  const max = Math.max(...data.map((point) => point.value), 1);
  const colors = chartTones[tone];

  return (
    <div className={`rounded-md border p-4 ${colors.surface}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-950"><span className={`size-2 rounded-full ${colors.dot}`} />{label}</p>
          <p className="mt-1 text-xs text-zinc-500">{summary}</p>
        </div>
        <p className="text-xs font-medium text-zinc-500">{data.at(-1)?.detail ?? data.at(-1)?.label}</p>
      </div>
      <div className="mt-5 flex h-36 items-end gap-2 border-b border-zinc-200 pb-2">
        {data.map((point) => (
          <div key={point.label} className="group flex min-w-0 flex-1 flex-col items-center gap-2">
            <div className="relative flex h-28 w-full items-end">
              <div
                className={`w-full rounded-t-md transition-all group-hover:brightness-90 ${colors.bar}`}
                style={{ height: `${Math.max(6, (point.value / max) * 100)}%` }}
                title={`${point.label}: ${valueFormatter(point.value)}`}
              />
            </div>
            <p className="w-full truncate text-center text-[11px] font-medium text-zinc-500">{point.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
        <span>Low 0</span>
        <span>High {valueFormatter(max)}</span>
      </div>
    </div>
  );
}

const chartTones = {
  violet: { surface: "border-zinc-200 bg-violet-50/30", bar: "bg-violet-600", dot: "bg-violet-600" },
  blue: { surface: "border-zinc-200 bg-blue-50/30", bar: "bg-blue-600", dot: "bg-blue-600" },
  teal: { surface: "border-zinc-200 bg-teal-50/30", bar: "bg-teal-600", dot: "bg-teal-600" },
};

const statusTones: Record<string, { surface: string; bar: string }> = {
  active: { surface: "border-zinc-200 bg-emerald-50/40", bar: "bg-emerald-500" },
  invited: { surface: "border-zinc-200 bg-blue-50/40", bar: "bg-blue-500" },
  pending_review: { surface: "border-zinc-200 bg-amber-50/50", bar: "bg-amber-500" },
  provisioned: { surface: "border-zinc-200 bg-violet-50/40", bar: "bg-violet-500" },
  draft: { surface: "border-zinc-200 bg-zinc-50", bar: "bg-zinc-500" },
  suspended: { surface: "border-zinc-200 bg-red-50/40", bar: "bg-red-500" },
};

const volumeRankColors = ["bg-teal-600", "bg-cyan-500", "bg-blue-500", "bg-violet-500", "bg-fuchsia-500"];

function statusTone(status: string) {
  return statusTones[status] ?? { surface: "border-zinc-200 bg-white", bar: "bg-zinc-600" };
}

function buildMonthlyCumulativeSeries(dates: string[]): ChartPoint[] {
  const months = getLastSixMonths();
  let runningTotal = 0;

  return months.map((month) => {
    runningTotal += dates.filter((date) => date.startsWith(month.id)).length;
    return {
      label: month.label,
      value: runningTotal,
      detail: month.label,
    };
  });
}

function buildMonthlyCountSeries(dates: string[]): ChartPoint[] {
  return getLastSixMonths().map((month) => ({
    label: month.label,
    value: dates.filter((date) => date.startsWith(month.id)).length,
    detail: month.label,
  }));
}

function buildDailyAmountSeries(transactions: { amount: number; createdAt: string }[]): ChartPoint[] {
  const days = [...new Set(transactions.map((transaction) => transaction.createdAt))]
    .sort()
    .slice(-6);

  return days.map((day) => ({
    label: formatDayLabel(day),
    value: transactions
      .filter((transaction) => transaction.createdAt === day)
      .reduce((sum, transaction) => sum + transaction.amount, 0),
    detail: formatDayLabel(day),
  }));
}

function buildStatusMix(distributors: { status: string }[]) {
  return distributors.reduce<Record<string, number>>((counts, distributor) => {
    counts[distributor.status] = (counts[distributor.status] ?? 0) + 1;
    return counts;
  }, {});
}

function buildDistributorVolume(
  distributors: { id: string; name: string }[],
  transactions: { distributorId: string; amount: number }[],
): ChartPoint[] {
  return distributors
    .map((distributor) => ({
      label: distributor.name,
      value: transactions
        .filter((transaction) => transaction.distributorId === distributor.id)
        .reduce((sum, transaction) => sum + transaction.amount, 0),
    }))
    .filter((item) => item.value > 0)
    .sort((first, second) => second.value - first.value)
    .slice(0, 5);
}

function getLastSixMonths() {
  return [
    { id: "2026-01", label: "Jan" },
    { id: "2026-02", label: "Feb" },
    { id: "2026-03", label: "Mar" },
    { id: "2026-04", label: "Apr" },
    { id: "2026-05", label: "May" },
    { id: "2026-06", label: "Jun" },
  ];
}

function formatCurrency(value: number) {
  if (value >= 1000) return `$${Math.round(value / 1000)}k`;
  return `$${Math.round(value).toLocaleString()}`;
}

function formatDayLabel(value: string) {
  const [, month, day] = value.split("-");
  return `${month}/${day}`;
}
