import { z } from "zod";

export const countries = ["CA", "US"] as const;
export const statuses = [
  "draft",
  "submitted",
  "under_review",
  "additional_information_required",
  "approved",
  "rejected",
  "suspended",
] as const;
export const certifications = [
  "Halal",
  "Kosher",
  "Organic",
  "Non-GMO",
  "Gluten-free",
  "Other",
] as const;
export type Country = (typeof countries)[number];
export const currencyFor = (country: Country) =>
  country === "CA" ? "CAD" : "USD";
export const sellerTermsVersion = "phase1-2026-12-04";
const text = (max = 160) => z.string().trim().max(max).default("");
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return (
        u.protocol === "https:" && !u.username && !u.password && !!u.hostname
      );
    } catch {
      return false;
    }
  }, "Use a full HTTPS URL.")
  .default("");
export const applicationSchema = z
  .object({
    businessName: text(),
    businessType: z.enum(["", "Farm", "Small business"]).default(""),
    representativeName: text(),
    position: text(),
    email: text(254),
    phone: text(40),
    country: z.enum(countries),
    address: text(250),
    address2: text(250),
    city: text(),
    region: text(80),
    postalCode: text(20),
    website: link,
    social: z
      .string()
      .trim()
      .max(2500)
      .refine(
        (v) =>
          !v ||
          (v.split(/\r?\n/).length <= 5 &&
            v
              .split(/\r?\n/)
              .every((line) => link.safeParse(line.trim()).success)),
        "Use up to five HTTPS links, one per line.",
      )
      .default(""),
    description: text(3000),
    certifications: z.array(z.enum(certifications)).max(6).default([]),
    otherCertification: text(),
    shipsTo: z.array(z.enum(countries)).max(2).default([]),
  })
  .strict();
export type ApplicationInput = z.infer<typeof applicationSchema>;
export function validateSubmission(input: ApplicationInput) {
  const required: (keyof ApplicationInput)[] = [
    "businessName",
    "businessType",
    "representativeName",
    "position",
    "email",
    "phone",
    "address",
    "city",
    "region",
    "postalCode",
    "description",
  ];
  const missing = required.filter((key) => !input[key]);
  if (missing.length)
    return "Complete all required business fields before submitting.";
  if (!z.email().safeParse(input.email).success)
    return "Enter a valid contact email.";
  if (!/^[+\d ()\-.]{7,40}$/.test(input.phone))
    return "Enter a valid phone number.";
  if (
    !(
      input.country === "CA"
        ? /^[A-Z]\d[A-Z][ -]?\d[A-Z]\d$/i
        : /^\d{5}(-\d{4})?$/
    ).test(input.postalCode)
  )
    return "Enter a valid postal or ZIP code.";
  if (!input.shipsTo.length) return "Select at least one shipping country.";
  if (input.certifications.includes("Other") && !input.otherCertification)
    return "Describe your other certification.";
  return null;
}
export const emptyApplication: ApplicationInput = {
  businessName: "",
  businessType: "",
  representativeName: "",
  position: "",
  email: "",
  phone: "",
  country: "CA",
  address: "",
  address2: "",
  city: "",
  region: "",
  postalCode: "",
  website: "",
  social: "",
  description: "",
  certifications: [],
  otherCertification: "",
  shipsTo: [],
};
export const settingsSchema = z
  .object({
    country: z.enum(countries),
    monthly_minor: z.number().int().min(0).max(1000000).nullable(),
    annual_minor: z.number().int().min(0).max(10000000).nullable(),
    commission_bps: z.number().int().min(0).max(10000),
    free_months: z.number().int().min(0).max(36),
    launch_at: z.iso.datetime().nullable(),
  })
  .strict();
export function canTransition(from: string, to: string) {
  const transitions: Record<string, string[]> = {
    submitted: [
      "under_review",
      "additional_information_required",
      "approved",
      "rejected",
    ],
    under_review: ["additional_information_required", "approved", "rejected"],
    additional_information_required: ["under_review", "rejected"],
    approved: ["suspended"],
    suspended: ["approved", "rejected"],
    rejected: ["additional_information_required"],
  };
  return transitions[from]?.includes(to) ?? false;
}
