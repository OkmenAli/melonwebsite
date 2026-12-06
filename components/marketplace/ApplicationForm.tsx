"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  certifications,
  emptyApplication,
  type ApplicationInput,
} from "../../lib/marketplace/phase1";
import { control } from "./AuthForm";
import SellerFrame, { OnboardingProgress } from "./SellerFrame";
const steps = [
  "Business information",
  "Business profile",
  "Marketplace availability",
  "Review and submit",
];
export default function ApplicationForm() {
  const router = useRouter();
  const [details, setDetails] = useState<ApplicationInput>(emptyApplication);
  const [version, setVersion] = useState(1);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [terms, setTerms] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/seller/application", { signal: controller.signal })
      .then(async (r) => {
        const v = await r.json();
        if (!r.ok) throw new Error(v.error);
        if (
          v.application &&
          !["draft", "additional_information_required"].includes(
            v.application.status,
          )
        ) {
          router.replace("/seller/application-status");
          return;
        }
        setDetails({
          ...emptyApplication,
          representativeName: v.name,
          email: v.email,
          ...v.application?.details,
        });
        setVersion(v.application?.version ?? 1);
        setSaved(!!v.application);
        setReady(true);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => controller.abort();
  }, [router]);
  function change<K extends keyof ApplicationInput>(
    key: K,
    value: ApplicationInput[K],
  ) {
    setDetails((d) => ({ ...d, [key]: value }));
    setMessage("");
  }
  function field(
    key: keyof ApplicationInput,
    label: string,
    optional = false,
    type = "text",
  ) {
    return (
      <label className="block" key={key}>
        {label}
        {optional ? " (optional)" : " *"}
        <input
          type={type}
          value={String(details[key])}
          onChange={(e) => change(key, e.target.value as never)}
          className={control}
          maxLength={key === "website" || key === "social" ? 500 : 250}
          autoComplete={key === "email" ? "email" : undefined}
        />
      </label>
    );
  }
  async function save(submit = false) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/seller/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ details, version, submit, terms }),
      });
      const v = await r.json();
      if (!r.ok) throw new Error(v.error);
      setVersion(v.application.version);
      setSaved(true);
      if (submit) {
        router.push("/seller/application-status");
        router.refresh();
      } else setMessage("Draft saved. You can return to it later.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > 4 * 1024 * 1024)
        throw new Error("Choose an image smaller than 4 MB.");
      const r = await fetch("/api/seller/logo", {
        method: "POST",
        headers: {
          "Content-Type": file.type,
          "x-application-version": String(version),
        },
        body: file,
      });
      const v = await r.json();
      if (!r.ok) throw new Error(v.error);
      setVersion(v.version);
      setMessage("Logo uploaded privately for review.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <SellerFrame signedIn>
      <p className="seller-eyebrow mb-3">LET&apos;S GET TO KNOW YOUR BUSINESS</p>
      <h1>Your business application</h1>
      <p className="seller-intro">
        A few details to help us welcome your business to Melon. Required fields
        are marked *.
      </p>
      <OnboardingProgress
        current={step + 2}
        onStep={setStep}
        busy={!ready || busy}
      />
      {!ready && !error && <p role="status">Loading your application...</p>}
      {ready && (
        <div className="seller-form-fields space-y-6" aria-busy={busy}>
          <h2 className="text-xl font-semibold">{steps[step]}</h2>
          {step === 0 && (
            <div className="grid">
              <fieldset className="seller-field-group">
                <legend>Your business</legend>
                {field("businessName", "Business name")}
                <label>
                  Business type *
                  <select
                    className={control}
                    value={details.businessType}
                    onChange={(e) =>
                      change(
                        "businessType",
                        e.target.value as ApplicationInput["businessType"],
                      )
                    }
                  >
                    <option value="">Select</option>
                    <option>Farm</option>
                    <option>Small business</option>
                  </select>
                </label>
              </fieldset>
              <fieldset className="seller-field-group">
                <legend>Business contact</legend>
                {field("representativeName", "Representative's full name")}
                {field("position", "Representative's position")}
                {field("email", "Contact email", false, "email")}
                {field("phone", "Phone number", false, "tel")}
              </fieldset>
              <fieldset className="seller-field-group">
                <legend>Business address</legend>
                <label>
                  Business registration country *
                  <select
                    aria-label="Business registration country"
                    className={control}
                    value={details.country}
                    onChange={(e) =>
                      change("country", e.target.value as "CA" | "US")
                    }
                  >
                    <option value="CA">Canada</option>
                    <option value="US">United States</option>
                  </select>
                </label>
                {field("address", "Street address")}
                {field("address2", "Apartment, suite or unit", true)}
                {field("city", "City")}
                {field(
                  "region",
                  details.country === "CA" ? "Province / territory" : "State",
                )}
                {field(
                  "postalCode",
                  details.country === "CA" ? "Postal code" : "ZIP code",
                )}
              </fieldset>
              <fieldset className="seller-field-group">
                <legend>Find you online</legend>
                {field("website", "Website", true, "url")}
                <label className="block">
                  Social media accounts (optional)
                  <textarea
                    className={control}
                    rows={3}
                    maxLength={2500}
                    value={details.social}
                    onChange={(e) => change("social", e.target.value)}
                  />
                  <span className="text-sm text-zinc-500">
                    Up to five HTTPS links, one per line.
                  </span>
                </label>
              </fieldset>
            </div>
          )}
          {step === 1 && (
            <>
              <label className="block">
                Business description *
                <textarea
                  rows={6}
                  maxLength={3000}
                  className={control}
                  value={details.description}
                  onChange={(e) => change("description", e.target.value)}
                />
              </label>
              <label className="block">
                Business logo (optional)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!saved || busy}
                  className="mt-3 block max-w-full text-sm"
                  onChange={(e) => void upload(e.target.files?.[0])}
                />
                <span className="mt-2 block text-sm text-zinc-500">
                  PNG, JPEG or WebP, up to 4 MB.{" "}
                  {!saved && "Save your draft to upload a logo."}
                </span>
              </label>
              <fieldset>
                <legend className="mb-3">
                  Certifications (optional, self-reported)
                </legend>
                <div className="grid grid-cols-2 gap-3">
                  {certifications.map((c) => (
                    <label className="flex items-center gap-2" key={c}>
                      <input
                        type="checkbox"
                        checked={details.certifications.includes(c)}
                        onChange={(e) =>
                          change(
                            "certifications",
                            e.target.checked
                              ? [...details.certifications, c]
                              : details.certifications.filter((v) => v !== c),
                          )
                        }
                      />
                      {c}
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="seller-hint">
                Certification claims are self-reported, not verified by Melon.
              </p>
              {details.certifications.includes("Other") &&
                field("otherCertification", "Other certification")}
            </>
          )}
          {step === 2 && (
            <fieldset>
              <legend className="mb-4">Where can your business ship? *</legend>
              {(["CA", "US"] as const).map((c) => (
                <label key={c} className="seller-choice">
                  <input
                    type="checkbox"
                    checked={details.shipsTo.includes(c)}
                    onChange={(e) =>
                      change(
                        "shipsTo",
                        e.target.checked
                          ? [...details.shipsTo, c]
                          : details.shipsTo.filter((v) => v !== c),
                      )
                    }
                  />
                  <span>
                    <strong>
                      {c === "CA"
                        ? "Ships to Canada"
                        : "Ships to the United States"}
                    </strong>
                    <small>
                      {c === "CA"
                        ? "Canadian marketplace · CAD"
                        : "US marketplace · USD"}
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {step === 3 && (
            <>
              <dl className="seller-review divide-y divide-zinc-200">
                {Object.entries(details).map(([key, value]) => (
                  <div
                    className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]"
                    key={key}
                  >
                    <dt className="text-sm capitalize text-zinc-500">
                      {key.replace(/([A-Z])/g, " $1")}
                    </dt>
                    <dd className="break-words whitespace-pre-wrap">
                      {Array.isArray(value)
                        ? value.join(", ") || "None"
                        : value || "Not provided"}
                    </dd>
                  </div>
                ))}
              </dl>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                />
                <span>
                  I accept the{" "}
                  <Link
                    href="/sell#seller-terms"
                    target="_blank"
                    className="text-melon-700 underline"
                  >
                    seller application terms
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    className="text-melon-700 underline"
                  >
                    Privacy Policy
                  </Link>
                  . *
                </span>
              </label>
            </>
          )}
          <div className="seller-actions">
            <button
              className="seller-save"
              disabled={busy}
              onClick={() => void save(false)}
            >
              Save draft
            </button>
            {step > 0 && (
              <button
                className="seller-back"
                disabled={busy}
                onClick={() => setStep(step - 1)}
              >
                Back
              </button>
            )}
            {step < 3 ? (
              <button
                className="seller-primary"
                disabled={busy}
                onClick={() => setStep(step + 1)}
              >
                Continue
              </button>
            ) : (
              <button
                className="seller-primary"
                disabled={busy || !terms}
                onClick={() => void save(true)}
              >
                Submit application
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-5 text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-5 text-melon-700">
          {message}
        </p>
      )}
    </SellerFrame>
  );
}
