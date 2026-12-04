import { loadEnvFile } from "node:process";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Waitlist, WaitlistError } from "../lib/waitlist/core.ts";
import { supabaseStore } from "../lib/waitlist/storage/supabase.ts";
import { csv } from "../lib/waitlist/model.ts";
import { filtered } from "../lib/waitlist/filter.ts";

const [envFile, driver, approvedRef] = process.argv.slice(2);
let db;
try {
  loadEnvFile(envFile);
  const api = new URL(process.env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL);
  const url = new URL(process.env.MARKETPLACE_DATABASE_URL);
  assert.equal(api.hostname, `${approvedRef}.supabase.co`);
  assert.ok(url.hostname === `db.${api.hostname}` || (url.hostname.endsWith(".pooler.supabase.com") && decodeURIComponent(url.username) === `postgres.${approvedRef}`));
  url.search = "";
  const caResponse = await fetch("https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt");
  assert.ok(caResponse.ok);
  const { default: pg } = await import(pathToFileURL(driver).href);
  db = new pg.Client({ connectionString: url.toString(), ssl: { ca: await caResponse.text(), rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
  await db.connect();
  await db.query("begin");
  const before = await db.query("select count(*)::int as count from public.marketplace_waitlist_registrations");
  const policies = await db.query("select permissive,roles from pg_policies where schemaname='storage' and policyname='marketplace_reserved_buckets_guard'");
  assert.equal(policies.rows[0]?.permissive, "RESTRICTIVE");
  const rls = await db.query("select relrowsecurity from pg_class where oid in ('public.marketplace_waitlist_registrations'::regclass,'public.marketplace_waitlist_state'::regclass)");
  assert.ok(rls.rows.every((r) => r.relrowsecurity));
  for (const role of ["anon", "authenticated"]) {
    const permissions = await db.query("select has_table_privilege($1,'public.marketplace_waitlist_registrations','SELECT') as read,has_function_privilege($1,'public.waitlist_write(text,jsonb,text,integer)','EXECUTE') as write,has_function_privilege($1,'public.waitlist_read(text)','EXECUTE') as rpc", [role]);
    assert.deepEqual(permissions.rows[0], { read: false, write: false, rpc: false });
    await db.query("savepoint role_check");
    await db.query(`set local role ${role}`);
    await assert.rejects(db.query("select * from public.marketplace_waitlist_registrations limit 0"), (e) => e.code === "42501");
    await db.query("rollback to savepoint role_check");
  }
  console.log("PASS: hosted RLS, restrictive storage policy and anonymous/authenticated database denial.");
  await db.query("set local role service_role");
  const functions = {
    waitlist_read: ["p_path"], waitlist_write: ["p_path", "p_value", "p_etag", "p_ttl_days"],
    waitlist_remove: ["p_path"], waitlist_paths: ["p_prefix", "p_after"],
  };
  let queue = Promise.resolve();
  const client = { rpc(name, args) {
    const operation = queue.then(async () => {
    assert.ok(functions[name]);
    await db.query("savepoint rpc_call");
    try {
      const values = functions[name].map((k) => k === "p_value" ? JSON.stringify(args[k]) : args[k]);
      const result = await db.query(`select public.${name}(${values.map((_, i) => `$${i + 1}`).join(",")}) as result`, values);
      await db.query("release savepoint rpc_call");
      return { data: name === "waitlist_paths" ? result.rows.map((r) => r.result) : result.rows[0]?.result, error: null };
    } catch (error) {
      await db.query("rollback to savepoint rpc_call");
      return { data: null, error: { code: error.code } };
    }
    });
    queue = operation.then(() => {}, () => {});
    return operation;
  } };
  const store = supabaseStore(client);
  let now = Date.now();
  const service = new Waitlist(store, process.env.WAITLIST_DATA_SECRET, () => now);
  const suffix = randomBytes(8).toString("hex"), ip = `transaction-test-${suffix}`;
  const input = { email: `migration-${suffix}@example.com`, role: "buyer", country: "Canada", consent: true, website: "" };
  const signup = async (data) => { const challenge = service.challenge(ip); now += 2100; return service.register({ ...data, challenge }, ip); };
  const result = await signup(input);
  await assert.rejects(signup(input), (e) => e instanceof WaitlistError && e.status === 409);
  await signup({ ...input, role: "seller", businessName: "Transactional test", category: "farms", businessLink: "" });
  await service.unsubscribe(result.unsubscribeToken);
  await service.unsubscribe(result.unsubscribeToken);
  const records = (await service.records()).filter((r) => r.email === input.email);
  assert.equal(records.length, 2);
  assert.ok(records.find((r) => r.role === "buyer").unsubscribedAt);
  assert.ok(records.every((r) => r.consentAt && r.consentText));
  assert.ok(csv(records).includes("consentAt"));
  assert.equal(filtered(records, "https://example.invalid/?role=seller").rows.length, 1);
  await service.limit(`test-limit-${suffix}`, 1);
  await assert.rejects(service.limit(`test-limit-${suffix}`, 1), (e) => e.status === 429);
  console.log("PASS: hosted buyer/seller registration, duplicate prevention, unsubscribe, consent, filters, CSV and rate limiting.");
  await db.query("rollback");
  const after = await db.query("select count(*)::int as count from public.marketplace_waitlist_registrations");
  assert.equal(after.rows[0].count, before.rows[0].count);
  console.log("PASS: all test writes rolled back; no saved registrations changed or test registrations retained.");
} catch (error) {
  console.error("Hosted transaction test failed:", /^[A-Z0-9_]+$/.test(error.code ?? "") ? error.code : "ASSERTION_OR_CONFIGURATION");
  process.exitCode = 1;
} finally {
  if (db) { await db.query("rollback").catch(() => {}); await db.end(); }
}
