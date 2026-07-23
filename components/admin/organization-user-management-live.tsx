'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Ban, CheckCircle2, Clock3, Mail, PauseCircle, Play, RefreshCcw, Search, ShieldCheck, UserPlus, UserX, UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AccessScopeType } from '@/modules/identity-access/domain/access';
import type { OrganizationUserManagementModel } from '@/modules/identity-access/application/user-management';
import { cn } from '@/lib/utils';
import { BatchInvitationDialog } from './batch-invitation-dialog';
import { InvitationBatchHistoryDialog } from './invitation-batch-history-dialog';
import { MembershipGrantDialog } from './membership-grant-dialog';
import { MembershipValidityDialog } from './membership-validity-dialog';
import { OwnershipTransferDialog } from './ownership-transfer-dialog';

export function OrganizationUserManagementLive({
  model,
}: {
  model: OrganizationUserManagementModel;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('all');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [roleTemplateId, setRoleTemplateId] = useState(
    model.assignableRoles[0]?.id ?? ''
  );
  const [accessScopeType, setAccessScopeType] = useState<AccessScopeType>(
    'organization_only'
  );
  const [selectedDistributorIds, setSelectedDistributorIds] = useState<string[]>(
    []
  );
  const [submitting, setSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const people = useMemo(() => {
    const term = query.trim().toLowerCase();
    return [...model.memberships, ...model.invitations].filter((entry) => {
      const searchText =
        entry.kind === 'membership'
          ? [entry.name, entry.email, ...entry.roleNames].join(' ')
          : [entry.email, entry.roleName].join(' ');
      const matchesSearch = !term || searchText.toLowerCase().includes(term);
      const matchesBatch =
        batchFilter === 'all' ||
        (entry.kind === 'invitation' && entry.batchId === batchFilter);
      return matchesSearch && matchesBatch;
    });
  }, [batchFilter, model.invitations, model.memberships, query]);

  const filterableBatches = useMemo(
    () => [
      ...new Set(
        model.invitations.flatMap(({ batchId }) => (batchId ? [batchId] : []))
      ),
    ],
    [model.invitations]
  );

  async function sendInvitation() {
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${model.organization.id}/invitations`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          email,
          roleTemplateId,
          accessScopeType: effectiveScope,
          distributorOrganizationIds:
            effectiveScope === 'selected_distributors'
              ? selectedDistributorIds
              : [],
          expiresInDays: 7,
        }),
      }
    );
    setSubmitting(false);

    const result = (await response.json().catch(() => null)) as
      | { error?: string; deliveryStatus?: string }
      | null;
    if (!response.ok) {
      toast.error(invitationErrorMessage(result?.error));
      return;
    }

    setInviteOpen(false);
    setEmail('');
    setSelectedDistributorIds([]);
    showDeliveryToast(result?.deliveryStatus, email.trim().toLowerCase());
    router.refresh();
  }

  async function manageInvitation(
    action: 'resend' | 'revoke',
    invitationId: string,
    invitationEmail: string
  ) {
    setPendingAction(`${action}:${invitationId}`);
    const base = `/api/v1/organizations/${model.organization.id}/invitations/${invitationId}`;
    const response = await fetch(
      action === 'resend' ? `${base}/resend` : base,
      {
        method: action === 'resend' ? 'POST' : 'DELETE',
        headers: {
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
      }
    );
    setPendingAction(null);
    const result = (await response.json().catch(() => null)) as
      | { deliveryStatus?: string }
      | null;
    if (!response.ok) {
      toast.error(
        action === 'resend'
          ? 'The invitation could not be resent.'
          : 'The invitation could not be revoked.'
      );
      return;
    }
    if (action === 'resend') {
      showDeliveryToast(result?.deliveryStatus, invitationEmail);
    } else {
      toast.success(`Invitation for ${invitationEmail} revoked`);
    }
    router.refresh();
  }

  async function manageMembership(
    status: 'active' | 'suspended' | 'ended',
    membershipId: string,
    memberEmail: string
  ) {
    setPendingAction(`membership:${membershipId}:${status}`);
    const response = await fetch(
      `/api/v1/organizations/${model.organization.id}/memberships/${membershipId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({ operation: 'status', status }),
      }
    );
    setPendingAction(null);
    if (!response.ok) {
      toast.error(
        response.status === 409
          ? 'This membership cannot be changed. Every organization must retain an active owner.'
          : 'The membership could not be changed.'
      );
      return;
    }
    toast.success(
      status === 'active'
        ? `${memberEmail} reactivated`
        : status === 'suspended'
          ? `${memberEmail} suspended`
          : `${memberEmail} access ended`
    );
    router.refresh();
  }

  const activeCount = model.memberships.filter(
    ({ status }) => status === 'active'
  ).length;
  const pendingCount = model.invitations.filter(
    ({ status }) => status === 'pending'
  ).length;
  const selectedRole = model.assignableRoles.find(
    ({ id }) => id === roleTemplateId
  );
  const ownerRole = selectedRole?.key.endsWith('_owner') ?? false;
  const effectiveScope = ownerRole ? 'all_governed' : accessScopeType;
  const canSubmit =
    email.trim().length > 0 &&
    roleTemplateId.length > 0 &&
    (effectiveScope !== 'selected_distributors' ||
      selectedDistributorIds.length > 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard
          icon={UsersRound}
          label="Active members"
          value={String(activeCount)}
          detail={`Direct access to ${model.organization.name}`}
        />
        <SummaryCard
          icon={Mail}
          label="Pending invites"
          value={String(pendingCount)}
          detail="Secure invitations awaiting acceptance"
        />
        <SummaryCard
          icon={ShieldCheck}
          label="Assignable roles"
          value={String(model.assignableRoles.length)}
          detail="Limited by your active role ceiling"
        />
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-zinc-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-zinc-950">People with access</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Live memberships and invitations for this organization.
            </p>
          </div>
          {model.permissions.canInvite || model.permissions.canAssignOwner ? (
            <div className="flex flex-wrap gap-2">
              <OwnershipTransferDialog model={model} />
              {model.permissions.canInvite ? (
                <>
                  <BatchInvitationDialog model={model} />
                  <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
              <DialogTrigger asChild>
                <Button><UserPlus className="size-4" />Invite user</Button>
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
                <DialogHeader>
                  <DialogTitle>Invite to {model.organization.name}</DialogTitle>
                  <DialogDescription>
                    The invitation is single-use, expires after seven days, and
                    is delivered asynchronously.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-2">
                  <div className="grid gap-2">
                    <Label htmlFor="live-invite-email">Email</Label>
                    <Input
                      autoFocus
                      id="live-invite-email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="live-invite-role">Role</Label>
                    <select
                      className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
                      id="live-invite-role"
                      value={roleTemplateId}
                      onChange={(event) => setRoleTemplateId(event.target.value)}
                    >
                      {model.assignableRoles.map((role) => (
                        <option key={role.id} value={role.id}>{role.name}</option>
                      ))}
                    </select>
                    {selectedRole?.description ? (
                      <p className="text-xs text-zinc-500">{selectedRole.description}</p>
                    ) : null}
                  </div>
                  {model.organization.type === 'partner' ? (
                    <div className="grid gap-3">
                      <Label>Distributor reach</Label>
                      {([
                        ['organization_only', 'Partner organization only'],
                        ['all_governed', 'All currently governed Distributors'],
                        ['selected_distributors', 'Selected Distributors'],
                      ] as const).map(([value, label]) => (
                        <label className="flex items-center gap-2 text-sm" key={value}>
                          <input
                            checked={effectiveScope === value}
                            disabled={ownerRole}
                            name="access-scope"
                            onChange={() => setAccessScopeType(value)}
                            type="radio"
                          />
                          {label}
                        </label>
                      ))}
                      {effectiveScope === 'selected_distributors' ? (
                        <div className="grid gap-2 rounded-md border border-zinc-200 p-3">
                          {model.governedDistributors.map((distributor) => (
                            <label className="flex items-center gap-2 text-sm" key={distributor.id}>
                              <input
                                checked={selectedDistributorIds.includes(distributor.id)}
                                onChange={(event) =>
                                  setSelectedDistributorIds((current) =>
                                    event.target.checked
                                      ? [...current, distributor.id]
                                      : current.filter((id) => id !== distributor.id)
                                  )
                                }
                                type="checkbox"
                              />
                              {distributor.name}
                            </label>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
                  <Button
                    disabled={!canSubmit || submitting}
                    onClick={() => void sendInvitation()}
                  >
                    {submitting ? 'Creating…' : 'Create invitation'}
                  </Button>
                </DialogFooter>
              </DialogContent>
                  </Dialog>
                </>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2 border-b border-zinc-200 bg-zinc-50 p-3">
          <div className="relative min-w-64 max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input
              className="bg-white pl-9"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, email, or role"
              value={query}
            />
          </div>
          {filterableBatches.length > 0 ? (
            <select
              aria-label="Filter invitations by batch"
              className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
              onChange={(event) => setBatchFilter(event.target.value)}
              value={batchFilter}
            >
              <option value="all">All invitation batches</option>
              {filterableBatches.map((batchId) => (
                <option key={batchId} value={batchId}>
                  Batch {batchId.slice(0, 8)}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="divide-y divide-zinc-200">
          {people.map((entry) => {
            const membership = entry.kind === 'membership';
            const label = membership ? entry.name ?? entry.email : entry.email;
            const roles = membership ? entry.roleNames.join(', ') : entry.roleName;
            const status = entry.status;
            return (
              <div className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_110px_auto] sm:items-center" key={`${entry.kind}:${entry.id}`}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-950">{label}</p>
                  <p className="truncate text-sm text-zinc-500">{entry.email}</p>
                  {!membership && entry.batchId ? (
                    <button
                      className="mt-1 text-left text-xs font-medium text-blue-700 hover:underline"
                      onClick={() => setBatchFilter(entry.batchId!)}
                      type="button"
                    >
                      Batch {entry.batchId.slice(0, 8)}
                    </button>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-800">{roles || 'No active role'}</p>
                  <p className="truncate text-xs text-zinc-500">{scopeLabel(entry.accessScopeType, entry.distributorOrganizationIds.length)}</p>
                  {membership ? (
                    <p className="truncate text-xs text-zinc-500">
                      {validityLabel(entry.validFrom, entry.validUntil)}
                    </p>
                  ) : null}
                </div>
                <StatusBadge status={status} />
                <div className="flex min-w-[72px] justify-end gap-1">
                  {!membership && status === 'pending' && model.permissions.canInvite ? (
                    <Button
                      aria-label={`Resend invitation to ${entry.email}`}
                      disabled={pendingAction !== null}
                      onClick={() => void manageInvitation('resend', entry.id, entry.email)}
                      size="icon-sm"
                      title="Resend invitation"
                      variant="ghost"
                    >
                      <RefreshCcw className="size-4" />
                    </Button>
                  ) : null}
                  {!membership && status === 'pending' && model.permissions.canManage ? (
                    <Button
                      aria-label={`Revoke invitation to ${entry.email}`}
                      disabled={pendingAction !== null}
                      onClick={() => void manageInvitation('revoke', entry.id, entry.email)}
                      size="icon-sm"
                      title="Revoke invitation"
                      variant="ghost"
                    >
                      <Ban className="size-4" />
                    </Button>
                  ) : null}
                  {membership && model.permissions.canManage && status === 'active' ? (
                    <Button
                      aria-label={`Suspend ${entry.email}`}
                      disabled={pendingAction !== null}
                      onClick={() => void manageMembership('suspended', entry.id, entry.email)}
                      size="icon-sm"
                      title="Suspend membership"
                      variant="ghost"
                    >
                      <PauseCircle className="size-4" />
                    </Button>
                  ) : null}
                  {membership && model.permissions.canManage && ['active', 'suspended'].includes(status) ? (
                    <MembershipGrantDialog
                      disabled={
                        pendingAction !== null ||
                        !entry.roleTemplateIds.every((id) =>
                          model.assignableRoles.some((role) => role.id === id)
                        )
                      }
                      membership={entry}
                      model={model}
                    />
                  ) : null}
                  {membership && model.permissions.canManage && ['active', 'suspended'].includes(status) ? (
                    <MembershipValidityDialog
                      disabled={pendingAction !== null}
                      membership={entry}
                      organizationId={model.organization.id}
                    />
                  ) : null}
                  {membership && model.permissions.canManage && status === 'suspended' ? (
                    <Button
                      aria-label={`Reactivate ${entry.email}`}
                      disabled={pendingAction !== null}
                      onClick={() => void manageMembership('active', entry.id, entry.email)}
                      size="icon-sm"
                      title="Reactivate membership"
                      variant="ghost"
                    >
                      <Play className="size-4" />
                    </Button>
                  ) : null}
                  {membership && model.permissions.canManage && ['active', 'suspended'].includes(status) ? (
                    <Button
                      aria-label={`End access for ${entry.email}`}
                      disabled={pendingAction !== null}
                      onClick={() => void manageMembership('ended', entry.id, entry.email)}
                      size="icon-sm"
                      title="End membership"
                      variant="ghost"
                    >
                      <UserX className="size-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
          {people.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">No memberships or invitations found.</div>
          ) : null}
        </div>
      </section>

      <AccessReviewReport model={model} />

      {model.recentBatches.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
          <div className="border-b px-4 py-3">
            <h2 className="font-semibold">Recent invitation batches</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Durable preflight and submission results for this organization.
            </p>
          </div>
          <div className="divide-y">
            {model.recentBatches.map((batch) => (
              <div className="grid gap-2 px-4 py-3 text-sm sm:grid-cols-[1fr_repeat(4,90px)_40px] sm:items-center" key={batch.id}>
                <div>
                  <p className="font-medium capitalize">{batch.status.replaceAll('_', ' ')}</p>
                  <p className="text-xs text-zinc-500">
                    {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(batch.createdAt))}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    By {batch.requestedByName ?? batch.requestedByEmail}
                  </p>
                </div>
                <BatchMetric label="Rows" value={batch.totalRows} />
                <BatchMetric label="Queued" value={batch.createdCount} />
                <BatchMetric label="Skipped" value={batch.skippedCount} />
                <BatchMetric label="Failed" value={batch.failedCount} />
                <InvitationBatchHistoryDialog
                  batchId={batch.id}
                  canRetry={model.permissions.canInvite}
                  organizationId={model.organization.id}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function showDeliveryToast(status: string | undefined, email: string) {
  if (status === 'succeeded') {
    toast.success(`Invitation sent to ${email}`);
    return;
  }
  if (status === 'failed') {
    toast.warning(
      `Invitation queued for ${email}, but immediate email delivery failed. It will be retried.`
    );
    return;
  }
  toast.info(`Invitation queued for ${email}`);
}

function BatchMetric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <span className="text-xs text-zinc-500 sm:block">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof UsersRound;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between"><p className="text-sm font-medium text-zinc-600">{label}</p><Icon className="size-4 text-zinc-400" /></div>
      <p className="mt-3 text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const pending = status === 'pending';
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium capitalize',
        status === 'active' && 'bg-emerald-50 text-emerald-700',
        pending && 'bg-amber-50 text-amber-700',
        status === 'suspended' && 'bg-orange-50 text-orange-700',
        status === 'scheduled' && 'bg-blue-50 text-blue-700',
        (status === 'expired' || status === 'revoked' || status === 'ended') && 'bg-zinc-100 text-zinc-600'
      )}
    >
      {pending ? <Clock3 className="size-3" /> : null}
      {status}
    </span>
  );
}

function AccessReviewReport({ model }: { model: OrganizationUserManagementModel }) {
  const review = model.accessReview;
  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="font-semibold">Access review</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Point-in-time findings calculated from current roles, scopes, and validity windows.
          </p>
        </div>
        <p className="text-xs text-zinc-500">
          Generated {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(review.generatedAt))}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-zinc-200 sm:grid-cols-5">
        {(['active', 'scheduled', 'suspended', 'expired', 'ended'] as const).map((status) => (
          <div className="bg-white px-4 py-3" key={status}>
            <p className="text-xs capitalize text-zinc-500">{status}</p>
            <p className="mt-1 text-xl font-semibold">{review.counts[status]}</p>
          </div>
        ))}
      </div>
      <div className="divide-y divide-zinc-200">
        {review.cycles.slice(0, 3).map((cycle) => (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" key={cycle.id}>
            <div>
              <p className="text-sm font-medium capitalize">{cycle.status} review cycle</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Due {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(cycle.dueAt))}
              </p>
            </div>
            <p className="text-xs text-zinc-500">
              {cycle.pendingCount} pending · {cycle.changeCount} changes requested
            </p>
          </div>
        ))}
        {review.findings.map((finding) => (
          <div className="flex gap-3 px-4 py-3" key={finding.key}>
            {finding.severity === 'critical' || finding.severity === 'warning' ? (
              <AlertTriangle className={cn('mt-0.5 size-4 shrink-0', finding.severity === 'critical' ? 'text-red-600' : 'text-amber-600')} />
            ) : (
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-blue-600" />
            )}
            <div>
              <p className="text-sm font-medium capitalize">{finding.key.replaceAll('_', ' ')}</p>
              <p className="mt-0.5 text-xs leading-5 text-zinc-500">{finding.detail}</p>
            </div>
          </div>
        ))}
        {review.findings.length === 0 ? (
          <div className="flex items-center gap-3 px-4 py-5 text-sm text-emerald-700">
            <CheckCircle2 className="size-4" />No access-review findings.
          </div>
        ) : null}
      </div>
    </section>
  );
}

function scopeLabel(scope: AccessScopeType | null, selectedCount: number) {
  if (scope === 'all_governed') return 'All governed Distributors';
  if (scope === 'selected_distributors') return `${selectedCount} selected Distributor${selectedCount === 1 ? '' : 's'}`;
  return 'Organization only';
}

function validityLabel(validFrom: string, validUntil: string | null) {
  const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  if (new Date(validFrom).getTime() > Date.now()) {
    return `Starts ${formatter.format(new Date(validFrom))}`;
  }
  return validUntil
    ? `Expires ${formatter.format(new Date(validUntil))}`
    : 'Ongoing access';
}

function invitationErrorMessage(code?: string) {
  if (code === 'invitation_conflict') {
    return 'This person already has access or a pending invitation.';
  }
  if (code === 'request_access_denied') {
    return 'You do not have permission to invite this role.';
  }
  if (code === 'invitation_invariant') {
    return 'The role or Distributor scope is not valid.';
  }
  return 'The invitation could not be created.';
}
