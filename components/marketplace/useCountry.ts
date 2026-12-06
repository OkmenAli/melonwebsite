"use client";
import { useSyncExternalStore } from "react";
let suggested = "";
const key = "melon-marketplace-country";
function snapshot() {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "CA" || saved === "US") return saved;
  } catch {}
  return suggested;
}
function subscribe(notify: () => void) {
  window.addEventListener("melon-country", notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener("melon-country", notify);
    window.removeEventListener("storage", notify);
  };
}
export function selectCountry(value: string, persist = true) {
  if (value !== "" && value !== "CA" && value !== "US") return;
  suggested = value;
  if (persist) {
    document.cookie = `melon-marketplace-country=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  window.dispatchEvent(new Event("melon-country"));
}
export function useCountry() {
  return useSyncExternalStore(subscribe, snapshot, () => "");
}
