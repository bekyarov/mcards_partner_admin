'use client';

import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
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
import type { ManagedMembership } from '@/modules/identity-access';

export function MembershipValidityDialog({
  disabled,
  membership,
  organizationId,
}: {
  disabled: boolean;
  membership: ManagedMembership;
  organizationId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [expires, setExpires] = useState(
    membership.validUntil ? toLocalDateTime(membership.validUntil) : ''
  );
  const [submitting, setSubmitting] = useState(false);

  async function save() {
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${organizationId}/memberships/${membership.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          operation: 'validity',
          validUntil: expires ? new Date(expires).toISOString() : null,
        }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      toast.error(
        response.status === 409
          ? 'The expiry is invalid or would leave the organization without owner coverage.'
          : 'The membership expiry could not be changed.'
      );
      return;
    }
    setOpen(false);
    toast.success(expires ? `Access expiry set for ${membership.email}` : 'Access expiry removed');
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          aria-label={`Manage expiry for ${membership.email}`}
          disabled={disabled}
          size="icon-sm"
          title="Manage membership expiry"
          variant="ghost"
        >
          <CalendarClock className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Membership expiry</DialogTitle>
          <DialogDescription>
            Access stops at this exact time. Leave it blank for ongoing access.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-3">
          <Label htmlFor={`membership-expiry-${membership.id}`}>Expires at</Label>
          <Input
            id={`membership-expiry-${membership.id}`}
            onChange={(event) => setExpires(event.target.value)}
            type="datetime-local"
            value={expires}
          />
          <p className="text-xs text-zinc-500">
            Times use your browser time zone and are stored as an absolute instant.
          </p>
        </div>
        <DialogFooter>
          <Button onClick={() => setOpen(false)} variant="outline">Cancel</Button>
          <Button disabled={submitting} onClick={() => void save()}>
            {submitting ? 'Saving…' : 'Save expiry'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function toLocalDateTime(value: string) {
  const date = new Date(value);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}
