'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { UsersRound } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import type { OrganizationUserManagementModel } from '@/modules/identity-access/application/user-management';
import type { AccessScopeType } from '@/modules/identity-access/domain/access';

type Decision = 'invite' | 'keep' | 'resend' | 'replace' | 'skip';
type Preflight = {
  preflightId: string;
  expiresAt: string;
  summary: {
    total: number;
    ready: number;
    needsDecision: number;
    invalid: number;
    existingMembers: number;
  };
  rows: Array<{
    clientRowId: string;
    normalizedEmail: string | null;
    status: string;
    existingInvitationId: string | null;
    allowedDecisions: Decision[];
  }>;
};

export function BatchInvitationDialog({
  model,
}: {
  model: OrganizationUserManagementModel;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [emails, setEmails] = useState('');
  const [roleTemplateId, setRoleTemplateId] = useState(
    model.assignableRoles[0]?.id ?? ''
  );
  const [scope, setScope] = useState<AccessScopeType>('organization_only');
  const [distributorIds, setDistributorIds] = useState<string[]>([]);
  const [preflight, setPreflight] = useState<Preflight | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [privilegedAcknowledged, setPrivilegedAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const selectedRole = model.assignableRoles.find(
    ({ id }) => id === roleTemplateId
  );
  const effectiveScope = selectedRole?.key.endsWith('_owner')
    ? 'all_governed'
    : scope;
  const privilegedRole = (selectedRole?.assignabilityRank ?? 0) >= 80;
  const parsedEmails = useMemo(
    () =>
      emails
        .split(/[\n,;]+/)
        .map((email) => email.trim())
        .filter(Boolean)
        .slice(0, 200),
    [emails]
  );
  const submissionCount = preflight
    ? preflight.rows.filter(({ clientRowId }) =>
        ['invite', 'resend', 'replace'].includes(decisions[clientRowId])
      ).length
    : 0;

  async function runPreflight() {
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${model.organization.id}/invitation-batches/preflight`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          defaults: {
            roleTemplateId,
            accessScopeType: effectiveScope,
            distributorOrganizationIds:
              effectiveScope === 'selected_distributors' ? distributorIds : [],
            expiresInDays: 7,
          },
          rows: parsedEmails.map((email, index) => ({
            clientRowId: `row_${index + 1}`,
            email,
          })),
        }),
      }
    );
    const body = (await response.json().catch(() => null)) as Preflight | null;
    setSubmitting(false);
    if (!response.ok || !body?.preflightId) {
      toast.error('The invitation list could not be validated.');
      return;
    }
    setPreflight(body);
    setPrivilegedAcknowledged(false);
    setDecisions(
      Object.fromEntries(
        body.rows.map((row) => [
          row.clientRowId,
          row.status.startsWith('ready_') ? 'invite' : row.status === 'pending_invitation' ? 'keep' : 'skip',
        ])
      )
    );
  }

  async function submitBatch() {
    if (!preflight) return;
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${model.organization.id}/invitation-batches`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          preflightId: preflight.preflightId,
          rows: preflight.rows.map((row) => ({
            clientRowId: row.clientRowId,
            decision: decisions[row.clientRowId],
          })),
        }),
      }
    );
    const body = (await response.json().catch(() => null)) as
      | { summary?: { created: number; resent: number; skipped: number; failed: number } }
      | null;
    setSubmitting(false);
    if (!response.ok || !body?.summary) {
      toast.error('The batch changed or expired. Run preflight again.');
      return;
    }
    toast.success(
      `${body.summary.created} created, ${body.summary.resent} resent, ${body.summary.skipped} skipped`
    );
    setOpen(false);
    setEmails('');
    setPreflight(null);
    setPrivilegedAcknowledged(false);
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setPreflight(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <UsersRound className="size-4" />Invite multiple
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Batch invitations</DialogTitle>
          <DialogDescription>
            Paste up to 200 email addresses, validate them, then review every
            decision before submission.
          </DialogDescription>
        </DialogHeader>
        {!preflight ? (
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="batch-emails">Email addresses</Label>
              <textarea
                className="min-h-40 rounded-md border border-zinc-300 p-3 text-sm"
                id="batch-emails"
                onChange={(event) => setEmails(event.target.value)}
                placeholder={'alex@example.com\nsam@example.com'}
                value={emails}
              />
              <p className="text-xs text-zinc-500">{parsedEmails.length} of 200 rows</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="batch-role">Shared role</Label>
              <select
                className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
                id="batch-role"
                onChange={(event) => setRoleTemplateId(event.target.value)}
                value={roleTemplateId}
              >
                {model.assignableRoles.map((role) => (
                  <option key={role.id} value={role.id}>{role.name}</option>
                ))}
              </select>
            </div>
            {model.organization.type === 'partner' ? (
              <div className="grid gap-3">
                <Label>Shared Distributor reach</Label>
                {([
                  ['organization_only', 'Partner organization only'],
                  ['all_governed', 'All currently governed Distributors'],
                  ['selected_distributors', 'Selected Distributors'],
                ] as const).map(([value, label]) => (
                  <label className="flex items-center gap-2 text-sm" key={value}>
                    <input
                      checked={effectiveScope === value}
                      disabled={selectedRole?.key.endsWith('_owner')}
                      name="batch-scope"
                      onChange={() => setScope(value)}
                      type="radio"
                    />
                    {label}
                  </label>
                ))}
                {effectiveScope === 'selected_distributors' ? (
                  <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
                    {model.governedDistributors.map((distributor) => (
                      <label className="flex items-center gap-2 text-sm" key={distributor.id}>
                        <input
                          checked={distributorIds.includes(distributor.id)}
                          onChange={(event) =>
                            setDistributorIds((current) =>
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
        ) : (
          <div className="grid gap-4 py-2">
            <div aria-live="polite" className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="status">
              {Object.entries(preflight.summary).map(([label, value]) => (
                <div className="rounded-md bg-zinc-100 p-2 text-center" key={label}>
                  <p className="text-lg font-semibold">{value}</p>
                  <p className="text-[10px] uppercase text-zinc-500">{label}</p>
                </div>
              ))}
            </div>
            <div className="max-h-80 divide-y overflow-y-auto rounded-md border">
              {preflight.rows.map((row) => (
                <div className="grid gap-2 p-3 sm:grid-cols-[1fr_170px] sm:items-center" key={row.clientRowId}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.normalizedEmail ?? 'Invalid email'}</p>
                    <p className="text-xs text-zinc-500">{row.status.replaceAll('_', ' ')}</p>
                  </div>
                  <select
                    className="h-9 rounded-md border bg-white px-2 text-sm"
                    onChange={(event) =>
                      setDecisions((current) => ({
                        ...current,
                        [row.clientRowId]: event.target.value as Decision,
                      }))
                    }
                    value={decisions[row.clientRowId]}
                  >
                    {row.allowedDecisions.map((decision) => (
                      <option key={decision} value={decision}>{decision}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            {privilegedRole && submissionCount > 0 ? (
              <label className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                <input
                  checked={privilegedAcknowledged}
                  className="mt-0.5"
                  onChange={(event) => setPrivilegedAcknowledged(event.target.checked)}
                  type="checkbox"
                />
                <span>
                  I confirm that this grants privileged {selectedRole?.name} access to{' '}
                  {preflight.rows
                    .filter(({ clientRowId }) =>
                      ['invite', 'resend', 'replace'].includes(decisions[clientRowId])
                    )
                    .slice(0, 3)
                    .map(({ normalizedEmail }) => normalizedEmail)
                    .filter(Boolean)
                    .join(', ')}
                  {submissionCount > 3 ? ` and ${submissionCount - 3} more` : ''}.
                </span>
              </label>
            ) : null}
          </div>
        )}
        <DialogFooter>
          {preflight ? (
            <Button onClick={() => setPreflight(null)} variant="outline">Back</Button>
          ) : null}
          <Button
            disabled={
              submitting ||
              (Boolean(preflight) && submissionCount === 0) ||
              (Boolean(preflight) && privilegedRole && !privilegedAcknowledged) ||
              (!preflight &&
                (parsedEmails.length === 0 ||
                  !roleTemplateId ||
                  (effectiveScope === 'selected_distributors' && distributorIds.length === 0)))
            }
            onClick={() => void (preflight ? submitBatch() : runPreflight())}
          >
            {submitting
              ? 'Working…'
              : preflight
                ? `Send ${submissionCount} ${submissionCount === 1 ? 'invitation' : 'invitations'}`
                : 'Review invitations'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
