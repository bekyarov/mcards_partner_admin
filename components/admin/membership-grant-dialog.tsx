'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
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
import type {
  ManagedMembership,
  OrganizationUserManagementModel,
} from '@/modules/identity-access/application/user-management';
import type { AccessScopeType } from '@/modules/identity-access/domain/access';

export function MembershipGrantDialog({
  membership,
  model,
  disabled,
}: {
  membership: ManagedMembership;
  model: OrganizationUserManagementModel;
  disabled: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [roleIds, setRoleIds] = useState(membership.roleTemplateIds);
  const [scope, setScope] = useState<AccessScopeType>(
    membership.accessScopeType ?? 'organization_only'
  );
  const [distributorIds, setDistributorIds] = useState(
    membership.distributorOrganizationIds
  );
  const [submitting, setSubmitting] = useState(false);
  const ownerSelected = model.assignableRoles.some(
    (role) => roleIds.includes(role.id) && role.key.endsWith('_owner')
  );
  const effectiveScope =
    ownerSelected && model.organization.type === 'partner'
      ? 'all_governed'
      : model.organization.type === 'distributor'
        ? 'organization_only'
        : scope;
  const canSubmit =
    roleIds.length > 0 &&
    (effectiveScope !== 'selected_distributors' || distributorIds.length > 0);

  async function save() {
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${model.organization.id}/memberships/${membership.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          operation: 'grant',
          roleTemplateIds: roleIds,
          accessScopeType: effectiveScope,
          distributorOrganizationIds:
            effectiveScope === 'selected_distributors' ? distributorIds : [],
        }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      toast.error(
        response.status === 409
          ? 'This grant cannot be changed. Check the role ceiling, scope, and owner requirements.'
          : 'The membership grant could not be changed.'
      );
      return;
    }
    setOpen(false);
    toast.success(`Access updated for ${membership.email}`);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label={`Edit access for ${membership.email}`}
          disabled={disabled}
          size="icon-sm"
          title="Edit roles and scope"
          variant="ghost"
        >
          <Pencil className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit access</DialogTitle>
          <DialogDescription>
            Change roles and resource reach for {membership.email}. Changes are
            effective on the next authorized request.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 py-2">
          <div className="grid gap-3">
            <Label>Roles</Label>
            {model.assignableRoles.map((role) => (
              <label className="flex items-start gap-3 rounded-md border p-3" key={role.id}>
                <input
                  checked={roleIds.includes(role.id)}
                  className="mt-1"
                  onChange={(event) =>
                    setRoleIds((current) =>
                      event.target.checked
                        ? [...new Set([...current, role.id])]
                        : current.filter((id) => id !== role.id)
                    )
                  }
                  type="checkbox"
                />
                <span>
                  <span className="block text-sm font-medium">{role.name}</span>
                  {role.description ? (
                    <span className="mt-1 block text-xs leading-5 text-zinc-500">
                      {role.description}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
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
                    disabled={ownerSelected}
                    name={`membership-scope-${membership.id}`}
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
                              ? [...new Set([...current, distributor.id])]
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
          <Button onClick={() => setOpen(false)} variant="outline">Cancel</Button>
          <Button disabled={!canSubmit || submitting} onClick={() => void save()}>
            {submitting ? 'Saving…' : 'Save access'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
