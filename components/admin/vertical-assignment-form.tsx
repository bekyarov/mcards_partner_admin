'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { VerticalIcon } from '@/components/admin/vertical-icon';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import type {
  OrganizationSettingsModel,
  VerticalOption,
} from '@/modules/organizations';

export function VerticalAssignmentForm({
  model,
  verticals,
}: {
  model: OrganizationSettingsModel;
  verticals: VerticalOption[];
}) {
  const router = useRouter();
  const [verticalKey, setVerticalKey] = useState(model.verticalKey ?? '');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const changed = Boolean(verticalKey && verticalKey !== model.verticalKey);
  const selected = verticals.find(({ key }) => key === verticalKey);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed) return;
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${model.id}/vertical`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({ verticalKey, reason }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      const result = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      toast.error(result?.message ?? 'The vertical could not be changed.');
      return;
    }
    toast.success('Distributor vertical updated');
    setReason('');
    router.refresh();
  }

  return (
    <form className="grid gap-5 p-5" onSubmit={submit}>
      <div>
        <h2 className="font-semibold text-zinc-950">Vertical experience</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Currently {model.vertical ?? 'unassigned'} v
          {model.verticalVersion ?? '—'}. Changing this immediately updates
          terminology and navigation, but does not overwrite published
          Distributor configuration.
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="organization-vertical">Vertical</Label>
        <div className="relative">
          {selected ? (
            <VerticalIcon
              className="pointer-events-none absolute left-3 top-2.5 size-4 text-zinc-500"
              iconKey={selected.iconKey}
            />
          ) : null}
          <select
            className="h-10 w-full rounded-md border border-zinc-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-zinc-950"
            disabled={!model.canUpdate}
            id="organization-vertical"
            onChange={(event) => setVerticalKey(event.target.value)}
            value={verticalKey}
          >
            {model.verticalKey &&
            !verticals.some(({ key }) => key === model.verticalKey) ? (
              <option value={model.verticalKey}>
                {model.vertical ?? model.verticalKey} — retired (current
                assignment)
              </option>
            ) : null}
            {verticals.map((vertical) => (
              <option key={vertical.key} value={vertical.key}>
                {vertical.label} — {vertical.description}
              </option>
            ))}
          </select>
        </div>
      </div>
      {changed ? (
        <div className="grid gap-2">
          <Label htmlFor="vertical-change-reason">Reason for change</Label>
          <textarea
            className="min-h-24 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-950"
            id="vertical-change-reason"
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Explain why this Distributor experience is changing."
            required
            value={reason}
          />
        </div>
      ) : null}
      {model.canUpdate ? (
        <Button
          className="w-fit"
          disabled={!changed || !reason.trim() || submitting}
          type="submit"
        >
          {submitting ? 'Changing…' : 'Change vertical'}
        </Button>
      ) : null}
    </form>
  );
}
