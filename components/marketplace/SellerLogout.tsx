"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function SellerLogout() {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="shrink-0 whitespace-nowrap text-sm text-melon-700 underline"
        onClick={async () => {
          try {
            const r = await fetch("/api/seller/auth", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "logout" }),
            });
            if (!r.ok) throw new Error();
            router.replace("/seller/login");
            router.refresh();
          } catch {
            setError("Unable to sign out. Try again.");
          }
        }}
      >
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
