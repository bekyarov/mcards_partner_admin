'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { VerticalIcon } from '@/components/admin/vertical-icon';
import type { VerticalOption } from '@/modules/organizations';

export function CreateDistributorForm({
  partnerOrganizationId,
  verticals,
}: {
  partnerOrganizationId: string;
  verticals: VerticalOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [verticalKey, setVerticalKey] = useState(
    verticals.find(({ key }) => key === 'general')?.key ??
      verticals[0]?.key ??
      ''
  );
  const [contactEmail, setContactEmail] = useState('');
  const [timeZone, setTimeZone] = useState('UTC');
  const [currency, setCurrency] = useState('USD');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/organizations/${partnerOrganizationId}/distributors`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          name,
          slug: slug || undefined,
          ownerEmail,
          verticalKey,
          contactEmail: contactEmail || null,
          timeZone,
          defaultCurrency: currency.toUpperCase(),
        }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      toast.error('The Distributor could not be provisioned.');
      return;
    }
    toast.success(`${name.trim()} provisioned`);
    router.push('/networks/admin/distributors');
    router.refresh();
  }

  return (
    <form className="grid max-w-2xl gap-5 rounded-lg border bg-white p-6 shadow-sm" onSubmit={submit}>
      <div className="grid gap-2">
        <Label htmlFor="distributor-name">Organization name</Label>
        <Input id="distributor-name" onChange={(event) => setName(event.target.value)} required value={name} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="distributor-slug">URL slug</Label>
          <Input id="distributor-slug" onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} placeholder="generated-from-name" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value={slug} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="distributor-owner-email">Initial owner email</Label>
          <Input id="distributor-owner-email" onChange={(event) => setOwnerEmail(event.target.value)} required type="email" value={ownerEmail} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="distributor-contact-email">Contact email</Label>
        <Input id="distributor-contact-email" onChange={(event) => setContactEmail(event.target.value)} type="email" value={contactEmail} />
      </div>
      <div className="grid gap-2">
        <Label>Vertical experience</Label>
        <p className="text-sm text-zinc-500">
          This sets the Distributor terminology, navigation, and recommended
          configuration. It can be changed later through an audited action.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {verticals.map((vertical) => (
            <label
              className={`flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors ${
                verticalKey === vertical.key
                  ? 'border-zinc-950 bg-zinc-50 ring-1 ring-zinc-950'
                  : 'border-zinc-200 hover:border-zinc-400'
              }`}
              key={vertical.key}
            >
              <input
                checked={verticalKey === vertical.key}
                className="sr-only"
                name="verticalKey"
                onChange={() => setVerticalKey(vertical.key)}
                required
                type="radio"
                value={vertical.key}
              />
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-zinc-950 text-white">
                <VerticalIcon className="size-4" iconKey={vertical.iconKey} />
              </span>
              <span>
                <span className="block text-sm font-semibold">
                  {vertical.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-zinc-500">
                  {vertical.description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="distributor-time-zone">Time zone</Label>
          <Input id="distributor-time-zone" onChange={(event) => setTimeZone(event.target.value)} required value={timeZone} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="distributor-currency">Currency</Label>
          <Input id="distributor-currency" maxLength={3} onChange={(event) => setCurrency(event.target.value.toUpperCase())} pattern="[A-Z]{3}" required value={currency} />
        </div>
      </div>
      <div className="flex gap-3">
        <Button disabled={submitting} type="submit">
          {submitting ? 'Provisioning and inviting…' : 'Create Distributor and invite owner'}
        </Button>
        <Button onClick={() => router.back()} type="button" variant="outline">Cancel</Button>
      </div>
    </form>
  );
}
