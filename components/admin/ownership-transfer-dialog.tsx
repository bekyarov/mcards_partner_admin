'use client';

import { useMemo, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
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
import type { OrganizationUserManagementModel } from '@/modules/identity-access';

export function OwnershipTransferDialog({
  model,
}: {
  model: OrganizationUserManagementModel;
}) {
  const router = useRouter();
  const ownerKey = `${model.organization.type}_owner`;
  const owners = useMemo(
    () =>
      model.memberships.filter(
        (membership) =>
          membership.status === 'active' &&
          membership.roleTemplateKeys.includes(ownerKey)
      ),
    [model.memberships, ownerKey]
  );
  const targets = useMemo(
    () =>
      model.memberships.filter(
        (membership) =>
          membership.status === 'active' &&
          membership.validUntil === null &&
          !membership.roleTemplateKeys.includes(ownerKey)
      ),
    [model.memberships, ownerKey]
  );
  const preferredOwner =
    owners.find(({ userId }) => userId === model.currentUserId) ?? owners[0];
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState(preferredOwner?.id ?? '');
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!model.permissions.canAssignOwner || owners.length === 0 || targets.length === 0) {
    return null;
  }

  async function transfer() {
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${model.organization.id}/memberships/${sourceId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          operation: 'ownership_transfer',
          targetMembershipId: targetId,
          confirmation,
        }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      toast.error('Ownership could not be transferred. Check the confirmation and target membership.');
      return;
    }
    setOpen(false);
    setConfirmation('');
    toast.success('Organization ownership transferred');
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline"><KeyRound className="size-4" />Transfer ownership</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Transfer organization ownership</DialogTitle>
          <DialogDescription>
            This atomically promotes the target to Owner and demotes the current Owner to Admin.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-3">
          <div className="grid gap-2">
            <Label htmlFor="ownership-source">Current owner</Label>
            <select
              className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
              id="ownership-source"
              onChange={(event) => setSourceId(event.target.value)}
              value={sourceId}
            >
              {owners.map((membership) => (
                <option key={membership.id} value={membership.id}>
                  {membership.name ?? membership.email} ({membership.email})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ownership-target">New owner</Label>
            <select
              className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm"
              id="ownership-target"
              onChange={(event) => setTargetId(event.target.value)}
              value={targetId}
            >
              {targets.map((membership) => (
                <option key={membership.id} value={membership.id}>
                  {membership.name ?? membership.email} ({membership.email})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2 rounded-md border border-red-200 bg-red-50 p-4">
            <Label htmlFor="ownership-confirmation">
              Type “{model.organization.name}” to confirm
            </Label>
            <Input
              autoComplete="off"
              id="ownership-confirmation"
              onChange={(event) => setConfirmation(event.target.value)}
              value={confirmation}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)} variant="outline">Cancel</Button>
          <Button
            disabled={
              submitting ||
              !sourceId ||
              !targetId ||
              confirmation !== model.organization.name
            }
            onClick={() => void transfer()}
            variant="destructive"
          >
            {submitting ? 'Transferring…' : 'Transfer ownership'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
