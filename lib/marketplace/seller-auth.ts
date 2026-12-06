import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { WaitlistError } from "../waitlist/core";
export type SellerAuth = Pick<
  SupabaseClient["auth"],
  | "signUp"
  | "signInWithPassword"
  | "resetPasswordForEmail"
  | "resend"
  | "getUser"
  | "updateUser"
  | "signOut"
>;
const schema = z
  .object({
    action: z.enum([
      "register",
      "login",
      "recover",
      "reset",
      "logout",
      "resend",
    ]),
    email: z.email().max(254).optional(),
    password: z.string().max(128).optional(),
    confirm: z.string().max(128).optional(),
    accountId: z.uuid().optional(),
    currentPassword: z.string().max(128).optional(),
    name: z.string().trim().min(1).max(160).optional(),
    website: z.string().max(0).optional(),
  })
  .strict();
export async function authenticateSeller(
  auth: SellerAuth,
  input: unknown,
  origin: string,
) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new WaitlistError(422, "Check your name, email and password.");
  const v = parsed.data;
  const callback = `${origin}/seller/confirm`;
  if (
    ["register", "reset"].includes(v.action) &&
    (!v.password || v.password.length < 12 || v.password !== v.confirm)
  )
    throw new WaitlistError(
      422,
      "Use at least 12 characters and make both passwords match.",
    );
  if (["register", "login", "recover", "resend"].includes(v.action) && !v.email)
    throw new WaitlistError(422, "Enter your email address.");
  if (v.action === "register") {
    if (!v.name) throw new WaitlistError(422, "Enter your full name.");
    const { error } = await auth.signUp({
      email: v.email!,
      password: v.password!,
      options: { data: { full_name: v.name }, emailRedirectTo: callback },
    });
    if (error)
      throw new WaitlistError(
        400,
        "Registration could not be completed. Try signing in or requesting a new verification email.",
      );
    return {
      message:
        "Check your email to verify your account. If you already have an account, sign in instead.",
    };
  }
  if (v.action === "login") {
    const { data, error } = await auth.signInWithPassword({
      email: v.email!,
      password: v.password ?? "",
    });
    if (error || !data.user?.email_confirmed_at) {
      // Do not retain a provider session if email confirmation is disabled upstream.
      if (data.user) await auth.signOut();
      throw new WaitlistError(
        401,
        "Unable to sign in. Check your details and verify your email.",
      );
    }
  } else if (v.action === "recover" || v.action === "resend") {
    const result =
      v.action === "recover"
        ? await auth.resetPasswordForEmail(v.email!, {
            redirectTo: `${callback}?next=reset`,
          })
        : await auth.resend({
            type: "signup",
            email: v.email!,
            options: { emailRedirectTo: callback },
          });
    if (result.error?.status === 429)
      throw new WaitlistError(
        429,
        "Please wait before requesting another email.",
      );
    if (result.error?.status && result.error.status >= 500)
      throw new WaitlistError(
        503,
        "Email delivery is unavailable. Please try again later.",
      );
    return {
      message:
        "If your account is eligible, an email will arrive shortly. Check your spam folder too.",
    };
  } else if (v.action === "reset") {
    const identity = await auth.getUser();
    if (identity.error || !identity.data.user?.email_confirmed_at)
      throw new WaitlistError(
        401,
        "Sign in or open a valid recovery link before changing your password.",
      );
    if (!v.accountId || v.accountId !== identity.data.user.id)
      throw new WaitlistError(409, "Your signed-in account changed. Reload this page before resetting your password.");
    const { error } = await auth.updateUser({ password: v.password!, ...(v.currentPassword ? { current_password: v.currentPassword } : {}) });
    if (error?.code === "current_password_required" || error?.code === "current_password_mismatch")
      throw new WaitlistError(400, "Enter your current password, or open a new password-recovery email if you forgot it.");
    if (error)
      throw new WaitlistError(
        400,
        "Unable to update your password. Request a new recovery email.",
      );
    const signedOut = await auth.signOut();
    if (signedOut.error)
      return { message: "Your password was saved, but sign-out could not be completed. Close this browser session and sign in with your new password." };
    return { message: "Your password has been saved. Sign in below using your new password." };
  } else if (v.action === "logout") {
    const { error } = await auth.signOut();
    if (error)
      throw new WaitlistError(503, "Unable to sign out. Please try again.");
  }
  return {
    redirect:
      v.action === "logout" ? "/seller/login" : "/seller/application-status",
  };
}
