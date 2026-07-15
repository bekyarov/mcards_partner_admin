import { notFound } from "next/navigation";
import { Bell, Mail, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getCardholdersForDistributor, getDistributorBySlug } from "@/lib/network-builder/service";

export default async function DistributorMessagesPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);
  const cardholders = getCardholdersForDistributor(distributor.id);

  const templates = [
    { title: profile.type === "church" ? "Thank you for your gift" : "Welcome to the card program", channel: "Email + app", status: "Active" },
    { title: profile.type === "sports_team" ? "Game-day reward is ready" : "Your reward is ready", channel: "Push", status: "Draft" },
    { title: `${capitalize(profile.memberSingular)} update`, channel: "Email", status: "Draft" },
  ];

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow={profile.engagementSectionLabel}
      title={profile.messagesLabel}
      description={`Send operational and promotional messages to ${profile.memberPlural} across email, push, and app inbox surfaces.`}
      actions={<Button><MessageSquare className="size-4" />New message</Button>}
    >
      <section className="grid gap-4 md:grid-cols-3">
        <Metric icon={MessageSquare} label="Templates" value={String(templates.length)} />
        <Metric icon={Mail} label={`Reachable ${profile.memberPlural}`} value={String(cardholders.length)} />
        <Metric icon={Bell} label="App alerts" value="Enabled" />
      </section>

      <AdminSection title="Message templates" description={`Use messages to interact with ${profile.memberPlural} without leaving the distributor admin.`} className="mt-6">
        <div className="grid gap-3 p-4">
          {templates.map((template) => (
            <div key={template.title} className="grid gap-3 rounded-md border border-zinc-200 bg-zinc-50/60 p-4 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <p className="font-medium">{template.title}</p>
                <p className="mt-1 text-sm text-zinc-500">{template.channel}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm font-medium">{template.status}</span>
                <Button variant="outline" size="sm"><Send className="size-4" />Send test</Button>
              </div>
            </div>
          ))}
        </div>
      </AdminSection>
    </AdminFrame>
  );
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function Metric({ icon: Icon, label, value }: { icon: typeof MessageSquare; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/70">
      <Icon className="size-5 text-teal-700" />
      <p className="mt-4 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-sm text-zinc-500">{label}</p>
    </div>
  );
}
