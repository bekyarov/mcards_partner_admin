"use client";

import { useMemo, useState } from "react";
import { Edit2, ImageIcon, Plus, Search, Trash2, Upload, UserPlus } from "lucide-react";
import type { DistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CampaignStatus = "active" | "completed" | "draft";
type CampaignVisibility = "public" | "private";
type WorkspaceTab = "campaigns" | "audience";

type Campaign = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: CampaignStatus;
  visibility: CampaignVisibility;
  raised: number;
  goal: number;
  startsAt: string;
  endsAt: string;
};

type CampaignAudienceMember = {
  id: string;
  name: string;
  email: string;
  totalGiven: number;
  gifts: number;
  lastGift: string | null;
  recurring: boolean;
  status: "active" | "new" | "lapsed";
};

const defaultCampaigns: Campaign[] = [
  {
    id: "feed-atlanta",
    title: "Feed Atlanta Initiative",
    description:
      "Partnering with local food banks to serve 10,000 meals to families in need throughout the Greater Atlanta area this winter season.",
    category: "community",
    status: "active",
    visibility: "public",
    raised: 32750,
    goal: 50000,
    startsAt: "2025-10-01",
    endsAt: "2025-12-31",
  },
  {
    id: "guatemala",
    title: "Guatemala Mission Trip 2026",
    description: "Send 20 givers to Guatemala to build a school and provide medical care to underserved communities.",
    category: "missions",
    status: "completed",
    visibility: "public",
    raised: 45000,
    goal: 45000,
    startsAt: "2025-06-01",
    endsAt: "2025-09-30",
  },
  {
    id: "sanctuary",
    title: "New Sanctuary Expansion",
    description:
      "Growing our worship space to accommodate our growing congregation and serve our community with a new 800-seat sanctuary.",
    category: "building",
    status: "active",
    visibility: "public",
    raised: 187445,
    goal: 500000,
    startsAt: "2025-01-01",
    endsAt: "2026-06-30",
  },
  {
    id: "school",
    title: "Back to School Blessing",
    description: "Providing school supplies and backpacks for 500 children from low-income families in our community.",
    category: "benevolence",
    status: "active",
    visibility: "public",
    raised: 8250,
    goal: 15000,
    startsAt: "2026-07-01",
    endsAt: "2026-08-15",
  },
];

export function CampaignsManager({
  profile,
}: {
  distributorName: string;
  profile: DistributorVerticalProfile;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>(() => getInitialCampaigns(profile));
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("campaigns");
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const stats = useMemo(() => {
    const active = campaigns.filter((campaign) => campaign.status === "active").length;
    const raised = campaigns.reduce((sum, campaign) => sum + campaign.raised, 0);
    const goal = campaigns.reduce((sum, campaign) => sum + campaign.goal, 0);
    const averageFunded = goal > 0 ? Math.round((raised / goal) * 100) : 0;

    return { active, raised, averageFunded };
  }, [campaigns]);

  const startNewCampaign = () => {
    setEditingCampaign({
      id: `campaign-${Date.now()}`,
      title: "",
      description: "",
      category: profile.type === "church" ? "community" : "general",
      status: "draft",
      visibility: "public",
      raised: 0,
      goal: 10000,
      startsAt: "2026-01-01",
      endsAt: "2026-03-31",
    });
    setDialogOpen(true);
  };

  const editCampaign = (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setDialogOpen(true);
  };

  const saveCampaign = () => {
    if (!editingCampaign) return;

    setCampaigns((current) => {
      const exists = current.some((campaign) => campaign.id === editingCampaign.id);
      return exists
        ? current.map((campaign) => (campaign.id === editingCampaign.id ? editingCampaign : campaign))
        : [editingCampaign, ...current];
    });
    setDialogOpen(false);
    setEditingCampaign(null);
  };

  const deleteCampaign = (campaignId: string) => {
    setCampaigns((current) => current.filter((campaign) => campaign.id !== campaignId));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex w-fit rounded-lg border border-zinc-200 bg-white p-1 shadow-sm shadow-zinc-200/70">
          <TabButton active={activeTab === "campaigns"} onClick={() => setActiveTab("campaigns")}>
            Campaigns
          </TabButton>
          <TabButton active={activeTab === "audience"} onClick={() => setActiveTab("audience")}>
            {capitalize(profile.memberPlural)}
          </TabButton>
        </div>
        {activeTab === "campaigns" ? (
          <Button onClick={startNewCampaign}>
            <Plus className="size-4" />
            New Campaign
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline">
              <Upload className="size-4" />
              Bulk Upload
            </Button>
            <Button>
              <UserPlus className="size-4" />
              Add {capitalize(profile.memberSingular)}
            </Button>
          </div>
        )}
      </div>

      {activeTab === "campaigns" ? (
        <>
          <section className="grid gap-4 md:grid-cols-4">
            <StatCard label="Total" value={String(campaigns.length)} detail="campaigns" />
            <StatCard label="Active" value={String(stats.active)} detail="running now" />
            <StatCard label="Total Raised" value={formatCurrency(stats.raised)} detail="all campaigns" />
            <StatCard label="Avg Funded" value={`${stats.averageFunded}%`} detail="of goals" />
          </section>

          <section className="space-y-4">
            {campaigns.map((campaign) => (
              <CampaignCard
                campaign={campaign}
                key={campaign.id}
                onDelete={() => deleteCampaign(campaign.id)}
                onEdit={() => editCampaign(campaign)}
              />
            ))}
          </section>
        </>
      ) : (
        <CampaignAudiencePanel profile={profile} />
      )}

      <CampaignDialog
        campaign={editingCampaign}
        onCampaignChange={setEditingCampaign}
        onOpenChange={setDialogOpen}
        onSave={saveCampaign}
        open={dialogOpen}
      />
    </div>
  );
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      className={`h-9 rounded-md px-4 text-sm font-semibold transition ${
        active ? "bg-zinc-950 text-white shadow-sm" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-950"
      }`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function getInitialCampaigns(profile: DistributorVerticalProfile) {
  if (profile.type === "church") {
    return defaultCampaigns;
  }

  return [
    {
      id: "activation",
      title: "Welcome Card Activation",
      description: `Invite new ${profile.memberPlural} to activate their card and complete their first app action.`,
      category: "activation",
      status: "active" as const,
      visibility: "public" as const,
      raised: 8200,
      goal: 15000,
      startsAt: "2026-01-01",
      endsAt: "2026-03-31",
    },
    {
      id: "referral",
      title: `${capitalize(profile.memberSingular)} Referral Drive`,
      description: `Encourage engaged ${profile.memberPlural} to invite friends and unlock program rewards.`,
      category: "growth",
      status: "draft" as const,
      visibility: "public" as const,
      raised: 0,
      goal: 10000,
      startsAt: "2026-04-01",
      endsAt: "2026-05-15",
    },
  ];
}

function StatCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/70">
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-sm text-zinc-500">{detail}</p>
    </div>
  );
}

function CampaignCard({
  campaign,
  onDelete,
  onEdit,
}: {
  campaign: Campaign;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const funded = Math.min(100, Math.round((campaign.raised / campaign.goal) * 100));

  return (
    <article className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70">
      <div className="grid gap-4 md:grid-cols-[64px_minmax(0,1fr)_auto]">
        <div className="grid size-16 place-items-center rounded-md bg-zinc-100 text-zinc-400">
          <ImageIcon className="size-6" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-semibold">{campaign.title}</h3>
            <StatusPill status={campaign.status} />
            <span className="text-sm capitalize text-zinc-500">{campaign.category}</span>
            <span className="text-zinc-300">•</span>
            <span className="text-sm capitalize text-zinc-500">{campaign.visibility}</span>
          </div>
          <p className="mt-2 leading-6 text-zinc-600">{campaign.description}</p>
          <div className="mt-4 flex items-center justify-between gap-4 text-sm">
            <span className="font-semibold">{formatCurrency(campaign.raised)}</span>
            <span className="text-zinc-500">of {formatCurrency(campaign.goal)} goal · {funded}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-pink-100">
            <div className="h-full rounded-full bg-pink-600" style={{ width: `${funded}%` }} />
          </div>
          <p className="mt-3 text-sm text-zinc-500">
            Starts {formatDate(campaign.startsAt)} · Ends {formatDate(campaign.endsAt)}
          </p>
        </div>
        <div className="flex gap-2 md:justify-end">
          <Button aria-label={`Edit ${campaign.title}`} onClick={onEdit} size="icon" variant="ghost">
            <Edit2 className="size-4" />
          </Button>
          <Button aria-label={`Delete ${campaign.title}`} onClick={onDelete} size="icon" variant="ghost">
            <Trash2 className="size-4 text-red-500" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function CampaignAudiencePanel({ profile }: { profile: DistributorVerticalProfile }) {
  const [query, setQuery] = useState("");
  const members = useMemo(() => getAudienceMembers(profile), [profile]);
  const filteredMembers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return members;
    return members.filter((member) => [member.name, member.email, member.status].join(" ").toLowerCase().includes(term));
  }, [members, query]);
  const activeMembers = members.filter((member) => member.status === "active").length;
  const recurringMembers = members.filter((member) => member.recurring).length;
  const totalGiven = members.reduce((sum, member) => sum + member.totalGiven, 0);
  const memberLabel = capitalize(profile.memberPlural);
  const giftLabel = capitalize(profile.transactionPlural);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-4">
        <StatCard label={`Total ${memberLabel}`} value={String(members.length)} detail={profile.memberPlural} />
        <StatCard label="Active (90d)" value={String(activeMembers)} detail={`active ${profile.memberPlural}`} />
        <StatCard label="Recurring" value={String(recurringMembers)} detail={`recurring ${profile.memberPlural}`} />
        <StatCard label={`Total ${giftLabel}`} value={formatCurrency(totalGiven)} detail={`all ${profile.transactionPlural}`} />
      </section>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_190px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
          <Input
            className="h-11 bg-white pl-9 shadow-sm shadow-zinc-200/70"
            placeholder={`Search by name or email...`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Select defaultValue="all">
          <SelectTrigger className="h-11 bg-white shadow-sm shadow-zinc-200/70">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All {memberLabel}</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="recurring">Recurring</SelectItem>
            <SelectItem value="new">New</SelectItem>
          </SelectContent>
        </Select>
        <Select defaultValue="most-given">
          <SelectTrigger className="h-11 bg-white shadow-sm shadow-zinc-200/70">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="most-given">Sort: Most Given</SelectItem>
            <SelectItem value="recent">Sort: Recent</SelectItem>
            <SelectItem value="name">Sort: Name</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50/60 text-left text-zinc-600">
              <tr>
                <th className="px-5 py-3 font-medium">{capitalize(profile.memberSingular)}</th>
                <th className="px-5 py-3 font-medium">Total Given</th>
                <th className="px-5 py-3 font-medium">{giftLabel}</th>
                <th className="px-5 py-3 font-medium">Avg {capitalize(profile.transactionSingular)}</th>
                <th className="px-5 py-3 font-medium">Last {capitalize(profile.transactionSingular)}</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {filteredMembers.map((member) => (
                <tr key={member.id}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-8 place-items-center rounded-full bg-pink-100 text-sm font-semibold text-pink-600">
                        {member.name.slice(0, 1)}
                      </span>
                      <span>
                        <span className="block font-medium text-zinc-950">{member.name}</span>
                        <span className="block text-xs text-zinc-500">{member.email}</span>
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-4 font-semibold">{member.totalGiven > 0 ? formatCurrency(member.totalGiven) : "-"}</td>
                  <td className="px-5 py-4 text-zinc-600">{member.gifts}</td>
                  <td className="px-5 py-4 text-zinc-600">
                    {member.gifts > 0 ? formatCurrency(member.totalGiven / member.gifts) : "-"}
                  </td>
                  <td className="px-5 py-4 text-zinc-600">{member.lastGift ? formatDate(member.lastGift) : "Never"}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-2">
                      <AudienceStatusPill status={member.status} />
                      {member.recurring ? <span className="rounded-full bg-pink-50 px-2 py-1 text-xs font-medium text-pink-600">Recurring</span> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-zinc-200 px-5 py-3 text-sm text-zinc-500">
          Showing {filteredMembers.length} of {members.length} {profile.memberPlural}
        </p>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <SummaryCard title={`${capitalize(profile.memberSingular)} Health`}>
          <ProgressRow label={`Active ${memberLabel}`} value={activeMembers} total={members.length} tone="emerald" />
          <ProgressRow label={`Recurring ${memberLabel}`} value={recurringMembers} total={members.length} tone="pink" />
          <ProgressRow label={`Lapsed ${memberLabel}`} value={members.filter((member) => member.status === "lapsed").length} total={members.length} tone="zinc" />
        </SummaryCard>
        <SummaryCard title={`Top ${memberLabel}`}>
          <div className="space-y-2">
            {[...members]
              .sort((left, right) => right.totalGiven - left.totalGiven)
              .slice(0, 5)
              .map((member, index) => (
                <div className="flex items-center justify-between gap-3 text-sm" key={member.id}>
                  <span className="min-w-0 truncate">
                    <span className="mr-3 text-zinc-400">{index + 1}</span>
                    {member.name}
                  </span>
                  <span className="shrink-0 text-zinc-600">{formatCurrency(member.totalGiven)}</span>
                </div>
              ))}
          </div>
        </SummaryCard>
        <SummaryCard title={`${giftLabel} Frequency`}>
          <div className="space-y-2 text-sm">
            <FrequencyRow label={`10+ ${profile.transactionPlural}`} count={members.filter((member) => member.gifts >= 10).length} subject={profile.memberPlural} />
            <FrequencyRow label={`5-9 ${profile.transactionPlural}`} count={members.filter((member) => member.gifts >= 5 && member.gifts < 10).length} subject={profile.memberPlural} />
            <FrequencyRow label={`2-4 ${profile.transactionPlural}`} count={members.filter((member) => member.gifts >= 2 && member.gifts < 5).length} subject={profile.memberPlural} />
            <FrequencyRow label={`1 ${profile.transactionSingular}`} count={members.filter((member) => member.gifts === 1).length} subject={profile.memberPlural} />
            <FrequencyRow label={`No ${profile.transactionPlural}`} count={members.filter((member) => member.gifts === 0).length} subject={profile.memberPlural} />
          </div>
        </SummaryCard>
      </section>
    </div>
  );
}

function getAudienceMembers(profile: DistributorVerticalProfile): CampaignAudienceMember[] {
  if (profile.type === "church") {
    return [
      { id: "sarah", name: "Sarah Johnson", email: "sarah.johnson@email.com", totalGiven: 1250, gifts: 12, lastGift: "2026-06-26", recurring: true, status: "active" },
      { id: "maria", name: "Maria Garcia", email: "maria.g@email.com", totalGiven: 650, gifts: 3, lastGift: "2026-05-01", recurring: true, status: "active" },
      { id: "david", name: "David Williams", email: "david.w@email.com", totalGiven: 550, gifts: 4, lastGift: "2026-05-01", recurring: true, status: "active" },
      { id: "pastor", name: "Pastor Michael Thompson", email: "pastor@gracechurch.org", totalGiven: 0, gifts: 0, lastGift: null, recurring: false, status: "new" },
      { id: "finance", name: "Finance Admin", email: "finance@gracechurch.org", totalGiven: 0, gifts: 0, lastGift: null, recurring: false, status: "new" },
    ];
  }

  return [
    { id: "alex", name: "Alex Morgan", email: "alex@example.com", totalGiven: 840, gifts: 6, lastGift: "2026-06-18", recurring: true, status: "active" },
    { id: "jordan", name: "Jordan Lee", email: "jordan@example.com", totalGiven: 420, gifts: 3, lastGift: "2026-06-10", recurring: false, status: "active" },
    { id: "casey", name: "Casey Patel", email: "casey@example.com", totalGiven: 280, gifts: 2, lastGift: "2026-05-22", recurring: false, status: "active" },
    { id: "riley", name: "Riley Chen", email: "riley@example.com", totalGiven: 0, gifts: 0, lastGift: null, recurring: false, status: "new" },
    { id: "taylor", name: "Taylor Brooks", email: "taylor@example.com", totalGiven: 0, gifts: 0, lastGift: null, recurring: false, status: "new" },
  ];
}

function AudienceStatusPill({ status }: { status: CampaignAudienceMember["status"] }) {
  const className =
    status === "active"
      ? "bg-emerald-50 text-emerald-700"
      : status === "lapsed"
        ? "bg-amber-50 text-amber-700"
        : "bg-zinc-100 text-zinc-600";

  return <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${className}`}>{status}</span>;
}

function SummaryCard({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <article className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-4">{children}</div>
    </article>
  );
}

function ProgressRow({
  label,
  tone,
  total,
  value,
}: {
  label: string;
  tone: "emerald" | "pink" | "zinc";
  total: number;
  value: number;
}) {
  const percent = total > 0 ? Math.round((value / total) * 100) : 0;
  const barClassName = tone === "emerald" ? "bg-emerald-500" : tone === "pink" ? "bg-pink-600" : "bg-zinc-400";

  return (
    <div className="mb-3 last:mb-0">
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="text-zinc-600">{label}</span>
        <span className="font-medium">{value} / {total}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-100">
        <div className={`h-full rounded-full ${barClassName}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function FrequencyRow({ count, label, subject }: { count: number; label: string; subject: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-zinc-600">{label}</span>
      <span className="font-medium">{count} {subject}</span>
    </div>
  );
}

function CampaignDialog({
  campaign,
  onCampaignChange,
  onOpenChange,
  onSave,
  open,
}: {
  campaign: Campaign | null;
  onCampaignChange: (campaign: Campaign | null) => void;
  onOpenChange: (open: boolean) => void;
  onSave: () => void;
  open: boolean;
}) {
  if (!campaign) return null;

  const updateCampaign = (patch: Partial<Campaign>) => {
    onCampaignChange({ ...campaign, ...patch });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{campaign.title ? "Edit Campaign" : "New Campaign"}</DialogTitle>
        </DialogHeader>
        <div className="rounded-md bg-zinc-100 px-4 py-3 text-sm text-zinc-600">
          Current raised: <span className="font-semibold text-zinc-950">{formatCurrency(campaign.raised)}</span>
        </div>
        <div className="grid gap-4">
          <Field label="Campaign Title">
            <Input value={campaign.title} onChange={(event) => updateCampaign({ title: event.target.value })} />
          </Field>
          <Field label="Description">
            <textarea
              className="min-h-20 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              value={campaign.description}
              onChange={(event) => updateCampaign({ description: event.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Goal Amount ($)">
              <Input
                min={0}
                type="number"
                value={campaign.goal}
                onChange={(event) => updateCampaign({ goal: Number(event.target.value) })}
              />
            </Field>
            <Field label="Category">
              <Select value={campaign.category} onValueChange={(category) => updateCampaign({ category })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["community", "missions", "building", "benevolence", "activation", "growth", "general"].map((category) => (
                    <SelectItem key={category} value={category}>
                      {capitalize(category)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status">
              <Select value={campaign.status} onValueChange={(status) => updateCampaign({ status: status as CampaignStatus })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Visibility">
              <Select value={campaign.visibility} onValueChange={(visibility) => updateCampaign({ visibility: visibility as CampaignVisibility })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="public">Public</SelectItem>
                  <SelectItem value="private">Private</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start Date">
              <Input type="date" value={campaign.startsAt} onChange={(event) => updateCampaign({ startsAt: event.target.value })} />
            </Field>
            <Field label="End Date">
              <Input type="date" value={campaign.endsAt} onChange={(event) => updateCampaign({ endsAt: event.target.value })} />
            </Field>
          </div>
          <Button className="w-full bg-pink-600 text-white hover:bg-pink-700" onClick={onSave}>
            Save Changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function StatusPill({ status }: { status: CampaignStatus }) {
  const className =
    status === "active"
      ? "bg-emerald-50 text-emerald-700"
      : status === "completed"
        ? "bg-blue-50 text-blue-700"
        : "bg-zinc-100 text-zinc-600";

  return <span className={`rounded-md px-2 py-1 text-xs font-medium capitalize ${className}`}>{status}</span>;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    currency: "USD",
    maximumFractionDigits: 0,
    style: "currency",
  }).format(value);
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
