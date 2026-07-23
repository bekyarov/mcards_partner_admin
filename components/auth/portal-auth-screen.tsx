"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { portalConfig, safeCallbackUrl, type Portal } from "@/lib/auth/portals";
import { MCardsLogo } from "@/components/shared/mcards-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn } from "@/lib/auth-client";

export function PortalAuthScreen({
  portal,
  callbackUrl,
  initialError,
}: {
  portal: Portal;
  callbackUrl?: string | null;
  initialError?: string | null;
}) {
  const router = useRouter();
  const config = portalConfig[portal];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError ?? "");
  const [submitting, setSubmitting] = useState(false);
  const destination = safeCallbackUrl(callbackUrl) ?? `/?portal=${portal}`;

  const enterPortal = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    const result = await signIn.email({
      email: email.trim(),
      password,
      callbackURL: destination,
    });
    setSubmitting(false);

    if (result.error) {
      setError("The email or password is incorrect.");
      return;
    }

    router.replace(destination);
    router.refresh();
  };

  return (
    <main className="app-theme flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mx-auto mb-6 block w-fit" aria-label="mCards home">
          <MCardsLogo className="h-7 w-[138px]" color="currentColor" />
        </Link>

        <Card>
          <CardHeader className="text-center">
            <PortalSwitcher activePortal={portal} />
            <CardTitle className="mt-4 text-2xl">Sign in</CardTitle>
            <CardDescription>Use your account to open an accessible {config.label} workspace.</CardDescription>
          </CardHeader>

          <CardContent>
            <form className="grid gap-4" onSubmit={enterPortal}>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              <div className="grid gap-2">
                <Label htmlFor="portal-email">Email</Label>
                <Input
                  id="portal-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="portal-password">Password</Label>
                  <Link className="text-xs font-medium text-zinc-600 hover:text-zinc-950" href={`/reset-password?portal=${portal}`}>
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="portal-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
              <Button className="w-full" disabled={submitting} type="submit">
                {submitting ? "Signing in…" : `Continue to ${config.label}`}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}

function PortalSwitcher({ activePortal }: { activePortal: Portal }) {
  return (
    <nav className="grid grid-cols-2 rounded-lg bg-muted p-1" aria-label="Choose portal">
      {(Object.keys(portalConfig) as Portal[]).map((portal) => (
        <Button
          asChild
          className="h-8"
          key={portal}
          size="sm"
          variant={portal === activePortal ? "secondary" : "ghost"}
        >
          <Link href={portalConfig[portal].entryPath}>{portalConfig[portal].label}</Link>
        </Button>
      ))}
    </nav>
  );
}
