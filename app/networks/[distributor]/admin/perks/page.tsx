import { notFound } from "next/navigation";
import { BadgePercent, Gift, Plus, Sparkles, Store, Trophy, WalletCards } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { CustomCurrencyManager } from "@/components/distributor/custom-currency-manager";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/network-builder/service";

type Merchant = {
  name: string;
  category: string;
};

type PerkCampaign = {
  title: string;
  detail: string;
  reward: string;
  status: "Live" | "Draft" | "Scheduled";
  audience: string;
  merchants: Merchant[];
};

type PerkSection = {
  title: string;
  description: string;
  icon: LucideIcon;
  campaigns: PerkCampaign[];
};

export default async function DistributorPerksPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);
  const state = getPrototypeStateForDistributor(distributor.id);
  if (!state) notFound();

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow={profile.engagementSectionLabel}
      title={profile.perksLabel}
      description={`Configure benefits ${profile.memberPlural} can discover and use through the app and public landing flow.`}
      actions={<Button><Plus className="size-4" />New benefit</Button>}
    >
      <section className="grid gap-4 md:grid-cols-3">
        <Metric icon={Gift} label="Active campaigns" value="5" />
        <Metric icon={WalletCards} label="Card product" value={state.card.name} />
        <Metric icon={Store} label="Eligible merchants" value="12" />
      </section>

      <div className="mt-6 space-y-5">
          {perkSections.map((section) => (
            <AdminSection
              key={section.title}
              title={section.title}
              description={section.description}
            >
              <div className="grid gap-4 p-4 xl:grid-cols-3">
                {section.campaigns.map((campaign) => (
                  <CampaignCard campaign={campaign} icon={section.icon} key={campaign.title} />
                ))}
                <article className="flex min-h-72 flex-col items-center justify-center rounded-md border border-dashed border-zinc-300 bg-zinc-50/60 p-5 text-center">
                  <section.icon className="size-6 text-teal-700" />
                  <h3 className="mt-4 font-semibold">Create {section.title.toLowerCase()} campaign</h3>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-zinc-500">
                    Choose reward rules, audience, dates, and the merchants where this campaign is eligible.
                  </p>
                  <Button className="mt-5" variant="outline">
                    <Plus className="size-4" />
                    New campaign
                  </Button>
                </article>
              </div>
              {section.title === "Points" ? (
                <div className="px-4 pb-4">
                  <CustomCurrencyManager distributorId={distributor.id} initialName={state.card.name} />
                </div>
              ) : null}
            </AdminSection>
          ))}
      </div>
    </AdminFrame>
  );
}

const perkSections: PerkSection[] = [
  {
    title: "Cashback",
    description: "Reward card spend with percentage or fixed cashback at selected merchants.",
    icon: BadgePercent,
    campaigns: [
      {
        title: "Match-day cashback",
        detail: "Give supporters cashback on food, merchandise, and transport purchases around home games.",
        reward: "5%",
        status: "Live",
        audience: "All active supporters",
        merchants: [
          { name: "River City Shop", category: "Merch" },
          { name: "Stadium Grill", category: "Food" },
          { name: "Metro Parking", category: "Travel" },
        ],
      },
      {
        title: "Away day travel boost",
        detail: "Increase cashback for travel partners during away fixture windows.",
        reward: "8%",
        status: "Scheduled",
        audience: "Season ticket holders",
        merchants: [
          { name: "CityRail", category: "Transit" },
          { name: "Club Coach", category: "Travel" },
        ],
      },
    ],
  },
  {
    title: "Loyalty",
    description: "Create visit, streak, and tier campaigns that encourage repeat engagement.",
    icon: Trophy,
    campaigns: [
      {
        title: "Three visits reward",
        detail: "Unlock a partner offer when a supporter completes three eligible merchant visits.",
        reward: "3 visits",
        status: "Live",
        audience: "App supporters",
        merchants: [
          { name: "Stadium Grill", category: "Food" },
          { name: "Supporter Zone Cafe", category: "Food" },
          { name: "River City Shop", category: "Merch" },
        ],
      },
      {
        title: "Supporter anniversary benefit",
        detail: "Celebrate membership milestones with a reusable partner benefit.",
        reward: "1 benefit",
        status: "Draft",
        audience: "12-month supporters",
        merchants: [
          { name: "Club Museum", category: "Experience" },
          { name: "River City Shop", category: "Merch" },
        ],
      },
    ],
  },
  {
    title: "Points",
    description: "Award points by spend, merchant category, or promotional moments.",
    icon: Sparkles,
    campaigns: [
      {
        title: "Double points weekend",
        detail: "Award extra points for card purchases during the home opening weekend.",
        reward: "2x",
        status: "Live",
        audience: "All supporters",
        merchants: [
          { name: "River City Shop", category: "Merch" },
          { name: "Ticket Office", category: "Tickets" },
          { name: "Supporter Zone Cafe", category: "Food" },
        ],
      },
      {
        title: "Youth academy support",
        detail: "Earn bonus points when purchases support academy partner locations.",
        reward: "+250",
        status: "Draft",
        audience: "Family accounts",
        merchants: [
          { name: "Academy Store", category: "Merch" },
          { name: "Training Ground Cafe", category: "Food" },
        ],
      },
    ],
  },
];

function Metric({ icon: Icon, label, value }: { icon: typeof Gift; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/70">
      <Icon className="size-5 text-teal-700" />
      <p className="mt-4 truncate text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-sm text-zinc-500">{label}</p>
    </div>
  );
}

function CampaignCard({ campaign, icon: Icon }: { campaign: PerkCampaign; icon: LucideIcon }) {
  return (
    <article className="rounded-md border border-zinc-200 bg-zinc-50/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <Icon className="size-5 text-teal-700" />
        <div className="flex items-center gap-2">
          <StatusPill status={campaign.status} />
          <span className="rounded-md bg-white px-3 py-1 text-sm font-semibold text-zinc-900">{campaign.reward}</span>
        </div>
      </div>
      <h2 className="mt-5 font-semibold">{campaign.title}</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-500">{campaign.detail}</p>
      <div className="mt-4 rounded-md border border-zinc-200 bg-white p-3">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">Eligible merchants</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {campaign.merchants.map((merchant) => (
            <span
              className="inline-flex min-h-7 items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700"
              key={`${campaign.title}-${merchant.name}`}
            >
              {merchant.name}
              <span className="ml-1 text-zinc-400">· {merchant.category}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 text-sm text-zinc-500">
        <span>{campaign.audience}</span>
        <span>{campaign.merchants.length} merchants</span>
      </div>
      <Button className="mt-5 w-full" variant="outline">Edit campaign</Button>
    </article>
  );
}

function StatusPill({ status }: { status: PerkCampaign["status"] }) {
  const className =
    status === "Live"
      ? "bg-emerald-50 text-emerald-700"
      : status === "Scheduled"
        ? "bg-blue-50 text-blue-700"
        : "bg-zinc-100 text-zinc-600";

  return <span className={`rounded-full px-2 py-1 text-xs font-medium ${className}`}>{status}</span>;
}
