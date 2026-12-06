"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import SellerFrame, { OnboardingProgress } from "./SellerFrame";
export const control =
  "mt-2 w-full rounded-md border border-zinc-300 bg-white px-3 py-3 text-base focus:outline-melon-700";
export const primary =
  "inline-flex items-center justify-center rounded-md bg-melon-700 px-6 py-3 font-semibold text-white hover:bg-melon-800 disabled:opacity-50";
export default function AuthForm({
  mode,
  enabled,
  demo = false,
  account,
}: {
  mode: "register" | "login" | "recover" | "reset";
  enabled: boolean;
  demo?: boolean;
  account?: { id: string; email: string };
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(e.currentTarget);
    if (demo) {
      form.delete("password");
      form.delete("confirm");
    }
    try {
      const response = await fetch("/api/seller/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action:
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
            "resend"
              ? "resend"
              : mode,
          ...Object.fromEntries(form),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (data.redirect) window.location.assign(data.redirect);
      else setMessage(data.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const title = {
    register: "Create your account",
    login: "Welcome back",
    recover: "Reset your password",
    reset: "Choose a new password",
  }[mode];
  return (
    <SellerFrame account login={mode === "login"}>
      {mode === "register" ? (
        <OnboardingProgress current={1} />
      ) : (
        <p className="seller-eyebrow mb-4">MELON SELLERS</p>
      )}
      <h1>{title}</h1>
      <p className="seller-intro">
        {
          {
            register: "Start your journey as a Melon seller.",
            login: "Sign in to continue growing your business.",
            recover:
              "Enter your email and we will send a secure recovery link.",
            reset: "Choose a strong password to keep your account secure.",
          }[mode]
        }
      </p>
      {!enabled ? (
        <p className="mt-6" role="status">
          Seller registration is not open yet. Please check back soon.
        </p>
      ) : (
        <form onSubmit={submit} className="seller-auth-form">
          {mode === "reset" && account && (
            <>
              <p>Changing password for <strong>{account.email}</strong></p>
              <input type="hidden" name="accountId" value={account.id} />
              <label className="block">
                Current password (not needed when using a recovery email)
                <input className={control} name="currentPassword" type="password" autoComplete="current-password" maxLength={128} />
              </label>
            </>
          )}
          {mode === "register" && (
            <label className="block">
              Full name
              <input
                className={control}
                name="name"
                defaultValue={demo ? "Demo Seller" : undefined}
                required
                maxLength={160}
                autoComplete="name"
                placeholder="Your full name"
              />
            </label>
          )}
          {mode !== "reset" && (
            <label className="block">
              Email address
              <input
                className={control}
                name="email"
                defaultValue={demo ? "seller@example.com" : undefined}
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder="you@business.com"
              />
            </label>
          )}
          {mode !== "recover" && (
            <label className="block">
              Password
              <input
                className={control}
                name="password"
                type="password"
                defaultValue={demo ? "MelonDemo123!" : undefined}
                placeholder={
                  mode === "login" ? "Enter your password" : "Create a password"
                }
                required
                minLength={mode === "login" ? 1 : 12}
                maxLength={128}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
              />
              {mode !== "login" && (
                <span className="seller-hint">At least 12 characters.</span>
              )}
            </label>
          )}
          {(mode === "register" || mode === "reset") && (
            <label className="block">
              Confirm password
              <input
                className={control}
                name="confirm"
                type="password"
                defaultValue={demo ? "MelonDemo123!" : undefined}
                placeholder="Re-enter your password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
          )}
          <div className="hidden" aria-hidden="true">
            <input name="website" tabIndex={-1} autoComplete="off" />
          </div>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-melon-700">
              {message}
            </p>
          )}
          <button className="seller-primary" disabled={busy}>
            {busy
              ? "Please wait..."
              : {
                  register: "Create account",
                  login: "Sign in",
                  recover: "Send recovery email",
                  reset: "Save password",
                }[mode]}
          </button>
          {mode === "login" && (
            <button
              type="submit"
              value="resend"
              formNoValidate
              disabled={busy}
              className="seller-resend"
            >
              Resend verification email
            </button>
          )}
        </form>
      )}
      {mode === "register" && (
        <p className="seller-legal">
          By continuing, you agree to our <Link href="/terms">Terms</Link> and{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>
      )}
      <div className="seller-auth-links">
        {mode === "login" ? (
          <Link href="/seller/forgot-password">Forgot password?</Link>
        ) : (
          mode !== "register" && (
            <Link href="/seller/login">Back to sign in</Link>
          )
        )}
      </div>
    </SellerFrame>
  );
}
