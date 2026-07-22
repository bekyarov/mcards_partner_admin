'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Clock3, ExternalLink, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SupportElevationManagementModel } from '@/modules/identity-access';
import { cn } from '@/lib/utils';

export function SupportElevationManager({
  model,
}: {
  model: SupportElevationManagementModel;
}) {
  const router = useRouter();
  const [organizationId, setOrganizationId] = useState(model.organizations[0]?.id ?? '');
  const [profile, setProfile] = useState<'read_only' | 'user_support'>('read_only');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending('new');
    const response = await fetch('/api/v1/platform/support-elevations', {
      method: 'POST',
      headers: requestHeaders(),
      body: JSON.stringify({ organizationId, profile, durationMinutes, reason }),
    });
    setPending(null);
    if (!response.ok) {
      toast.error('The elevation request could not be created. An open request may already exist.');
      return;
    }
    setReason('');
    toast.success('Support elevation requested');
    router.refresh();
  }

  async function decide(
    requestId: string,
    action: 'approve' | 'reject' | 'revoke' | 'revoke_own'
  ) {
    setPending(requestId);
    const response = await fetch(
      `/api/v1/platform/support-elevations/${requestId}`,
      {
        method: 'PATCH',
        headers: requestHeaders(),
        body: JSON.stringify({ action }),
      }
    );
    setPending(null);
    if (!response.ok) {
      toast.error('The support elevation decision could not be saved.');
      return;
    }
    toast.success(action === 'approve' ? 'Elevation approved' : action === 'reject' ? 'Elevation rejected' : 'Elevation revoked');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-teal-700">Platform access</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Support elevation</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Request narrowly scoped tenant access. A separate Platform Admin must approve it, and access expires automatically.
          </p>
        </div>
        <Button asChild variant="outline"><Link href="/workspaces">Back to workspaces</Link></Button>
      </div>

      <form className="grid gap-4 rounded-lg border border-zinc-200 bg-white p-5 shadow-sm" onSubmit={submit}>
        <div>
          <h2 className="font-semibold">New request</h2>
          <p className="mt-1 text-sm text-zinc-500">Requests are limited to four hours and never include ownership assignment.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="support-organization">Organization</Label>
            <select
              className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
              id="support-organization"
              onChange={(event) => setOrganizationId(event.target.value)}
              required
              value={organizationId}
            >
              {model.organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name} ({organization.type})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="support-duration">Duration</Label>
            <select
              className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
              id="support-duration"
              onChange={(event) => setDurationMinutes(Number(event.target.value))}
              value={durationMinutes}
            >
              <option value={30}>30 minutes</option>
              <option value={60}>1 hour</option>
              <option value={120}>2 hours</option>
              <option value={240}>4 hours</option>
            </select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <ProfileOption
            checked={profile === 'read_only'}
            detail="Organization, membership, configuration, integration, and audit read access."
            label="Read only"
            onSelect={() => setProfile('read_only')}
          />
          <ProfileOption
            checked={profile === 'user_support'}
            detail="Read access plus invitations and non-owner membership support up to Admin rank."
            label="User support"
            onSelect={() => setProfile('user_support')}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="support-reason">Business reason</Label>
          <Input
            id="support-reason"
            maxLength={2000}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ticket, incident, or customer-request context"
            required
            value={reason}
          />
        </div>
        <div><Button disabled={pending !== null || !organizationId || !reason.trim()} type="submit">{pending === 'new' ? 'Requesting…' : 'Request elevation'}</Button></div>
      </form>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-semibold">Elevation history</h2>
          <p className="mt-1 text-sm text-zinc-500">Pending, active, expired, rejected, and revoked requests.</p>
        </div>
        <div className="divide-y divide-zinc-200">
          {model.requests.map((request) => {
            const own = request.requesterUserId === model.currentUserId;
            return (
              <div className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_160px_130px_auto] md:items-center" key={request.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{request.organizationName}</p>
                  <p className="mt-1 truncate text-xs text-zinc-500">
                    {request.requesterName ?? request.requesterEmail} · {request.reason}
                  </p>
                </div>
                <div>
                  <p className="text-sm capitalize">{request.profile.replaceAll('_', ' ')}</p>
                  <p className="text-xs text-zinc-500">{request.durationMinutes} minutes</p>
                </div>
                <StatusPill status={request.status} />
                <div className="flex justify-end gap-1">
                  {request.status === 'requested' && model.canApprove && !own ? (
                    <>
                      <Button disabled={pending !== null} onClick={() => void decide(request.id, 'approve')} size="sm">Approve</Button>
                      <Button disabled={pending !== null} onClick={() => void decide(request.id, 'reject')} size="sm" variant="outline">Reject</Button>
                    </>
                  ) : null}
                  {request.status === 'approved' && (model.canApprove || own) ? (
                    <Button
                      disabled={pending !== null}
                      onClick={() => void decide(request.id, own && !model.canApprove ? 'revoke_own' : 'revoke')}
                      size="sm"
                      variant="outline"
                    >
                      Revoke
                    </Button>
                  ) : null}
                  {request.status === 'approved' && own ? (
                    <Button asChild size="icon-sm" title="Choose elevated workspace" variant="ghost">
                      <Link href="/workspaces"><ExternalLink className="size-4" /></Link>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
          {model.requests.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">No elevation requests yet.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function ProfileOption({ checked, detail, label, onSelect }: { checked: boolean; detail: string; label: string; onSelect: () => void }) {
  return (
    <button className={cn('rounded-md border p-4 text-left', checked ? 'border-teal-500 bg-teal-50' : 'border-zinc-200')} onClick={onSelect} type="button">
      <span className="flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4" />{label}</span>
      <span className="mt-2 block text-xs leading-5 text-zinc-500">{detail}</span>
    </button>
  );
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs font-medium capitalize', status === 'approved' && 'bg-emerald-50 text-emerald-700', status === 'requested' && 'bg-amber-50 text-amber-700', (status === 'expired' || status === 'revoked' || status === 'rejected') && 'bg-zinc-100 text-zinc-600')}>
      {status === 'requested' ? <Clock3 className="size-3" /> : null}{status}
    </span>
  );
}

function requestHeaders() {
  return {
    'Content-Type': 'application/json',
    'Idempotency-Key': crypto.randomUUID(),
    'X-Request-ID': crypto.randomUUID(),
  };
}
