import type { SupabaseClient } from "@supabase/supabase-js";
import { Conflict, type PrivateStore } from "../core";

// All RPCs are service-role-only. No browser client may use this adapter.
export function supabaseStore(client: SupabaseClient): PrivateStore {
  async function rpc(name: string, args: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, args);
    if (error) {
      if (error.code === "23505" || error.code === "40001") throw new Conflict();
      throw new Error("Private database operation failed.");
    }
    return data;
  }
  return {
    async findRegistration(role, email) {
      return rpc("waitlist_find_registration", { p_role: role, p_email: email });
    },
    async read<T>(path: string) {
      const row = await rpc("waitlist_read", { p_path: path });
      return row ? { value: row.value as T, etag: row.etag as string } : null;
    },
    async write(path, value, options = {}) {
      await rpc("waitlist_write", {
        p_path: path, p_value: value, p_etag: options.etag ?? null,
        p_ttl_days: options.ttlDays ?? null,
      });
    },
    async remove(path) {
      await rpc("waitlist_remove", { p_path: path });
    },
    async *paths(prefix) {
      let after = "";
      for (;;) {
        const paths: string[] = await rpc("waitlist_paths", { p_prefix: prefix, p_after: after });
        for (const path of paths) yield path;
        if (paths.length < 500) return;
        after = paths[paths.length - 1];
      }
    },
  };
}
