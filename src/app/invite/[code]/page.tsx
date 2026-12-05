import { redirect } from "next/navigation";

/**
 * Referral landing: /invite/<CODE> rides the code into the register form.
 */
export default async function InviteLanding({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  redirect(`/register?code=${encodeURIComponent((code || "").toUpperCase())}`);
}
