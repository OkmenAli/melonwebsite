import Link from "next/link";
import type { ReactNode } from "react";
import SellerLogout from "./SellerLogout";
/* eslint-disable @next/next/no-img-element -- Shared with the standalone, local-only onboarding preview. */
export default function SellerFrame({
  children,
  account = false,
  signedIn = false,
  login = false,
}: {
  children: ReactNode;
  account?: boolean;
  signedIn?: boolean;
  login?: boolean;
}) {
  return (
    <div className="seller-onboarding">
      <header className="seller-header">
        <Link href="/" aria-label="Melon home" className="seller-brand">
          <img
            src="/images/melon-wordmark.png"
            alt="Melon"
            width="128"
            height="40"
          />
          <span>Marketplace</span>
        </Link>
        <div className="seller-header-action">
          {signedIn ? (
            <SellerLogout />
          ) : (
            <>
              <span>
                {login ? "New to Melon?" : "Already have an account?"}
              </span>
              <Link href={login ? "/seller/register" : "/seller/login"}>
                {login ? "Create an account" : "Sign in"}
              </Link>
            </>
          )}
        </div>
      </header>
      <main
        className={
          account ? "seller-account-layout" : "seller-application-layout"
        }
      >
        {account && (
          <aside className="seller-story">
            <p className="seller-eyebrow">SELL ON MELON</p>
            <h2>
              Good products deserve
              <br className="seller-desktop-break" /> to be discovered.
            </h2>
            <p className="seller-story-description">
              A marketplace for independent businesses, local producers and
              thoughtfully made products.
            </p>
            <img
              className="seller-story-photo"
              src="/images/seller-market.jpg"
              alt="Seasonal vegetables displayed by an independent food market"
              width="1400"
              height="933"
            />
            <div className="seller-offer">
              <h3>Your first 3 months are on us.</h3>
              <p>No credit card. No subscription required.</p>
              <span>
                Free throughout pre-launch. Your three months begin at
                commercial launch or approval, whichever comes later.
              </span>
            </div>
          </aside>
        )}
        <div
          className={
            account ? "seller-account-content" : "seller-application-content"
          }
        >
          {children}
        </div>
      </main>
      <footer className="seller-footer">
        <span>© Melon</span>
        <div>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href="mailto:support@themelon.app">Contact us</a>
        </div>
      </footer>
    </div>
  );
}
export function OnboardingProgress({
  current,
  onStep,
  busy = false,
}: {
  current: number;
  onStep?: (n: number) => void;
  busy?: boolean;
}) {
  const labels = [
    "Account",
    "Business details",
    "Profile",
    "Markets",
    "Review",
  ];
  const names = [
    "Create account",
    "Business information",
    "Business profile",
    "Marketplace availability",
    "Review and submit",
  ];
  return (
    <nav className="seller-progress" aria-label="Seller onboarding progress">
      <p>
        Step {current} of 5<span>{labels[current - 1]}</span>
      </p>
      <ol>
        {labels.map((label, i) => (
          <li
            key={label}
            className={
              i + 1 < current ? "complete" : i + 1 === current ? "current" : ""
            }
          >
            {onStep && i > 0 ? (
              <button
                aria-label={`${i + 1}. ${names[i]}`}
                aria-current={i + 1 === current ? "step" : undefined}
                disabled={busy}
                onClick={() => onStep(i - 1)}
              >
                <span className="seller-progress-line" />
                <span className="seller-progress-label">{label}</span>
              </button>
            ) : (
              <span aria-current={i + 1 === current ? "step" : undefined}>
                <span className="seller-progress-line" />
                <span className="seller-progress-label">
                  {i + 1 < current ? "✓ " : ""}
                  {label}
                </span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
