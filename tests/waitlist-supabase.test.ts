import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseStore } from "../lib/waitlist/storage/supabase";
import { Conflict } from "../lib/waitlist/core";
import { marketplaceBuckets } from "../lib/marketplace/storage";

test("Supabase adapter preserves values, versions and conditional write arguments", async () => {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const client = { rpc: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    return { data: name === "waitlist_read" ? { value: { count: 1 }, etag: "version" } : null, error: null };
  } } as unknown as SupabaseClient;
  const store = supabaseStore(client);
  assert.deepEqual(await store.read("test"), { value: { count: 1 }, etag: "version" });
  await store.write("test", { count: 2 }, { etag: "version", ttlDays: 1 });
  assert.deepEqual(calls[1], { name: "waitlist_write", args: { p_path: "test", p_value: { count: 2 }, p_etag: "version", p_ttl_days: 1 } });
  await store.remove("session");
  assert.equal(calls[2].name, "waitlist_remove");
});

test("Supabase adapter maps duplicate and concurrent-write errors but does not leak database errors", async () => {
  for (const code of ["23505", "40001", "42501"]) {
    const client = { rpc: async () => ({ data: null, error: { code, message: "private database details" } }) } as unknown as SupabaseClient;
    await assert.rejects(supabaseStore(client).write("test", {}), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error instanceof Conflict, code !== "42501");
      assert.ok(!error.message.includes("private database details"));
      return true;
    });
  }
});

test("Supabase adapter lists every page without truncation", async () => {
  const first = Array.from({ length: 500 }, (_, i) => String(i).padStart(4, "0"));
  const client = { rpc: async (_name: string, args: Record<string, unknown>) => ({ data: args.p_after === "" ? first : ["0500"], error: null }) } as unknown as SupabaseClient;
  const paths = [];
  for await (const path of supabaseStore(client).paths("prefix")) paths.push(path);
  assert.equal(paths.length, 501);
  assert.equal(paths[500], "0500");
});

test("Only approved asset buckets are public; uploads have bounded safe types", () => {
  assert.equal(marketplaceBuckets.length, 6);
  for (const bucket of marketplaceBuckets) {
    if (["pending-uploads", "seller-documents"].includes(bucket.id)) assert.equal(bucket.public, false);
    assert.ok(bucket.fileSizeLimit <= 10 * 1024 * 1024);
    assert.ok(!(bucket.allowedMimeTypes as readonly string[]).some((type) => ["image/svg+xml", "text/html", "application/javascript"].includes(type)));
  }
});
