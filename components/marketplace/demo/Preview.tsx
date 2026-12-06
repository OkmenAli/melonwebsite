"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthForm from "../AuthForm";
import ApplicationForm from "../ApplicationForm";
import ApplicationStatus, {
  type StatusApplication,
} from "../ApplicationStatus";
import AdminMarketplace from "../AdminMarketplace";
import SellerCentral from "../catalog/SellerCentral";
import DemoPublic from "../catalog/DemoPublic";
import Unsubscribe from "../../waitlist/Unsubscribe";
const views = [
  ["marketplace", "Customer marketplace"],
  ["register", "Registration"],
  ["login", "Login"],
  ["application", "Application"],
  ["status", "Application status"],
  ["dashboard", "Seller dashboard"],
  ["admin", "Admin review"],
  ["recover", "Password recovery"],
  ["reset", "New password"],
];
const paths: Record<string, string> = {
  "/marketplace": "marketplace",
  "/marketplace/unsubscribe": "unsubscribe",
  "/sell": "register",
  "/seller/register": "register",
  "/seller/login": "login",
  "/seller/apply": "application",
  "/seller/application-status": "status",
  "/seller/dashboard": "dashboard",
  "/seller/forgot-password": "recover",
  "/seller/reset-password": "reset",
};
export default function Preview() {
  const router = useRouter();
  const view =
    new URLSearchParams(window.location.search).get("view") ||
    paths[window.location.pathname] ||
    (window.location.pathname.startsWith("/marketplace/")
      ? "public"
      : "register");
  const [application, setApplication] = useState<StatusApplication | null>(
      null,
    ),
    [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/demo/state", { signal: c.signal })
      .then((r) => r.json())
      .then((v) => setApplication(v.application))
      .catch((e) => {
        if (e.name !== "AbortError") setError("Unable to load demo.");
      });
    return () => c.abort();
  }, []);
  return (
    <>
      <details className="seller-test-tools">
        <summary>Testing tools</summary>
        <div className="seller-test-panel">
          <strong>Local preview</strong>
          <p>
            No real account or password is needed. Sample credentials are
            prefilled and never saved. All changes are temporary.
          </p>
          <nav aria-label="Demo pages">
            {views.map(([key, label]) => (
              <Link
                key={key}
                href={`/?view=${key}`}
                aria-current={key === view ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
          <button
            onClick={async () => {
              const r = await fetch("/api/demo/reset", { method: "POST" });
              if (r.ok) router.push("/?view=register");
              else setError("Could not reset the demo.");
            }}
          >
            Reset demo data
          </button>
          {error && <p role="alert">{error}</p>}
        </div>
      </details>
      {["register", "login", "recover", "reset"].includes(view) && (
        <AuthForm
          mode={view as "register" | "login" | "recover" | "reset"}
          enabled
          demo
        />
      )}
      {view === "application" && <ApplicationForm />}
      {view === "status" && <ApplicationStatus application={application} />}
      {["marketplace", "public"].includes(view) && <DemoPublic />}
      {view === "unsubscribe" && (
        <main className="container-page py-20">
          <Unsubscribe />
        </main>
      )}
      {["dashboard", "admin"].includes(view) && (
        <main className="container-page min-h-[85vh] py-10 sm:py-14">
          {view === "dashboard" && <SellerCentral demo />}
          {view === "admin" && <AdminMarketplace enabled />}
        </main>
      )}
    </>
  );
}
