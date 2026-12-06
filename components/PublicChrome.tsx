"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
const onboardingPaths = new Set([
  "/seller/register",
  "/seller/login",
  "/seller/forgot-password",
  "/seller/reset-password",
  "/seller/apply",
  "/seller/application-status",
]);
export default function PublicChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  return onboardingPaths.has(path) || (path.startsWith("/marketplace") && !path.startsWith("/marketplace/unsubscribe")) ? null : children;
}
