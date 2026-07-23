'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function CreatePartnerForm() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    slug: '',
    ownerEmail: '',
    legalName: '',
    supportEmail: '',
    billingEmail: '',
    timeZone: 'UTC',
    defaultCurrency: 'USD',
  });
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    const response = await fetch('/api/v1/platform/organizations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify({ ...form, slug: form.slug || undefined }),
    });
    setSubmitting(false);
    if (!response.ok) {
      toast.error('The Partner organization could not be created.');
      return;
    }
    toast.success(`${form.name.trim()} created`);
    router.replace('/workspaces?portal=partner');
    router.refresh();
  }

  return (
    <form className="grid gap-5" onSubmit={submit}>
      {Object.entries(form).map(([name, value]) => (
        <div className="grid gap-2" key={name}>
          <Label htmlFor={`partner-${name}`}>{labelFor(name)}</Label>
          <Input
            id={`partner-${name}`}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                [name]: name === 'defaultCurrency' ? event.target.value.toUpperCase() : event.target.value,
              }))
            }
            required={name === 'name' || name === 'ownerEmail' || name === 'timeZone' || name === 'defaultCurrency'}
            type={name.endsWith('Email') ? 'email' : 'text'}
            value={value}
          />
        </div>
      ))}
      <Button disabled={submitting} type="submit">
        {submitting ? 'Creating and inviting…' : 'Create organization and invite owner'}
      </Button>
    </form>
  );
}

function labelFor(name: string) {
  return name
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (value) => value.toUpperCase());
}
