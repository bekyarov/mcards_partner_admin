"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { portalConfig, type Portal } from "@/lib/auth/portals";
import { MCardsLogo } from "@/components/shared/mcards-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm({ token, portal }: { token?: string; portal: Portal }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  const requestReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `/reset-password?portal=${portal}`,
      });
      if (result.error) {
        setError("The reset request could not be sent. Please try again.");
        return;
      }
      setComplete(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setIsLoading(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) {
        setError(result.error.message || "This password reset link is invalid or has expired.");
        return;
      }
      setComplete(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7f6] px-5 py-12">
      <div className="w-full max-w-md">
        <Link href={portalConfig[portal].entryPath} className="mx-auto block w-fit rounded bg-white px-4 py-3 shadow-sm" aria-label="mCards sign in">
          <MCardsLogo className="h-7 w-[138px]" color="#122e42" />
        </Link>
        <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-7 shadow-sm sm:p-9">
          {complete ? (
            <div className="text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 className="size-6" /></div>
              <h1 className="mt-5 text-2xl font-semibold">{token ? "Password updated" : "Check your email"}</h1>
              <p className="mt-3 text-sm leading-6 text-zinc-500">
                {token
                  ? `Your new password is ready. You can now sign in to the ${portalConfig[portal].label} portal.`
                  : "If an active account exists for that address, we sent a secure password reset link."}
              </p>
              <Button className="mt-6 w-full" asChild><Link href={portalConfig[portal].entryPath}>Return to sign in</Link></Button>
            </div>
          ) : !token ? (
            <>
              <div className="grid size-11 place-items-center rounded-lg bg-[#e9f3f1] text-teal-800"><KeyRound className="size-5" /></div>
              <h1 className="mt-5 text-2xl font-semibold tracking-[-0.02em]">Reset your password</h1>
              <p className="mt-2 text-sm leading-6 text-zinc-500">Enter your account email and we’ll send a single-use reset link.</p>
              <form className="mt-7 grid gap-5" onSubmit={requestReset}>
                <div className="grid gap-2">
                  <Label htmlFor="reset-email">Email</Label>
                  <Input id="reset-email" autoComplete="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                </div>
                {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p> : null}
                <Button className="h-11 w-full bg-[#122e42] hover:bg-[#183b54]" disabled={isLoading} type="submit">{isLoading ? "Sending…" : "Send reset link"}</Button>
              </form>
            </>
          ) : (
            <>
              <div className="grid size-11 place-items-center rounded-lg bg-[#e9f3f1] text-teal-800"><KeyRound className="size-5" /></div>
              <h1 className="mt-5 text-2xl font-semibold tracking-[-0.02em]">Choose a new password</h1>
              <p className="mt-2 text-sm leading-6 text-zinc-500">Use at least eight characters and avoid a password you use elsewhere.</p>
              <form className="mt-7 grid gap-5" onSubmit={submit}>
                <div className="grid gap-2">
                  <Label htmlFor="new-password">New password</Label>
                  <div className="relative">
                    <Input id="new-password" className="h-11 pr-10" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
                    <button className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="confirm-new-password">Confirm new password</Label>
                  <Input id="confirm-new-password" className="h-11" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
                </div>
                {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p> : null}
                <Button className="h-11 w-full bg-[#122e42] hover:bg-[#183b54]" disabled={isLoading || !token} type="submit">{isLoading ? "Updating…" : "Update password"}</Button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
