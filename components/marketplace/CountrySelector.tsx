"use client";
import { useEffect, useState } from "react";
import { selectCountry, useCountry } from "./useCountry";
export default function CountrySelector() {
  const country = useCountry();
  const [suggested, setSuggested] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    try {
      const saved = localStorage.getItem("melon-marketplace-country");
      if (saved === "CA" || saved === "US") return;
    } catch {}
    fetch("/api/marketplace-country", { signal: controller.signal })
      .then((r) => r.json())
      .then((v) => {
        if (v.suggested === "CA" || v.suggested === "US") {
          try {
            if (localStorage.getItem("melon-marketplace-country")) return;
          } catch {}
          selectCountry(v.suggested, false);
          setSuggested(true);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <div className="container-page flex flex-wrap items-center justify-end gap-3 pt-6 text-sm">
      <label htmlFor="marketplace-country">Marketplace</label>
      <select
        id="marketplace-country"
        value={country}
        className="rounded-md border border-zinc-300 bg-white px-3 py-2"
        onChange={(e) => {
          selectCountry(e.target.value);
          setSuggested(false);
        }}
      >
        <option value="">Choose country</option>
        <option value="CA">Canada / CAD</option>
        <option value="US">United States / USD</option>
      </select>
      {suggested && (
        <span className="text-zinc-500">
          Suggested from your approximate location
        </span>
      )}
    </div>
  );
}
