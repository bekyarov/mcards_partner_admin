'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileText, KeyRound, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn, signOut, signUp } from '@/lib/auth-client';
import { organizationAdminPath } from '@/modules/identity-access/application/organization-selection';
import type { InvitationClaimModel } from '@/modules/identity-access/application/invitations/load-invitation-claim';

type ClaimStep = 'credentials' | 'review' | 'active';

export function InvitationClaimFlow({
  invitation,
  signedInEmail: initialSignedInEmail,
  token,
}: {
  invitation: InvitationClaimModel;
  signedInEmail: string | null;
  token: string;
}) {
  const router = useRouter();
  const [signedInEmail, setSignedInEmail] = useState(initialSignedInEmail);
  const [step, setStep] = useState<ClaimStep>(
    initialSignedInEmail ? 'review' : 'credentials'
  );
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [redirectTo, setRedirectTo] = useState(
    organizationAdminPath(invitation.organization.type, invitation.organization.id)
  );

  if (invitation.status === 'expired' || invitation.status === 'revoked') {
    return (
      <StateMessage
        title={`Invitation ${invitation.status}`}
        body="Ask an organization administrator to issue a new invitation."
      />
    );
  }

  if (invitation.status === 'accepted' && !invitation.claimedByCurrentUser) {
    return (
      <StateMessage
        title="Invitation already accepted"
        body="This single-use invitation has already been claimed."
      />
    );
  }

  if (invitation.status === 'accepted' && invitation.claimedByCurrentUser) {
    return (
      <StateMessage
        title="Invitation accepted"
        body={`You already have access to ${invitation.organization.name}.`}
        href={redirectTo}
      />
    );
  }

  const sessionMatchesInvitation =
    signedInEmail?.trim().toLowerCase() === invitation.invitedEmail;

  async function authenticate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    const result =
      authMode === 'sign-up'
        ? await signUp.email({
            email: invitation.invitedEmail,
            name: name.trim(),
            password,
          })
        : await signIn.email({
            email: invitation.invitedEmail,
            password,
          });
    setSubmitting(false);

    if (result.error) {
      setError(
        authMode === 'sign-up'
          ? 'The account could not be created. If it already exists, sign in instead.'
          : 'The email or password is incorrect.'
      );
      return;
    }

    setSignedInEmail(invitation.invitedEmail);
    setPassword('');
    setStep('review');
    router.refresh();
  }

  async function switchAccount() {
    setSubmitting(true);
    await signOut();
    setSubmitting(false);
    setSignedInEmail(null);
    setStep('credentials');
    setError('');
    router.refresh();
  }

  async function accept() {
    setError('');
    setSubmitting(true);
    const response = await fetch(`/api/v1/invitations/${token}/accept`, {
      method: 'POST',
      headers: { 'X-Request-ID': crypto.randomUUID() },
    });
    const body = (await response.json().catch(() => null)) as
      | { error?: string; redirectTo?: string }
      | null;
    setSubmitting(false);

    if (!response.ok || !body?.redirectTo) {
      setError(
        response.status === 401
          ? 'Your session expired. Sign in and try again.'
          : 'This invitation can no longer be accepted.'
      );
      if (response.status === 401) {
        setSignedInEmail(null);
        setStep('credentials');
      }
      return;
    }

    setRedirectTo(body.redirectTo);
    setStep('active');
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-[#f5f7f6]">
      <section className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="rounded-lg border bg-white p-6 shadow-sm">
          {step === 'credentials' ? (
            <form className="grid gap-4" onSubmit={authenticate}>
              <KeyRound className="size-8 text-teal-700" />
              <div>
                <h1 className="text-2xl font-semibold">
                  Join {invitation.organization.name}
                </h1>
                <p className="mt-2 text-sm leading-6 text-zinc-600">
                  Sign in to the invited account or create it to continue.
                </p>
              </div>
              <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1">
                <Button
                  onClick={() => setAuthMode('sign-in')}
                  type="button"
                  variant={authMode === 'sign-in' ? 'secondary' : 'ghost'}
                >
                  Sign in
                </Button>
                <Button
                  onClick={() => setAuthMode('sign-up')}
                  type="button"
                  variant={authMode === 'sign-up' ? 'secondary' : 'ghost'}
                >
                  Create account
                </Button>
              </div>
              {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : null}
              {authMode === 'sign-up' ? (
                <div className="grid gap-2">
                  <Label htmlFor="invitation-name">Name</Label>
                  <Input
                    autoComplete="name"
                    id="invitation-name"
                    onChange={(event) => setName(event.target.value)}
                    required
                    value={name}
                  />
                </div>
              ) : null}
              <div className="grid gap-2">
                <Label htmlFor="invitation-email">Email</Label>
                <Input
                  id="invitation-email"
                  readOnly
                  type="email"
                  value={invitation.invitedEmail}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="invitation-password">Password</Label>
                <Input
                  autoComplete={authMode === 'sign-up' ? 'new-password' : 'current-password'}
                  id="invitation-password"
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type="password"
                  value={password}
                />
              </div>
              <Button disabled={submitting} type="submit">
                {submitting
                  ? 'Checking account…'
                  : authMode === 'sign-up'
                    ? 'Create account and continue'
                    : 'Sign in and continue'}
              </Button>
            </form>
          ) : null}

          {step === 'review' ? (
            <div className="grid gap-4">
              <FileText className="size-8 text-teal-700" />
              <div>
                <h1 className="text-2xl font-semibold">Review access</h1>
                <p className="mt-2 text-sm leading-6 text-zinc-600">
                  Accepting creates an active membership with the access below.
                </p>
              </div>
              {!sessionMatchesInvitation ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  This invitation is for {invitation.invitedEmail}, but you are
                  signed in as {signedInEmail}.
                </div>
              ) : null}
              {error ? <p className="text-sm text-red-600" role="alert">{error}</p> : null}
              <InvitationDetails invitation={invitation} />
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={!sessionMatchesInvitation || submitting}
                  onClick={() => void accept()}
                >
                  {submitting ? 'Accepting…' : 'Accept invitation'}
                </Button>
                {!sessionMatchesInvitation ? (
                  <Button
                    disabled={submitting}
                    onClick={() => void switchAccount()}
                    variant="outline"
                  >
                    <LogOut className="size-4" />Switch account
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === 'active' ? (
            <div className="grid gap-4">
              <CheckCircle2 className="size-9 text-emerald-700" />
              <h1 className="text-2xl font-semibold">Access activated</h1>
              <p className="text-sm leading-6 text-zinc-600">
                Your membership in {invitation.organization.name} is active.
              </p>
              <Button asChild>
                <Link href={redirectTo}>Open organization workspace</Link>
              </Button>
            </div>
          ) : null}
        </div>

        <aside className="h-fit rounded-lg border bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Invitation details</h2>
          <div className="mt-4">
            <InvitationDetails invitation={invitation} compact />
          </div>
        </aside>
      </section>
    </main>
  );
}

function InvitationDetails({
  invitation,
  compact = false,
}: {
  invitation: InvitationClaimModel;
  compact?: boolean;
}) {
  return (
    <dl className={compact ? 'grid gap-3 text-sm' : 'grid gap-3 rounded-md border bg-zinc-50 p-4 text-sm'}>
      <Detail label="Organization" value={invitation.organization.name} />
      <Detail label="Role" value={invitation.role.name} />
      <Detail label="Scope" value={scopeLabel(invitation.accessScopeType)} />
      <Detail
        label="Expires"
        value={new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(invitation.expiresAt))}
      />
    </dl>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-1 font-medium text-zinc-900">{value}</dd>
    </div>
  );
}

function StateMessage({
  title,
  body,
  href,
}: {
  title: string;
  body: string;
  href?: string;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7f6] p-4">
      <div className="max-w-md rounded-lg border bg-white p-6 text-center shadow-sm">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-600">{body}</p>
        {href ? (
          <Button asChild className="mt-5">
            <Link href={href}>Open organization workspace</Link>
          </Button>
        ) : null}
      </div>
    </main>
  );
}

function scopeLabel(scope: InvitationClaimModel['accessScopeType']) {
  if (scope === 'all_governed') return 'Organization and all governed distributors';
  if (scope === 'selected_distributors') return 'Organization and selected distributors';
  return 'Organization only';
}
