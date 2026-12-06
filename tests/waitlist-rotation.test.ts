import test from "node:test";
import assert from "node:assert/strict";
import { Waitlist, Conflict, sign, type PrivateStore } from "../lib/waitlist/core";
import { signupSchema, type Registration } from "../lib/waitlist/model";
import { waitlistKeys } from "../lib/waitlist/keys";
test("v2 preserves legacy IDs and consent, prevents concurrent duplicates and rejects compromised tokens", async () => {
  const rows = new Map<string, { value: unknown; etag: string }>();
  let version = 0, now = 1800000000000;
  const store: PrivateStore = {
    async read<T>(key: string) { return (rows.get(key) as { value: T; etag: string }) ?? null; },
    async findRegistration(role, email) { return [...rows.values()].map(r => r.value as Registration).find(r => r.role === role && r.email === email) ?? null; },
    async write(key, value, options = {}) {
      const old = rows.get(key), record = value as Registration;
      if (options.etag ? old?.etag !== options.etag : !!old) throw new Conflict();
      if (!options.etag && record.email && [...rows.values()].some(r => (r.value as Registration).email === record.email && (r.value as Registration).role === record.role)) throw new Conflict();
      rows.set(key, { value: structuredClone(value), etag: String(++version) });
    },
    async remove(key) { rows.delete(key); },
    async *paths(prefix) { for (const key of rows.keys()) if (key.startsWith(prefix)) yield key; },
  };
  const legacySecret = "old-test-secret-not-a-real-credential";
  const old = new Waitlist(store, legacySecret, () => now);
  const input = (email: string, challenge: string) => signupSchema.parse({ email, challenge, role: "buyer", country: "Canada", consent: true, website: "" });
  const challenge = old.challenge("old-client"); now += 2100;
  const legacy = await old.register(input("legacy@example.com", challenge), "old-client");
  await old.unsubscribe(legacy.unsubscribeToken);
  const before = structuredClone(await old.records());
  const keys = { version: "v2" as const, challenge: "a".repeat(64), unsubscribe: "b".repeat(64), rate: "c".repeat(64) };
  const current = new Waitlist(store, "unused", () => now, keys);
  const fresh = current.challenge("duplicate-client"); now += 2100;
  await assert.rejects(current.register(input("legacy@example.com", fresh), "duplicate-client"), { status: 409 });
  assert.deepEqual(await current.records(), before);
  await assert.rejects(current.unsubscribe(legacy.unsubscribeToken), { status: 400 });
  await assert.rejects(current.unsubscribe(sign(legacySecret, `v2:unsubscribe:${before[0].id}`)), { status: 400 });
  const submissions = Array.from({ length: 5 }, (_, i) => ({ ip: `client-${i}`, challenge: current.challenge(`client-${i}`) })); now += 2100;
  const results = await Promise.allSettled(submissions.map(s => current.register(input("new@example.com", s.challenge), s.ip)));
  const saved = results.filter(r => r.status === "fulfilled");
  assert.equal(saved.length, 1);
  const token = saved[0].value.unsubscribeToken;
  assert.ok(token.startsWith("v2:unsubscribe:"));
  await assert.rejects(current.unsubscribe(sign(keys.challenge, token.slice(0, token.lastIndexOf(".")))), { status: 400 });
  await current.unsubscribe(token);
  await current.unsubscribe(token);
  assert.equal((await current.records()).length, 2);
  assert.ok((await current.records()).every(r => r.unsubscribedAt));
  const forged = sign(legacySecret, `${now - 3000}:${"1".repeat(32)}:${"2".repeat(64)}`);
  await assert.rejects(current.register(input("forged@example.com", forged), "bad-client"), { status: 400 });
});

test("v2 configuration requires separate keys and Supabase; no silent legacy fallback", () => {
  const env = { WAITLIST_SECRET_VERSION: "v2", WAITLIST_STORAGE: "supabase", WAITLIST_CHALLENGE_SECRET: "a".repeat(64), WAITLIST_UNSUBSCRIBE_SECRET: "b".repeat(64), WAITLIST_RATE_SECRET: "c".repeat(64) };
  assert.equal(waitlistKeys(env)?.version, "v2");
  assert.throws(() => waitlistKeys({ ...env, WAITLIST_RATE_SECRET: env.WAITLIST_CHALLENGE_SECRET }));
  assert.throws(() => waitlistKeys({ ...env, WAITLIST_STORAGE: "blob" }));
  assert.throws(() => waitlistKeys({ ...env, WAITLIST_SECRET_VERSION: "unknown" }));
});
