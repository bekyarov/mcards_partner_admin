"use client";

import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useSyncExternalStore } from "react";

function subscribeToUserAgent() {
  return () => {};
}

function getMCardsWebViewSnapshot() {
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes("mcards") || ua.includes("webview");
}

function getServerMCardsWebViewSnapshot() {
  return false;
}

export default function LoginPage() {
  const isMCardsWebView = useSyncExternalStore(
    subscribeToUserAgent,
    getMCardsWebViewSnapshot,
    getServerMCardsWebViewSnapshot,
  );

  if (isMCardsWebView) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Signing you in...</CardTitle>
          <CardDescription>
            Authenticating with your mCards account.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign In</CardTitle>
        <CardDescription>
          Enter your email and password to sign in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AuthForm mode="login" />
      </CardContent>
      <CardFooter className="justify-center">
        <p className="text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <Link href="/v1/register" className="underline underline-offset-4">
            Sign up
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
