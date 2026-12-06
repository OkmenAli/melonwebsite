import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Melon sellers",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";
export default function SellerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {process.env.NODE_ENV === "development" &&
        process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL ===
          "https://local-preview.invalid" && (
          <details className="seller-test-tools">
            <summary>Preview tools</summary>
            <aside className="seller-test-panel">
              <strong>Local design preview.</strong> Real accounts are not
              connected here.{" "}
              <a
                href="http://127.0.0.1:3106"
                className="font-semibold text-melon-700 underline"
              >
                Open the interactive demo to try all seller pages without an
                account.
              </a>
            </aside>
          </details>
        )}
      {children}
    </>
  );
}
