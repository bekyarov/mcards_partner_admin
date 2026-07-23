'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { OrganizationSettingsModel } from '@/modules/organizations';

export function OrganizationSettingsForm({ model }: { model: OrganizationSettingsModel }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: model.name,
    slug: model.slug ?? '',
    timeZone: model.timeZone,
    defaultCurrency: model.defaultCurrency,
    legalName: model.legalName ?? '',
    supportEmail: model.supportEmail ?? '',
    billingEmail: model.billingEmail ?? '',
    vertical: model.vertical ?? '',
    contactEmail: model.contactEmail ?? '',
    contactPhone: model.contactPhone ?? '',
    websiteUrl: model.websiteUrl ?? '',
    brandColor: model.brandColor ?? '',
  });
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const response = await fetch(`/api/v1/organizations/${model.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify({
        ...form,
        defaultCurrency: form.defaultCurrency.toUpperCase(),
      }),
    });
    setSubmitting(false);
    if (!response.ok) {
      toast.error('Organization settings could not be saved.');
      return;
    }
    toast.success('Organization settings saved');
    router.refresh();
  }

  function field(name: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  return (
    <form className="grid gap-5 p-5" onSubmit={submit}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="organization-name">Name</Label>
          <Input disabled={!model.canUpdate} id="organization-name" onChange={(event) => field('name', event.target.value)} required value={form.name} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="organization-slug">URL slug</Label>
          <Input disabled={!model.canUpdate} id="organization-slug" onChange={(event) => field('slug', event.target.value.toLowerCase())} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required value={form.slug} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="organization-timezone">Time zone</Label>
          <Input disabled={!model.canUpdate} id="organization-timezone" onChange={(event) => field('timeZone', event.target.value)} required value={form.timeZone} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="organization-currency">Default currency</Label>
          <Input disabled={!model.canUpdate} id="organization-currency" maxLength={3} onChange={(event) => field('defaultCurrency', event.target.value.toUpperCase())} pattern="[A-Z]{3}" required value={form.defaultCurrency} />
        </div>
        {model.type === 'partner' ? (
          <>
            <div className="grid gap-2">
              <Label htmlFor="organization-legal-name">Legal name</Label>
              <Input disabled={!model.canUpdate} id="organization-legal-name" onChange={(event) => field('legalName', event.target.value)} value={form.legalName} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="organization-support-email">Support email</Label>
              <Input disabled={!model.canUpdate} id="organization-support-email" onChange={(event) => field('supportEmail', event.target.value)} type="email" value={form.supportEmail} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="organization-billing-email">Billing email</Label>
              <Input disabled={!model.canUpdate} id="organization-billing-email" onChange={(event) => field('billingEmail', event.target.value)} type="email" value={form.billingEmail} />
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-2"><Label htmlFor="organization-vertical">Vertical</Label><Input disabled={!model.canUpdate} id="organization-vertical" onChange={(event) => field('vertical', event.target.value)} value={form.vertical} /></div>
            <div className="grid gap-2"><Label htmlFor="organization-contact-email">Contact email</Label><Input disabled={!model.canUpdate} id="organization-contact-email" onChange={(event) => field('contactEmail', event.target.value)} type="email" value={form.contactEmail} /></div>
            <div className="grid gap-2"><Label htmlFor="organization-contact-phone">Contact phone</Label><Input disabled={!model.canUpdate} id="organization-contact-phone" onChange={(event) => field('contactPhone', event.target.value)} value={form.contactPhone} /></div>
            <div className="grid gap-2"><Label htmlFor="organization-website">Website</Label><Input disabled={!model.canUpdate} id="organization-website" onChange={(event) => field('websiteUrl', event.target.value)} type="url" value={form.websiteUrl} /></div>
            <div className="grid gap-2"><Label htmlFor="organization-brand-color">Brand color</Label><Input disabled={!model.canUpdate} id="organization-brand-color" onChange={(event) => field('brandColor', event.target.value.toUpperCase())} pattern="#[0-9A-Fa-f]{6}" placeholder="#122E42" value={form.brandColor} /></div>
          </>
        )}
      </div>
      {model.canUpdate ? (
        <Button className="w-fit" disabled={submitting} type="submit">
          {submitting ? 'Saving…' : 'Save settings'}
        </Button>
      ) : null}
    </form>
  );
}
