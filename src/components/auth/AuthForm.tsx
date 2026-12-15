"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { signIn, signUp } from "@/app/actions/auth";
import type { ActionResult } from "@/lib/money";
import { brand } from "@/lib/brand";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const params = useSearchParams();
  const action = mode === "login" ? signIn : signUp;
  const [state, formAction] = useActionState<ActionResult | null, FormData>(action, null);
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    if (state?.ok) {
      const next = params.get("next") || "/";
      router.replace(next);
      router.refresh();
    }
  }, [state, router, params]);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[420px] flex-col items-center justify-center px-5 py-10">
      <div className="mb-6 flex flex-col items-center gap-2">
        <img
          src="/brand/logo.jpg"
          alt={brand.name}
          className="h-14 w-14 rounded-2xl object-cover ring-1 ring-border"
        />
        <span className="font-semibold">{brand.name}</span>
      </div>

      <div className="card w-full p-6">
        <h1 className="text-2xl font-bold">
          {mode === "login" ? "Welcome back" : "Create account"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "login"
            ? "Sign in with the username you registered."
            : `Get a ${brand.currency} 500 deposit bonus the moment you top up.`}
        </p>

        <form action={formAction} className="mt-5 space-y-4">
          {mode === "register" && (
            <Field name="name" label="Names" placeholder="Your full name" />
          )}
          <Field name="username" label="Username" placeholder="e.g. jamie_bondd" />

          <div>
            <label className="eyebrow mb-1 block">Password</label>
            <div className="relative">
              <input
                type={showPw ? "text" : "password"}
                name="password"
                required
                minLength={6}
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 pr-16 outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground"
              >
                {showPw ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {mode === "register" && (
            <div>
              <label className="eyebrow mb-1 block">Referral code</label>
              <input
                type="text"
                name="referral_code"
                defaultValue={params.get("code") ?? ""}
                placeholder="Optional"
                className="w-full rounded-lg border border-border bg-background px-3 py-2.5 uppercase outline-none focus:ring-2 focus:ring-primary"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Optional, but your inviter only earns commission if you enter it now.
              </p>
            </div>
          )}

          {state && !state.ok && (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
          >
            {mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {mode === "login" ? (
            <>
              Don&apos;t have an account?{" "}
              <Link href="/register" className="font-semibold text-accent">
                Sign up
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-accent">
                Sign in
              </Link>
            </>
          )}
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          New here?{" "}
          <Link href="/welcome" className="font-semibold text-accent">
            See how {brand.shortName} works
          </Link>
        </p>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          📲{" "}
          <Link href="/download" className="font-semibold text-accent">
            Get the app
          </Link>{" "}
          — install it on your home screen
        </p>
      </div>
    </div>
  );
}

function Field({ name, label, placeholder }: { name: string; label: string; placeholder?: string }) {
  return (
    <div>
      <label className="eyebrow mb-1 block">{label}</label>
      <input
        name={name}
        required
        placeholder={placeholder}
        className="w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary"
      />
    </div>
  );
}
