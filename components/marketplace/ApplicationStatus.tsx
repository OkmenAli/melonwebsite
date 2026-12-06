import Link from "next/link";
import SellerFrame from "./SellerFrame";
export type StatusApplication = {
  id?: string;
  status: string;
  review_message?: string;
  submitted_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  details?: { businessName?: string; email?: string };
};
const titles: Record<string, string> = {
  draft: "Your next chapter starts here.",
  submitted: "Your application is in.",
  under_review: "We are getting to know your business.",
  additional_information_required: "A few more details, please.",
  approved: "Your business is approved.",
  rejected: "An update on your application.",
  suspended: "Your account needs attention.",
};
const descriptions: Record<string, string> = {
  draft: "Complete your business details to introduce your business to Melon.",
  submitted:
    "Thank you for applying to sell on Melon. Your details have been saved and are ready for our team to review.",
  under_review:
    "Our team is reviewing your business information. You can return here to check your progress.",
  additional_information_required:
    "Our team has reviewed your application and needs a little more information before moving forward.",
  approved:
    "Welcome to Melon. Your seller dashboard is ready for you to build your storefront and add your first products.",
  rejected:
    "Our team has completed its review. Please read the details below or contact us with questions.",
  suspended:
    "Please review the details below and contact our team for the next steps.",
};
export default function ApplicationStatus({
  application,
}: {
  application: StatusApplication | null;
}) {
  const status = application?.status ?? "draft",
    editable = ["draft", "additional_information_required"].includes(status),
    approved = status === "approved";
  const date =
    application?.submitted_at ??
    application?.updated_at ??
    application?.created_at;
  return (
    <SellerFrame signedIn>
      <section className="seller-status">
        <p className="seller-status-label">
          Application status ·{" "}
          <span className="capitalize">{status.replaceAll("_", " ")}</span>
        </p>
        <h1>{titles[status] ?? "Your application status"}</h1>
        <p className="seller-intro">{descriptions[status]}</p>
        <dl className="seller-status-meta">
          <div>
            <dt>Business</dt>
            <dd>{application?.details?.businessName || "Your business"}</dd>
          </div>
          <div>
            <dt>{application?.submitted_at ? "Submitted" : "Last updated"}</dt>
            <dd>
              {date
                ? new Intl.DateTimeFormat("en-CA", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }).format(new Date(date))
                : "Not submitted yet"}
            </dd>
          </div>
          {application?.details?.email && (
            <div>
              <dt>Contact email</dt>
              <dd>{application.details.email}</dd>
            </div>
          )}
          {application?.id && (
            <div>
              <dt>Application reference</dt>
              <dd>{application.id.slice(0, 8).toUpperCase()}</dd>
            </div>
          )}
        </dl>
        {application?.review_message && (
          <div className="seller-status-note">
            <h2>A note from Melon</h2>
            <p>{application.review_message}</p>
          </div>
        )}
        <h2>What happens next</h2>
        <ol className="seller-status-timeline">
          <li className="done">
            <span>✓</span>
            <strong>Account created</strong>
            <p>Your seller account is ready.</p>
          </li>
          <li className={status !== "draft" ? "done" : ""}>
            <span>{status !== "draft" ? "✓" : "2"}</span>
            <strong>Business application</strong>
            <p>
              {status === "draft"
                ? "Add your business details and submit for review."
                : "Your business details have been received."}
            </p>
          </li>
          <li className={approved ? "done" : ""}>
            <span>{approved ? "✓" : "3"}</span>
            <strong>Melon review</strong>
            <p>
              {approved
                ? "Approved. You can now prepare your storefront."
                : editable
                  ? "Complete any remaining details before review."
                  : "Our team reviews your information and shares updates here."}
            </p>
          </li>
        </ol>
        {editable ? (
          <Link href="/seller/apply" className="seller-primary">
            Continue application
          </Link>
        ) : approved ? (
          <Link href="/seller/dashboard" className="seller-primary">
            Open seller dashboard
          </Link>
        ) : (
          <a href="mailto:support@themelon.app" className="seller-primary">
            Contact our team
          </a>
        )}
        <p className="seller-hint mt-5">
          Free throughout pre-launch. No payment information required.
        </p>
      </section>
    </SellerFrame>
  );
}
