export function waitlistKeys(env: Record<string, string | undefined>) {
  if (!env.WAITLIST_SECRET_VERSION) return undefined;
  if (env.WAITLIST_SECRET_VERSION !== "v2" || env.WAITLIST_STORAGE !== "supabase") throw new Error("Unsupported waitlist key configuration.");
  const keys = [env.WAITLIST_CHALLENGE_SECRET, env.WAITLIST_UNSUBSCRIBE_SECRET, env.WAITLIST_RATE_SECRET];
  if (keys.some((key) => !key || !/^[a-f0-9]{64}$/.test(key)) || new Set(keys).size !== 3) throw new Error("Independent waitlist signing keys are required.");
  return { version: "v2" as const, challenge: keys[0]!, unsubscribe: keys[1]!, rate: keys[2]! };
}
