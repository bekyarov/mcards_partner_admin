'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { VerticalIcon } from '@/components/admin/vertical-icon';
import type { VerticalOption } from '@/modules/organizations';
import type { FeatureCatalogItem } from '@/modules/program-config';

const steps = ['Organization', 'Experience', 'Features', 'Review'] as const;

export function CreateDistributorForm({
  featureCatalog,
  partnerOrganizationId,
  verticals,
}: {
  featureCatalog: FeatureCatalogItem[];
  partnerOrganizationId: string;
  verticals: VerticalOption[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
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
  const assignable = featureCatalog.filter(
    ({ availability }) => availability === 'available'
  );
  const [allowedKeys, setAllowedKeys] = useState<string[]>(
    assignable.map(({ key }) => key)
  );
  const [preinstalledKeys, setPreinstalledKeys] = useState<string[]>(
    assignable
      .filter(({ required, surface }) => required && surface === 'cardholder_app')
      .map(({ key }) => key)
  );
  const [submitting, setSubmitting] = useState(false);
  const operationalModules = featureCatalog.filter(
    ({ surface }) => surface === 'operational_module'
  );
  const apps = featureCatalog.filter(({ surface }) => surface === 'cardholder_app');
  const canContinue = useMemo(() => {
    if (step === 0) return name.trim().length > 0 && ownerEmail.includes('@');
    if (step === 1) return verticalKey.length > 0 && timeZone.length > 0 && currency.length === 3;
    return true;
  }, [currency, name, ownerEmail, step, timeZone, verticalKey]);

  function setAllowed(feature: FeatureCatalogItem, allowed: boolean) {
    if (feature.required || feature.availability !== 'available') return;
    setAllowedKeys((current) =>
      allowed
        ? [...new Set([...current, feature.key])]
        : current.filter((key) => key !== feature.key)
    );
    if (!allowed) {
      setPreinstalledKeys((current) => current.filter((key) => key !== feature.key));
    }
  }

  function setPreinstalled(feature: FeatureCatalogItem, preinstalled: boolean) {
    if (feature.required || !allowedKeys.includes(feature.key)) return;
    setPreinstalledKeys((current) =>
      preinstalled
        ? [...new Set([...current, feature.key])]
        : current.filter((key) => key !== feature.key)
    );
  }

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
          allowedFeatureKeys: featureCatalog
            .filter(({ key }) => allowedKeys.includes(key))
            .map(({ key }) => key),
          initialAppComposition: {
            modules: apps
              .filter(({ key }) => allowedKeys.includes(key))
              .map(({ key }, order) => ({
                key,
                installState: preinstalledKeys.includes(key)
                  ? 'preinstalled'
                  : 'available',
                order,
              })),
          },
        }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      toast.error('The Distributor could not be provisioned.');
      return;
    }
    toast.success(`${name.trim()} provisioned`);
    const result = (await response.json()) as {
      distributorOrganizationId?: string;
    };
    router.push(
      result.distributorOrganizationId
        ? `/networks/admin/distributors/${result.distributorOrganizationId}`
        : '/networks/admin/distributors'
    );
    router.refresh();
  }

  return (
    <form className="max-w-4xl rounded-lg border bg-white shadow-sm" onSubmit={submit}>
      <ol className="grid grid-cols-4 border-b bg-zinc-50 px-6" aria-label="Provisioning steps">
        {steps.map((label, index) => (
          <li className={`border-b-2 py-4 text-center text-sm font-medium ${index === step ? 'border-zinc-950 text-zinc-950' : index < step ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-zinc-400'}`} key={label}>
            {index < step ? <Check className="mr-1 inline size-4" /> : null}{label}
          </li>
        ))}
      </ol>
      <div className="grid gap-5 p-6">
      {step === 0 ? <>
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
      </> : null}
      {step === 1 ? <>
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
      </> : null}
      {step === 2 ? (
        <div className="space-y-7">
          <FeatureGroup
            allowedKeys={allowedKeys}
            features={operationalModules}
            onAllowed={setAllowed}
            title="Operational modules"
          />
          <FeatureGroup
            allowedKeys={allowedKeys}
            features={apps}
            onAllowed={setAllowed}
            onPreinstalled={setPreinstalled}
            preinstalledKeys={preinstalledKeys}
            title="Cardholder apps"
          />
        </div>
      ) : null}
      {step === 3 ? (
        <div className="grid gap-5 md:grid-cols-2">
          <ReviewCard label="Distributor" lines={[name, ownerEmail, verticals.find(({ key }) => key === verticalKey)?.label ?? verticalKey]} />
          <ReviewCard label="Operations" lines={operationalModules.filter(({ key }) => allowedKeys.includes(key)).map(({ name }) => name)} />
          <ReviewCard label="Allowed apps" lines={apps.filter(({ key }) => allowedKeys.includes(key)).map(({ name }) => name)} />
          <ReviewCard label="Pre-installed apps" lines={apps.filter(({ key }) => preinstalledKeys.includes(key)).map(({ name }) => name)} />
          <p className="md:col-span-2 rounded-md bg-blue-50 p-4 text-sm text-blue-900">Creation is atomic: organization, governance, entitlements, initial published app composition, site, launch state, and owner invitation are committed together.</p>
        </div>
      ) : null}
      <div className="flex justify-between border-t pt-5">
        <Button onClick={() => step === 0 ? router.back() : setStep((current) => current - 1)} type="button" variant="outline">
          <ChevronLeft /> {step === 0 ? 'Cancel' : 'Back'}
        </Button>
        {step < steps.length - 1 ? (
          <Button disabled={!canContinue} onClick={() => setStep((current) => current + 1)} type="button">
            Continue <ChevronRight />
          </Button>
        ) : (
          <Button disabled={submitting} type="submit">
            {submitting ? 'Provisioning and inviting…' : 'Create Distributor and invite owner'}
          </Button>
        )}
      </div>
      </div>
    </form>
  );
}

function FeatureGroup({
  allowedKeys,
  features,
  onAllowed,
  onPreinstalled,
  preinstalledKeys = [],
  title,
}: {
  allowedKeys: string[];
  features: FeatureCatalogItem[];
  onAllowed: (feature: FeatureCatalogItem, allowed: boolean) => void;
  onPreinstalled?: (feature: FeatureCatalogItem, preinstalled: boolean) => void;
  preinstalledKeys?: string[];
  title: string;
}) {
  return (
    <section>
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-500">Define the Agency ceiling now. Distributor users can only configure apps included here.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {features.map((feature) => {
          const allowed = feature.required || allowedKeys.includes(feature.key);
          const restricted = feature.availability === 'restricted';
          return (
            <div className={`rounded-lg border p-4 ${allowed ? 'border-zinc-400 bg-zinc-50' : 'border-zinc-200'}`} key={feature.key}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{feature.name}</p>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">{feature.description}</p>
                </div>
                {feature.required || restricted ? <Lock className="size-4 shrink-0 text-zinc-400" /> : (
                  <input aria-label={`Allow ${feature.name}`} checked={allowed} onChange={(event) => onAllowed(feature, event.target.checked)} type="checkbox" />
                )}
              </div>
              <p className="mt-3 text-xs font-medium text-zinc-600">{feature.required ? 'Required by platform' : restricted ? 'Requires Platform approval' : allowed ? 'Allowed' : 'Not included'}</p>
              {onPreinstalled && allowed && !restricted ? (
                <label className="mt-3 flex items-center gap-2 text-xs text-zinc-700">
                  <input checked={feature.required || preinstalledKeys.includes(feature.key)} disabled={feature.required} onChange={(event) => onPreinstalled(feature, event.target.checked)} type="checkbox" />
                  Pre-install for cardholders
                </label>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ReviewCard({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="rounded-lg border p-4">
      <h2 className="text-sm font-semibold">{label}</h2>
      <p className="mt-2 text-sm leading-6 text-zinc-600">{lines.length > 0 ? lines.join(' · ') : 'None selected'}</p>
    </div>
  );
}
