"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Building2,
  ChevronDown,
  Clock3,
  Mail,
  MoreHorizontal,
  Search,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type MembershipStatus = "active" | "pending" | "expired" | "revoked";
type ManagementScope = "partner" | "distributor";
type DistributorAccessScope = "all_governed" | "selected_distributors" | "none";

type Person = {
  id: string;
  name?: string;
  email: string;
  role: string;
  status: MembershipStatus;
  joinedAt?: string;
  invitedAt?: string;
  lastActive?: string;
  accessNote?: string;
  distributorScope?: DistributorAccessScope;
  distributorIds?: string[];
};

const governedDistributors = [
  { id: "harbor-coffee", name: "Harbor Coffee", status: "Active" },
  { id: "northside-academy", name: "Northside Academy", status: "Active" },
  { id: "city-sports-club", name: "City Sports Club", status: "Active" },
  { id: "hope-forward", name: "Hope Forward Foundation", status: "Active" },
  { id: "grand-hotel", name: "The Grand Hotel", status: "Active" },
  { id: "riverside-church", name: "Riverside Church", status: "Active" },
  { id: "aurora-members", name: "Aurora Members Club", status: "Active" },
  { id: "theo-james", name: "Theo James", status: "Active" },
];

const roleOptions = {
  partner: [
    { value: "partner_owner", label: "Partner owner", description: "Full access, including security and ownership." },
    { value: "partner_admin", label: "Partner admin", description: "Manages operations, users, and governed distributors." },
    { value: "partner_operator", label: "Partner operator", description: "Handles onboarding, invitations, and member support." },
    { value: "partner_analyst", label: "Partner analyst", description: "Read-only analytics, transactions, and audit history." },
  ],
  distributor: [
    { value: "distributor_owner", label: "Distributor owner", description: "Full control, including team membership." },
    { value: "distributor_admin", label: "Distributor admin", description: "Manages program configuration and operations." },
    { value: "distributor_operator", label: "Distributor operator", description: "Supports members and routine operations." },
    { value: "distributor_marketer", label: "Distributor marketer", description: "Manages campaigns, perks, messages, and content." },
    { value: "distributor_analyst", label: "Distributor analyst", description: "Read-only analytics, activity, and history." },
  ],
} as const;

const seededPeople: Record<ManagementScope, Person[]> = {
  partner: [
    { id: "p-1", name: "Ari Santos", email: "ari@mcards.example", role: "partner_owner", status: "active", joinedAt: "May 12, 2025", lastActive: "Now", distributorScope: "all_governed" },
    { id: "p-2", name: "Lena Moore", email: "lena@mcards.example", role: "partner_admin", status: "active", joinedAt: "Jan 8, 2026", lastActive: "2 hours ago", distributorScope: "all_governed" },
    { id: "p-3", name: "Noah Williams", email: "noah@mcards.example", role: "partner_analyst", status: "active", joinedAt: "Mar 21, 2026", lastActive: "Yesterday", distributorScope: "selected_distributors", distributorIds: ["harbor-coffee", "northside-academy"] },
    { id: "p-4", email: "maya@mcards.example", role: "partner_operator", status: "pending", invitedAt: "Jul 14, 2026", accessNote: "Expires Jul 21, 2026", distributorScope: "selected_distributors", distributorIds: ["city-sports-club", "hope-forward"] },
    { id: "p-5", email: "sam@mcards.example", role: "partner_analyst", status: "expired", invitedAt: "Jun 28, 2026", accessNote: "Expired Jul 5, 2026", distributorScope: "none", distributorIds: [] },
  ],
  distributor: [
    { id: "d-1", name: "Jamie Chen", email: "owner@harborcoffee.example", role: "distributor_owner", status: "active", joinedAt: "Feb 2, 2026", lastActive: "18 minutes ago", accessNote: "Direct distributor membership" },
    { id: "d-2", name: "Tessa Brown", email: "tessa@harborcoffee.example", role: "distributor_admin", status: "active", joinedAt: "Apr 18, 2026", lastActive: "Monday", accessNote: "Direct distributor membership" },
    { id: "d-3", name: "Omar Haddad", email: "omar@harborcoffee.example", role: "distributor_marketer", status: "active", joinedAt: "Jun 7, 2026", lastActive: "Jul 12", accessNote: "Direct distributor membership" },
    { id: "d-4", email: "operations@harborcoffee.example", role: "distributor_operator", status: "pending", invitedAt: "Jul 15, 2026", accessNote: "Expires Jul 22, 2026" },
  ],
};

export function OrganizationUserManagement({ scope, organizationName }: { scope: ManagementScope; organizationName: string }) {
  const [people, setPeople] = useState<Person[]>(() => seededPeople[scope]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "invited">("all");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>(scope === "partner" ? "partner_operator" : "distributor_operator");
  const [message, setMessage] = useState("");
  const [distributorScope, setDistributorScope] = useState<DistributorAccessScope>(scope === "partner" ? "selected_distributors" : "none");
  const [selectedDistributorIds, setSelectedDistributorIds] = useState<string[]>(["harbor-coffee"]);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);

  const filteredPeople = useMemo(() => {
    const term = query.trim().toLowerCase();
    return people.filter((person) => {
      const matchesSearch = !term || [person.name, person.email, roleLabel(scope, person.role)].join(" ").toLowerCase().includes(term);
      const matchesFilter = filter === "all" || (filter === "active" ? person.status === "active" : person.status !== "active");
      return matchesSearch && matchesFilter;
    });
  }, [filter, people, query, scope]);

  const activeCount = people.filter((person) => person.status === "active").length;
  const pendingCount = people.filter((person) => person.status === "pending").length;

  function sendInvitation() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (people.some((person) => person.email.toLowerCase() === normalizedEmail && person.status !== "revoked")) {
      toast.error("This person already has access or a pending invitation.");
      return;
    }
    if (scope === "partner" && normalizedScope(role, distributorScope) === "selected_distributors" && selectedDistributorIds.length === 0) {
      toast.error("Select at least one distributor or choose another access scope.");
      return;
    }

    setPeople((current) => [
      ...current,
      {
        id: `invite-${Date.now()}`,
        email: normalizedEmail,
        role,
        status: "pending",
        invitedAt: "Jul 15, 2026",
        accessNote: "Expires Jul 22, 2026",
        distributorScope: scope === "partner" ? normalizedScope(role, distributorScope) : undefined,
        distributorIds: scope === "partner" && normalizedScope(role, distributorScope) === "selected_distributors" ? selectedDistributorIds : undefined,
      },
    ]);
    setInviteOpen(false);
    setEmail("");
    setMessage("");
    toast.success(`Invitation sent to ${normalizedEmail}`);
  }

  function updateStatus(id: string, status: MembershipStatus) {
    setPeople((current) => current.map((person) => (person.id === id ? { ...person, status } : person)));
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={UsersRound} label="Active members" value={activeCount.toString()} detail={`Direct access to ${organizationName}`} />
        <SummaryCard icon={Mail} label="Pending invites" value={pendingCount.toString()} detail="Invitations expire after 7 days" />
        <SummaryCard icon={ShieldCheck} label="Available roles" value={roleOptions[scope].length.toString()} detail={`${scope === "partner" ? "Partner" : "Distributor"}-scoped permission sets`} />
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/60">
        <div className="flex flex-col gap-4 border-b border-zinc-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-semibold text-zinc-950">People with access</h2>
            <p className="mt-1 text-sm text-zinc-500">Membership and invitation access for this organization.</p>
          </div>
          <InviteDialog
            scope={scope}
            organizationName={organizationName}
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            email={email}
            setEmail={setEmail}
            role={role}
            setRole={setRole}
            message={message}
            setMessage={setMessage}
            distributorScope={distributorScope}
            setDistributorScope={setDistributorScope}
            selectedDistributorIds={selectedDistributorIds}
            setSelectedDistributorIds={setSelectedDistributorIds}
            onSend={sendInvitation}
          />
        </div>

        <div className="flex flex-col gap-3 border-b border-zinc-200 bg-zinc-50/60 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, email, or role" className="bg-white pl-9" />
          </div>
          <div className="inline-flex w-fit rounded-md border border-zinc-200 bg-white p-1">
            {(["all", "active", "invited"] as const).map((value) => (
              <button key={value} type="button" onClick={() => setFilter(value)} className={cn("rounded px-3 py-1.5 text-xs font-medium capitalize", filter === value ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100")}>
                {value}
              </button>
            ))}
          </div>
        </div>

        {filteredPeople.length ? (
          <div className="divide-y divide-zinc-200">
            {filteredPeople.map((person) => (
              <MemberRow key={person.id} person={person} scope={scope} onEdit={() => setEditingPerson(person)} onStatusChange={(status) => updateStatus(person.id, status)} />
            ))}
          </div>
        ) : (
          <div className="grid place-items-center px-5 py-16 text-center">
            <Search className="size-6 text-zinc-400" />
            <p className="mt-3 font-medium">No people found</p>
            <p className="mt-1 text-sm text-zinc-500">Try another search or access filter.</p>
          </div>
        )}
      </section>

      {editingPerson ? (
        <EditMembershipDialog
          person={editingPerson}
          scope={scope}
          organizationName={organizationName}
          onOpenChange={(open) => { if (!open) setEditingPerson(null); }}
          onSave={(updates) => {
            setPeople((current) => current.map((person) => person.id === editingPerson.id ? { ...person, ...updates } : person));
            setEditingPerson(null);
            toast.success(`Access updated for ${editingPerson.name ?? editingPerson.email}`);
          }}
        />
      ) : null}

      <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-blue-700" />
        <div>
          <p className="font-medium">Access is scoped to the selected organization</p>
          <p className="mt-1 leading-6 text-blue-800">
            {scope === "partner"
              ? "Partner admins receive inherited access to distributors governed by this partner. That access ends if a distributor transfers to another partner."
              : "Team members receive direct access to this distributor. Their membership stays with the distributor if its governing partner changes."}
          </p>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, detail }: { icon: typeof UsersRound; label: string; value: string; detail: string }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50">
      <div className="flex items-center justify-between"><p className="text-sm font-medium text-zinc-600">{label}</p><Icon className="size-4 text-zinc-400" /></div>
      <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

function MemberRow({ person, scope, onEdit, onStatusChange }: { person: Person; scope: ManagementScope; onEdit: () => void; onStatusChange: (status: MembershipStatus) => void }) {
  const initials = person.name?.split(" ").map((part) => part[0]).join("").slice(0, 2) ?? person.email.slice(0, 2).toUpperCase();
  return (
    <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(180px,.8fr)_minmax(150px,.65fr)_40px] md:items-center">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-600">{initials}</div>
        <div className="min-w-0"><p className="truncate text-sm font-medium text-zinc-950">{person.name ?? person.email}</p><p className="truncate text-sm text-zinc-500">{person.name ? person.email : "Invitation not yet accepted"}</p></div>
      </div>
      <div><p className="text-sm font-medium text-zinc-800">{roleLabel(scope, person.role)}</p><p className="mt-0.5 text-xs text-zinc-500">{scope === "partner" ? scopeLabel(person) : person.accessNote}</p></div>
      <div><Status status={person.status} /><p className="mt-1 text-xs text-zinc-500">{person.status === "active" ? `Last active ${person.lastActive}` : `Invited ${person.invitedAt}`}</p></div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${person.email}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {person.status === "active" ? <><DropdownMenuItem onSelect={onEdit}>Edit role and scope</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-red-600" onSelect={() => onStatusChange("revoked")}>Remove access</DropdownMenuItem></> : null}
          {person.status === "pending" || person.status === "expired" ? <><DropdownMenuItem onSelect={() => { onStatusChange("pending"); toast.success(`Invitation resent to ${person.email}`); }}>Resend invitation</DropdownMenuItem><DropdownMenuItem className="text-red-600" onSelect={() => onStatusChange("revoked")}>Revoke invitation</DropdownMenuItem></> : null}
          {person.status === "revoked" ? <DropdownMenuItem onSelect={() => { onStatusChange("pending"); toast.success(`New invitation sent to ${person.email}`); }}>Invite again</DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Status({ status }: { status: MembershipStatus }) {
  const config = { active: { icon: Check, label: "Active", className: "bg-emerald-50 text-emerald-700" }, pending: { icon: Clock3, label: "Pending", className: "bg-amber-50 text-amber-700" }, expired: { icon: Clock3, label: "Expired", className: "bg-zinc-100 text-zinc-600" }, revoked: { icon: X, label: "Revoked", className: "bg-red-50 text-red-700" } }[status];
  const Icon = config.icon;
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium", config.className)}><Icon className="size-3" />{config.label}</span>;
}

function InviteDialog(props: { scope: ManagementScope; organizationName: string; open: boolean; onOpenChange: (open: boolean) => void; email: string; setEmail: (value: string) => void; role: string; setRole: (value: string) => void; message: string; setMessage: (value: string) => void; distributorScope: DistributorAccessScope; setDistributorScope: (value: DistributorAccessScope) => void; selectedDistributorIds: string[]; setSelectedDistributorIds: (value: string[]) => void; onSend: () => void }) {
  const selectedRole = roleOptions[props.scope].find((option) => option.value === props.role) ?? roleOptions[props.scope][0];
  const effectiveScope = normalizedScope(props.role, props.distributorScope);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogTrigger asChild><Button><UserPlus className="size-4" />Invite user</Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader><DialogTitle>Invite to {props.organizationName}</DialogTitle><DialogDescription>They’ll receive a secure, single-use invitation that expires in 7 days.</DialogDescription></DialogHeader>
        <div className="grid gap-5 py-2">
          <div className="grid gap-2"><Label htmlFor="invite-email">Email address</Label><Input id="invite-email" type="email" autoFocus value={props.email} onChange={(event) => props.setEmail(event.target.value)} placeholder="name@company.com" /></div>
          <div className="grid gap-2"><Label htmlFor="invite-role">Organization role</Label><div className="relative"><select id="invite-role" value={props.role} onChange={(event) => props.setRole(event.target.value)} className="h-10 w-full appearance-none rounded-md border border-zinc-300 bg-white px-3 pr-9 text-sm outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200">{roleOptions[props.scope].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" /></div><p className="text-xs leading-5 text-zinc-500">{selectedRole.description}</p></div>
          {props.scope === "partner" ? <DistributorScopePicker role={props.role} value={effectiveScope} onChange={props.setDistributorScope} selectedIds={props.selectedDistributorIds} onSelectedIdsChange={props.setSelectedDistributorIds} /> : null}
          <div className="grid gap-2"><Label htmlFor="invite-message">Personal message <span className="font-normal text-zinc-400">(optional)</span></Label><textarea id="invite-message" value={props.message} onChange={(event) => props.setMessage(event.target.value)} placeholder="Add context for the person you’re inviting…" rows={3} className="resize-none rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200" /></div>
          <EffectiveAccessSummary scope={props.scope} organizationName={props.organizationName} role={props.role} distributorScope={effectiveScope} selectedCount={props.selectedDistributorIds.length} />
        </div>
        <DialogFooter><Button variant="outline" onClick={() => props.onOpenChange(false)}>Cancel</Button><Button onClick={props.onSend} disabled={!props.email.trim() || (props.scope === "partner" && effectiveScope === "selected_distributors" && props.selectedDistributorIds.length === 0)}><Mail className="size-4" />Send invitation</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditMembershipDialog({ person, scope, organizationName, onOpenChange, onSave }: { person: Person; scope: ManagementScope; organizationName: string; onOpenChange: (open: boolean) => void; onSave: (updates: Partial<Person>) => void }) {
  const [role, setRole] = useState(person.role);
  const [distributorScope, setDistributorScope] = useState<DistributorAccessScope>(person.distributorScope ?? "none");
  const [selectedIds, setSelectedIds] = useState<string[]>(person.distributorIds ?? []);
  const effectiveScope = normalizedScope(role, distributorScope);
  const selectedRole = roleOptions[scope].find((option) => option.value === role) ?? roleOptions[scope][0];

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Edit access</DialogTitle>
          <DialogDescription>Update the role and effective access for {person.name ?? person.email}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 py-2">
          <div className="flex items-center gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
            <div className="grid size-9 place-items-center rounded-full bg-white text-xs font-semibold text-zinc-600 shadow-sm">{person.name?.split(" ").map((part) => part[0]).join("").slice(0, 2) ?? person.email.slice(0, 2).toUpperCase()}</div>
            <div><p className="text-sm font-medium">{person.name ?? person.email}</p><p className="text-xs text-zinc-500">{person.email}</p></div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-role">Organization role</Label>
            <div className="relative"><select id="edit-role" value={role} onChange={(event) => setRole(event.target.value)} className="h-10 w-full appearance-none rounded-md border border-zinc-300 bg-white px-3 pr-9 text-sm outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200">{roleOptions[scope].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" /></div>
            <p className="text-xs leading-5 text-zinc-500">{selectedRole.description}</p>
          </div>
          {scope === "partner" ? <DistributorScopePicker role={role} value={effectiveScope} onChange={setDistributorScope} selectedIds={selectedIds} onSelectedIdsChange={setSelectedIds} /> : null}
          <EffectiveAccessSummary scope={scope} organizationName={organizationName} role={role} distributorScope={effectiveScope} selectedCount={selectedIds.length} />
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={() => onSave({ role, distributorScope: scope === "partner" ? effectiveScope : undefined, distributorIds: scope === "partner" && effectiveScope === "selected_distributors" ? selectedIds : undefined })} disabled={scope === "partner" && effectiveScope === "selected_distributors" && selectedIds.length === 0}>Save access</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DistributorScopePicker({ role, value, onChange, selectedIds, onSelectedIdsChange }: { role: string; value: DistributorAccessScope; onChange: (value: DistributorAccessScope) => void; selectedIds: string[]; onSelectedIdsChange: (ids: string[]) => void }) {
  const ownerLocked = role === "partner_owner";
  return (
    <fieldset className="grid gap-3">
      <div><legend className="text-sm font-medium text-zinc-900">Distributor access</legend><p className="mt-1 text-xs text-zinc-500">Choose which governed distributors are within this membership’s scope.</p></div>
      <ScopeOption checked={value === "all_governed"} disabled={ownerLocked} title="All currently governed distributors" detail="Automatically includes new distributors and excludes transferred distributors." onSelect={() => onChange("all_governed")} />
      <ScopeOption checked={value === "selected_distributors"} disabled={ownerLocked} title="Selected distributors" detail="Access only the distributors explicitly assigned below." onSelect={() => onChange("selected_distributors")} />
      <ScopeOption checked={value === "none"} disabled={ownerLocked} title="Partner organization only" detail="No inherited access to distributor operations." onSelect={() => onChange("none")} />
      {ownerLocked ? <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">Partner owners must have access to all currently governed distributors.</p> : null}
      {value === "selected_distributors" && !ownerLocked ? (
        <div className="ml-6 overflow-hidden rounded-md border border-zinc-200">
          <div className="border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-600">{selectedIds.length} of {governedDistributors.length} selected</div>
          <div className="max-h-48 overflow-y-auto p-1">
            {governedDistributors.map((distributor) => {
              const checked = selectedIds.includes(distributor.id);
              return <label key={distributor.id} className="flex cursor-pointer items-center gap-3 rounded px-2.5 py-2 hover:bg-zinc-50"><input type="checkbox" checked={checked} onChange={() => onSelectedIdsChange(checked ? selectedIds.filter((id) => id !== distributor.id) : [...selectedIds, distributor.id])} className="size-4 accent-zinc-900" /><Building2 className="size-4 text-zinc-400" /><span className="flex-1 text-sm text-zinc-800">{distributor.name}</span><span className="text-xs text-emerald-700">{distributor.status}</span></label>;
            })}
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}

function ScopeOption({ checked, disabled, title, detail, onSelect }: { checked: boolean; disabled?: boolean; title: string; detail: string; onSelect: () => void }) {
  return <button type="button" disabled={disabled} onClick={onSelect} className={cn("flex gap-3 rounded-md border p-3 text-left transition-colors", checked ? "border-zinc-900 bg-zinc-50" : "border-zinc-200 hover:border-zinc-300", disabled && "cursor-not-allowed opacity-70")}><span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", checked ? "border-zinc-900" : "border-zinc-300")}>{checked ? <span className="size-2 rounded-full bg-zinc-900" /> : null}</span><span><span className="block text-sm font-medium text-zinc-900">{title}</span><span className="mt-0.5 block text-xs leading-5 text-zinc-500">{detail}</span></span></button>;
}

function EffectiveAccessSummary({ scope, organizationName, role, distributorScope, selectedCount }: { scope: ManagementScope; organizationName: string; role: string; distributorScope: DistributorAccessScope; selectedCount: number }) {
  let detail = "Direct distributor membership. Access remains with this distributor through a partner transfer.";
  if (scope === "partner") {
    detail = distributorScope === "all_governed" ? `Inherited access to all ${governedDistributors.length} currently governed distributors.` : distributorScope === "selected_distributors" ? `Inherited access to ${selectedCount} selected distributor${selectedCount === 1 ? "" : "s"}.` : "Partner-level access only; no distributor operations are included.";
  }
  return <div className="flex gap-3 rounded-md border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-900"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-blue-700" /><div><p className="font-medium">Effective access</p><p>{roleLabel(scope, role)} in {organizationName}. {detail}</p></div></div>;
}

function normalizedScope(role: string, requested: DistributorAccessScope): DistributorAccessScope {
  return role === "partner_owner" ? "all_governed" : requested;
}

function scopeLabel(person: Person) {
  if (person.distributorScope === "all_governed") return `All ${governedDistributors.length} governed distributors`;
  if (person.distributorScope === "selected_distributors") return `${person.distributorIds?.length ?? 0} selected distributors`;
  return "Partner organization only";
}

function roleLabel(scope: ManagementScope, role: string) {
  return roleOptions[scope].find((option) => option.value === role)?.label ?? role;
}
