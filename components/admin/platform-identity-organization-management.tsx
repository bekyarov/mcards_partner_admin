'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, KeyRound, MailPlus, ShieldCheck, UserRoundCog } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Organization = {
  id: string;
  type: 'partner' | 'distributor';
  name: string;
  slug: string | null;
  status: 'active' | 'suspended' | 'archived';
  timeZone: string;
  defaultCurrency: string;
};

type UserModel = {
  users: Array<{
    id: string;
    name: string | null;
    email: string;
    phone: string | null;
    emailVerified: boolean;
    identityStatus: 'active' | 'disabled' | 'archived';
    memberships: Array<{
      membershipId: string;
      organizationId: string;
      organizationName: string;
      organizationType: 'partner' | 'distributor';
      membershipStatus: string;
      roleName: string | null;
    }>;
  }>;
  invitationTargets: Array<{
    organizationId: string;
    organizationName: string;
    organizationType: 'partner' | 'distributor';
    roleTemplateId: string;
    roleKey: string;
    roleName: string;
  }>;
};

export function PlatformIdentityOrganizationManagement({
  organizations,
  model,
  distributorConnections,
}: {
  organizations: Organization[];
  model: UserModel;
  distributorConnections?: React.ReactNode;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [targetKey, setTargetKey] = useState(
    model.invitationTargets[0]
      ? `${model.invitationTargets[0].organizationId}:${model.invitationTargets[0].roleTemplateId}`
      : ''
  );
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const target = model.invitationTargets.find(
    (candidate) => `${candidate.organizationId}:${candidate.roleTemplateId}` === targetKey
  );
  const filteredUsers = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized
      ? model.users.filter((user) =>
          `${user.name ?? ''} ${user.email} ${user.memberships.map((membership) => membership.organizationName).join(' ')}`
            .toLowerCase()
            .includes(normalized)
        )
      : model.users;
  }, [model.users, query]);

  async function invite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target) return;
    setPending('invite');
    const response = await fetch('/api/v1/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify({
        email,
        organizationId: target.organizationId,
        organizationType: target.organizationType,
        roleTemplateId: target.roleTemplateId,
      }),
    });
    setPending(null);
    if (!response.ok) return toast.error('The invitation could not be created.');
    setEmail('');
    toast.success('Secure invitation created');
    router.refresh();
  }

  async function updateUser(
    userId: string,
    body: { identityStatus?: 'active' | 'disabled' | 'archived'; revokeSessions?: boolean }
  ) {
    setPending(userId);
    const response = await fetch(`/api/v1/users/${userId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    });
    setPending(null);
    if (!response.ok) return toast.error('The identity update was rejected. Transfer ownership first if this is the final owner.');
    toast.success(body.revokeSessions && !body.identityStatus ? 'Sessions revoked' : 'Identity updated');
    router.refresh();
  }

  async function archiveOrganization(organization: Organization) {
    if (!window.confirm(`Archive ${organization.name}? This retains history and cannot be undone.`)) return;
    setPending(organization.id);
    const response = await fetch(`/api/v1/organizations/${organization.id}`, {
      method: 'DELETE',
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Request-ID': crypto.randomUUID() },
    });
    setPending(null);
    if (!response.ok) return toast.error('Archive blocked. Governed Distributors must be archived or reassigned first.');
    toast.success(`${organization.name} archived`);
    router.refresh();
  }

  return (
    <div className="grid gap-8">
      <section className="grid gap-4 rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-teal-700">Platform operations</p>
            <h1 className="mt-1 text-2xl font-semibold">Organizations and identities</h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-600">Create tenants, invite users into scoped roles, revoke sessions, and apply reversible lifecycle controls.</p>
          </div>
          <Button asChild><Link href="/platform/organizations/new"><Building2 className="size-4" />Create Agency</Link></Button>
        </div>
      </section>

      {distributorConnections}

      <section className="grid gap-4 rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2"><MailPlus className="size-5 text-teal-700" /><h2 className="text-lg font-semibold">Create user access</h2></div>
        <p className="text-sm text-zinc-600">Creating a user sends an invitation. The recipient owns password creation and email verification.</p>
        <form className="grid gap-4 lg:grid-cols-[minmax(220px,1fr)_minmax(300px,1.4fr)_auto] lg:items-end" onSubmit={invite}>
          <div className="grid gap-2"><Label htmlFor="platform-user-email">Email</Label><Input id="platform-user-email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></div>
          <div className="grid gap-2"><Label htmlFor="platform-user-target">Organization and role</Label><select className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm" id="platform-user-target" required value={targetKey} onChange={(event) => setTargetKey(event.target.value)}>{model.invitationTargets.map((candidate) => <option key={`${candidate.organizationId}:${candidate.roleTemplateId}`} value={`${candidate.organizationId}:${candidate.roleTemplateId}`}>{candidate.organizationName} · {candidate.roleName}</option>)}</select></div>
          <Button disabled={pending === 'invite' || !target} type="submit">{pending === 'invite' ? 'Inviting…' : 'Invite user'}</Button>
        </form>
      </section>

      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="font-semibold">Organizations</h2><p className="text-sm text-zinc-500">{organizations.length} local tenants</p></div></div>
        <div className="divide-y">{organizations.map((organization) => <div className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.5fr)_140px_120px_auto] md:items-center" key={organization.id}><div><p className="font-medium">{organization.name}</p><p className="text-sm text-zinc-500">{organization.slug ?? 'Legacy slug pending'} · {organization.timeZone} · {organization.defaultCurrency}</p></div><span className="text-sm capitalize">{organization.type === 'partner' ? 'Agency' : organization.type}</span><LifecycleBadge status={organization.status} /><div className="flex justify-end gap-2">{organization.type === 'partner' && organization.status !== 'archived' ? <Button asChild size="sm" variant="outline"><Link href="/workspaces?portal=partner">Manage</Link></Button> : null}{organization.status !== 'archived' ? <Button disabled={pending === organization.id} onClick={() => void archiveOrganization(organization)} size="sm" variant="outline">Archive</Button> : null}</div></div>)}</div>
      </section>

      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="font-semibold">User identities</h2><p className="text-sm text-zinc-500">Global identity status and organization access</p></div><Input className="max-w-xs" placeholder="Search users or organizations" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="divide-y">{filteredUsers.map((user) => <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_120px_auto] lg:items-center" key={user.id}><div><p className="font-medium">{user.name || user.email}</p><p className="text-sm text-zinc-500">{user.email}</p><p className="mt-1 flex items-center gap-1 text-xs text-zinc-500">{user.emailVerified ? <ShieldCheck className="size-3.5 text-emerald-600" /> : null}{user.emailVerified ? 'Email verified' : 'Verification pending'}</p></div><div className="flex flex-wrap gap-1.5">{user.memberships.length ? user.memberships.map((membership) => <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs" key={`${membership.membershipId}:${membership.roleName}`}>{membership.organizationName} · {membership.roleName ?? 'No role'}</span>) : <span className="text-sm text-zinc-400">No memberships</span>}</div><LifecycleBadge status={user.identityStatus} /><div className="flex flex-wrap justify-end gap-2"><Button disabled={pending === user.id} onClick={() => void updateUser(user.id, { revokeSessions: true })} size="sm" title="Revoke every active session" variant="outline"><KeyRound className="size-4" />Sessions</Button>{user.identityStatus === 'active' ? <Button disabled={pending === user.id} onClick={() => void updateUser(user.id, { identityStatus: 'disabled' })} size="sm" variant="outline">Disable</Button> : user.identityStatus === 'disabled' ? <Button disabled={pending === user.id} onClick={() => void updateUser(user.id, { identityStatus: 'active' })} size="sm" variant="outline">Enable</Button> : null}{user.identityStatus !== 'archived' ? <Button disabled={pending === user.id} onClick={() => void updateUser(user.id, { identityStatus: 'archived' })} size="sm" variant="outline"><UserRoundCog className="size-4" />Archive</Button> : null}</div></div>)}</div>
      </section>
    </div>
  );
}

function LifecycleBadge({ status }: { status: string }) {
  const style = status === 'active'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : status === 'archived'
      ? 'border-zinc-300 bg-zinc-100 text-zinc-700'
      : 'border-amber-200 bg-amber-50 text-amber-800';
  return <span className={`inline-flex w-fit rounded-md border px-2 py-1 text-xs font-medium capitalize ${style}`}>{status}</span>;
}
