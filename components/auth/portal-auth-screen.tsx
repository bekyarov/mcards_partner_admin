"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { authClient, signIn, signOut, signUp } from "@/lib/auth-client";
import {
  canAccessPortal,
  portalConfig,
  safeCallbackUrl,
  type Portal,
} from "@/lib/auth/portals";
import { MCardsLogo } from "@/components/shared/mcards-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "sign-in" | "create-account" | "recovery" | "recovery-sent";

const portalIcons = {
  user: CreditCard,
  partner: Building2,
  network: UsersRound,
} satisfies Record<Portal, typeof CreditCard>;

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
  const PortalIcon = portalIcons[portal];
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(initialError ?? "");

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setError("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      if (mode === "recovery") {
        const result = await authClient.requestPasswordReset({
          email,
          redirectTo: `/reset-password?portal=${portal}`,
        });

        if (result.error) {
          setError(result.error.message || "We could not start password recovery.");
          return;
        }

        setMode("recovery-sent");
        return;
      }

      if (mode === "create-account") {
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }

        const result = await signUp.email({ name, email, password });
        if (result.error) {
          setError(result.error.message || "We could not create your account.");
          return;
        }

        router.replace(safeCallbackUrl(callbackUrl) ?? config.homePath);
        router.refresh();
        return;
      }

      const result = await signIn.email({ email, password, rememberMe });
      if (result.error) {
        setError(result.error.message || "The email or password is incorrect.");
        return;
      }

      const role = result.data?.user.role;
      if (!canAccessPortal(portal, role)) {
        await signOut();
        setError(`This account does not have access to the ${config.label} portal.`);
        return;
      }

      router.replace(safeCallbackUrl(callbackUrl) ?? config.homePath);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[minmax(0,1.08fr)_minmax(460px,0.92fr)]">
      <section className="relative hidden overflow-hidden bg-[#122e42] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-70" aria-hidden="true">
          <div className="absolute -left-32 top-1/4 size-[430px] rounded-full bg-[#1d8a79]/50 blur-3xl" />
          <div className="absolute -right-24 bottom-[-80px] size-[420px] rounded-full bg-[#eaa64b]/35 blur-3xl" />
          <div className="absolute right-24 top-20 size-48 rounded-full border border-white/10" />
          <div className="absolute right-40 top-36 size-48 rounded-full border border-white/10" />
        </div>

        <Link href="/" className="relative z-10 inline-flex w-fit rounded bg-white px-4 py-3" aria-label="mCards home">
          <MCardsLogo className="h-7 w-[138px]" color="#122e42" />
        </Link>

        <div className="relative z-10 max-w-xl pb-8">
          <div className="mb-7 grid size-14 place-items-center rounded-xl border border-white/20 bg-white/10 backdrop-blur">
            <PortalIcon className="size-7" />
          </div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#8bd2c6]">{config.label} portal</p>
          <h1 className="mt-4 text-5xl font-semibold leading-[1.08] tracking-[-0.04em]">{config.title}</h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-white/70">{config.description}</p>
          <div className="mt-10 grid gap-3 text-sm text-white/80 sm:grid-cols-2">
            {portalBenefits(portal).map((benefit) => (
              <div className="flex items-center gap-3" key={benefit}>
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/10"><Check className="size-3.5" /></span>
                {benefit}
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-white/45">Secure access powered by mCards</p>
      </section>

      <section className="flex min-h-screen flex-col bg-[#f7f9f8]">
        <header className="flex items-center justify-between px-5 py-5 sm:px-9">
          <Link href="/" className="rounded bg-white px-3 py-2 shadow-sm lg:hidden" aria-label="mCards home">
            <MCardsLogo className="h-6 w-[118px]" color="#122e42" />
          </Link>
          <div className="ml-auto flex items-center gap-2 text-sm text-zinc-500">
            <ShieldCheck className="size-4 text-emerald-700" />
            Secure sign in
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-10">
          <div className="w-full max-w-md">
            <PortalSwitcher activePortal={portal} />

            {mode === "recovery-sent" ? (
              <RecoveryConfirmation email={email} onBack={() => switchMode("sign-in")} />
            ) : (
              <>
                <div className="mt-9">
                  <p className="text-sm font-semibold text-teal-700">{config.label}</p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-zinc-950">
                    {mode === "create-account" ? "Create your account" : mode === "recovery" ? "Reset your password" : "Welcome back"}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-500">
                    {mode === "create-account"
                      ? "Create a cardholder account to continue."
                      : mode === "recovery"
                        ? "Enter your email and we’ll send you a secure reset link."
                        : "Enter your account details to continue."}
                  </p>
                </div>

                <form className="mt-7 grid gap-5" onSubmit={submit}>
                  {mode === "create-account" ? (
                    <div className="grid gap-2">
                      <Label htmlFor={`${portal}-name`}>Full name</Label>
                      <Input id={`${portal}-name`} autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" />
                    </div>
                  ) : null}

                  <div className="grid gap-2">
                    <Label htmlFor={`${portal}-email`}>Email address</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                      <Input id={`${portal}-email`} className="h-11 pl-10" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" />
                    </div>
                  </div>

                  {mode !== "recovery" ? (
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor={`${portal}-password`}>Password</Label>
                        {mode === "sign-in" ? (
                          <button className="text-xs font-semibold text-teal-700 hover:text-teal-800" type="button" onClick={() => switchMode("recovery")}>Forgot password?</button>
                        ) : null}
                      </div>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                        <Input id={`${portal}-password`} className="h-11 px-10" type={showPassword ? "text" : "password"} autoComplete={mode === "create-account" ? "new-password" : "current-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
                        <button className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
                          {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {mode === "create-account" ? (
                    <div className="grid gap-2">
                      <Label htmlFor={`${portal}-confirm-password`}>Confirm password</Label>
                      <Input id={`${portal}-confirm-password`} className="h-11" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
                    </div>
                  ) : null}

                  {mode === "sign-in" ? (
                    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-zinc-600">
                      <input className="size-4 rounded border-zinc-300 accent-teal-700" type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />
                      Keep me signed in
                    </label>
                  ) : null}

                  {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p> : null}

                  <Button className="h-11 w-full bg-[#122e42] hover:bg-[#183b54]" disabled={isLoading} type="submit">
                    {isLoading ? "Please wait…" : mode === "create-account" ? "Create account" : mode === "recovery" ? "Send reset link" : "Sign in"}
                    {!isLoading ? <ArrowRight className="size-4" /> : null}
                  </Button>
                </form>

                <div className="mt-6 text-center text-sm text-zinc-500">
                  {mode === "recovery" ? (
                    <button className="font-semibold text-zinc-900 hover:underline" type="button" onClick={() => switchMode("sign-in")}>Back to sign in</button>
                  ) : portal === "user" ? (
                    <p>
                      {mode === "sign-in" ? "New to mCards? " : "Already have an account? "}
                      <button className="font-semibold text-teal-700 hover:underline" type="button" onClick={() => switchMode(mode === "sign-in" ? "create-account" : "sign-in")}>
                        {mode === "sign-in" ? "Create an account" : "Sign in"}
                      </button>
                    </p>
                  ) : (
                    <p>Admin accounts are created by invitation. Contact your account owner if you need access.</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

function PortalSwitcher({ activePortal }: { activePortal: Portal }) {
  return (
    <nav className="grid grid-cols-3 rounded-lg border border-zinc-200 bg-white p-1 shadow-sm" aria-label="Choose portal">
      {(Object.keys(portalConfig) as Portal[]).map((portal) => {
        const config = portalConfig[portal];
        return (
          <Link
            className={`rounded-md px-2 py-2.5 text-center text-xs font-semibold transition-colors ${portal === activePortal ? "bg-[#e9f3f1] text-teal-800" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800"}`}
            href={config.entryPath}
            key={portal}
          >
            {config.label}
          </Link>
        );
      })}
    </nav>
  );
}

function RecoveryConfirmation({ email, onBack }: { email: string; onBack: () => void }) {
  return (
    <div className="mt-10 rounded-xl border border-zinc-200 bg-white p-7 text-center shadow-sm">
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-700"><Mail className="size-5" /></div>
      <h2 className="mt-5 text-2xl font-semibold tracking-[-0.02em]">Check your inbox</h2>
      <p className="mt-3 text-sm leading-6 text-zinc-500">If an account exists for <span className="font-medium text-zinc-800">{email}</span>, we sent a password reset link.</p>
      <Button className="mt-6 w-full" variant="outline" onClick={onBack}>Back to sign in</Button>
    </div>
  );
}

function portalBenefits(portal: Portal) {
  if (portal === "partner") return ["Network-wide reporting", "Organization onboarding", "Brand governance", "Role-based access"];
  if (portal === "network") return ["Cardholder management", "Campaign tools", "Live activity", "Brand controls"];
  return ["Digital card access", "Rewards and benefits", "Account activity", "Secure profile"];
}
