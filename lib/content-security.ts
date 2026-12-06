export function contentSecurityPolicy(nonce: string, development = false) {
  if (!/^[A-Za-z0-9+/=]{20,}$/.test(nonce)) throw new Error("Invalid CSP nonce");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    // Existing motion components use style attributes, not inline scripts.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://numdnllmjjklhmuajynq.supabase.co",
    "font-src 'self' data:",
    `connect-src 'self' https://numdnllmjjklhmuajynq.supabase.co${development ? " ws: wss:" : ""}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "frame-src 'none'",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
