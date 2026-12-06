import SellerLogout from "./SellerLogout";
import Link from "next/link";
type Props = {
  businessName: string;
  description: string;
  country: string;
  membership: {
    free_starts_at: string | null;
    free_expires_at: string | null;
    extension_until: string | null;
  } | null;
  demo?: boolean;
};
export default function SellerDashboardView({
  businessName,
  description,
  country,
  membership,
  demo = false,
}: Props) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">
          {businessName || "Seller dashboard"}
        </h1>
        {demo ? (
          <Link
            href="/?view=login"
            className="text-sm text-melon-700 underline"
          >
            Leave demo session
          </Link>
        ) : (
          <SellerLogout />
        )}
      </div>
      <div className="mt-8 grid gap-10 md:grid-cols-[200px_1fr]">
        <nav
          aria-label="Seller dashboard"
          className="flex flex-col items-start gap-4"
        >
          <a href="#overview" className="font-semibold text-melon-700">
            Overview
          </a>
          <a href="#profile">Business profile</a>
          {["Storefront", "Products", "Orders", "Analytics"].map((v) => (
            <span key={v} aria-disabled="true" className="text-zinc-400">
              {v} <small>Coming later</small>
            </span>
          ))}
          <a href="#membership">Membership</a>
          <span aria-disabled="true" className="text-zinc-400">
            Payment account <small>Coming later</small>
          </span>
          <a href={demo ? "/?view=reset" : "/seller/reset-password"}>
            Settings
          </a>
        </nav>
        <div className="space-y-10">
          <section id="overview">
            <h2 className="text-xl font-semibold">Welcome to Melon</h2>
            <p className="mt-3 leading-7 text-zinc-600">
              Your business is approved for our pre-launch marketplace.
              Purchasing, product listings and payments are not available yet.
            </p>
          </section>
          <section id="profile" className="border-t border-zinc-200 pt-6">
            <h2 className="text-xl font-semibold">Business profile</h2>
            <p className="mt-3 whitespace-pre-wrap">{description}</p>
            <p className="mt-3 text-sm text-zinc-600">
              Registered in {country === "CA" ? "Canada" : "the United States"}.
              Certifications are self-reported and not verified by Melon.
            </p>
          </section>
          <section id="membership" className="border-t border-zinc-200 pt-6">
            <h2 className="text-xl font-semibold">
              Your first 3 months are on us.
            </h2>
            <p className="mt-3">
              No credit card required. No subscription required.
            </p>
            <p className="mt-3 text-zinc-600">
              Free throughout pre-launch. Your free commercial membership starts
              on launch or your approval date, whichever is later. No automatic
              paid enrollment.
            </p>
            {membership?.free_starts_at && (
              <p className="mt-3">
                Free period:{" "}
                {new Date(membership.free_starts_at).toLocaleDateString(
                  "en-CA",
                )}{" "}
                to{" "}
                {new Date(
                  membership.extension_until ?? membership.free_expires_at!,
                ).toLocaleDateString("en-CA")}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
