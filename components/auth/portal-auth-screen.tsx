"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { portalConfig, safeCallbackUrl, type Portal } from "@/lib/auth/portals";
import { MCardsLogo } from "@/components/shared/mcards-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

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
  const enterPortal = () => {
    router.push(safeCallbackUrl(callbackUrl) ?? config.homePath);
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
            <CardTitle className="mt-4 text-2xl">Open portal</CardTitle>
            <CardDescription>Continue to the {config.label} workspace.</CardDescription>
          </CardHeader>

          <CardContent>
            {initialError ? <p role="alert" className="mb-4 text-sm text-destructive">{initialError}</p> : null}
            <Button className="w-full" onClick={enterPortal}>Continue as {config.label}</Button>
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
