"use server";

import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/money";

/**
 * Auth uses username-mapped-to-email so login is just handle + password.
 * The email domain is internal and never shown to the member. The legacy
 * "zeqonix" domain stays on purpose: every existing account's email embeds
 * it, so changing it would lock members out. Override via env if ever moved.
 */
const EMAIL_DOMAIN = process.env.SUPABASE_AUTH_EMAIL_DOMAIN ?? "auth.zeqonix.app";

function emailFor(username: string) {
  return `${username.toLowerCase().trim()}@${EMAIL_DOMAIN}`;
}

export async function signIn(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!username || !password) return { ok: false, error: "Enter your username and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: emailFor(username),
    password,
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  return { ok: true };
}

export async function signUp(prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const name = String(formData.get("name") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const code = String(formData.get("referral_code") ?? "").trim().toUpperCase();

  if (!name) return { ok: false, error: "Enter your names." };
  if (!/^[a-zA-Z0-9._]{3,20}$/.test(username))
    return { ok: false, error: "Username must be 3–20 characters: letters, numbers, dots or underscores." };
  if (password.length < 6) return { ok: false, error: "Use at least 6 characters for your password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: emailFor(username),
    password,
    options: {
      data: { name, username, referral_code: code || undefined },
    },
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  return { ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
