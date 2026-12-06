import test from "node:test";
import assert from "node:assert/strict";
import {
  authenticateSeller,
  type SellerAuth,
} from "../lib/marketplace/seller-auth";
function fixture(verified = true) {
  const calls: { name: string; args: unknown[] }[] = [];
  const result = {
    data: {
      user: { id: "11111111-1111-4111-8111-111111111111", email_confirmed_at: verified ? "2026-12-04" : null },
    },
    error: null,
  };
  const auth = Object.fromEntries(
    [
      "signUp",
      "signInWithPassword",
      "resetPasswordForEmail",
      "resend",
      "getUser",
      "updateUser",
      "signOut",
    ].map((name) => [
      name,
      async (...args: unknown[]) => {
        calls.push({ name, args });
        return result;
      },
    ]),
  ) as unknown as SellerAuth;
  return { auth, calls };
}
const registration = {
  action: "register",
  name: "Test Owner",
  email: "owner@example.com",
  password: "test-only-password",
  confirm: "test-only-password",
};
test("registration validates passwords and sends marketplace verification callback only", async () => {
  const { auth, calls } = fixture();
  await assert.rejects(
    authenticateSeller(
      auth,
      { ...registration, confirm: "wrong" },
      "https://example.invalid",
    ),
    (e) => (e as { status: number }).status === 422,
  );
  assert.equal(calls.length, 0);
  const r = await authenticateSeller(
    auth,
    registration,
    "https://example.invalid",
  );
  assert.ok(r.message);
  assert.equal(calls[0].name, "signUp");
  assert.equal(
    (calls[0].args[0] as { options: { emailRedirectTo: string } }).options
      .emailRedirectTo,
    "https://example.invalid/seller/confirm",
  );
});
test("unverified users cannot sign in", async () => {
  const { auth, calls } = fixture(false);
  await assert.rejects(
    authenticateSeller(
      auth,
      { action: "login", email: "owner@example.com", password: "test-only" },
      "https://example.invalid",
    ),
    (e) => (e as { status: number }).status === 401,
  );
  assert.ok(calls.some((call) => call.name === "signOut"));
  const valid = fixture();
  assert.equal(
    (
      await authenticateSeller(
        valid.auth,
        { action: "login", email: "owner@example.com", password: "test-only" },
        "https://example.invalid",
      )
    ).redirect,
    "/seller/application-status",
  );
});
test("password recovery uses seller-only callback and reports delivery errors", async () => {
  const { auth, calls } = fixture();
  await authenticateSeller(
    auth,
    { action: "recover", email: "owner@example.com" },
    "https://example.invalid",
  );
  assert.equal(
    (calls[0].args[1] as { redirectTo: string }).redirectTo,
    "https://example.invalid/seller/confirm?next=reset",
  );
  auth.resetPasswordForEmail = async () =>
    ({ data: null, error: { status: 503 } }) as never;
  await assert.rejects(
    authenticateSeller(
      auth,
      { action: "recover", email: "owner@example.com" },
      "https://example.invalid",
    ),
    (e) => (e as { status: number }).status === 503,
  );
});
test("reset requires verified server identity; logout uses provider signout", async () => {
  const bad = fixture(false);
  await assert.rejects(
    authenticateSeller(
      bad.auth,
      {
        action: "reset",
        password: "test-only-password",
        confirm: "test-only-password",
      },
      "https://example.invalid",
    ),
  );
  assert.equal(
    bad.calls.some((c) => c.name === "updateUser"),
    false,
  );
  const good = fixture();
  await authenticateSeller(
    good.auth,
    {
      action: "reset",
      password: "test-only-password",
      confirm: "test-only-password",
      accountId: "11111111-1111-4111-8111-111111111111",
    },
    "https://example.invalid",
  );
  assert.deepEqual(
    good.calls.map((c) => c.name),
    ["getUser", "updateUser", "signOut"],
  );
  assert.equal(
    (
      await authenticateSeller(
        good.auth,
        { action: "logout" },
        "https://example.invalid",
      )
    ).redirect,
    "/seller/login",
  );
  assert.equal(good.calls.at(-1)?.name, "signOut");
});
test("auth rejects unexpected privileged input and honeypot content", async () => {
  const { auth, calls } = fixture();
  for (const input of [
    { ...registration, role: "admin" },
    { ...registration, website: "spam" },
  ])
    await assert.rejects(
      authenticateSeller(auth, input, "https://example.invalid"),
    );
  assert.equal(calls.length, 0);
});

test("reset rejects an account switch before updating any password", async () => {
  const { auth, calls } = fixture();
  await assert.rejects(authenticateSeller(auth, {
    action: "reset", password: "new-test-password", confirm: "new-test-password",
    accountId: "22222222-2222-4222-8222-222222222222",
  }, "https://example.invalid"), (e) => (e as { status: number }).status === 409);
  assert.equal(calls.some(c => c.name === "updateUser"), false);
});

test("reset forwards current password and gives explicit success without application redirect", async () => {
  const { auth, calls } = fixture();
  const result = await authenticateSeller(auth, {
    action: "reset", password: "new-test-password", confirm: "new-test-password",
    currentPassword: "old-test-password", accountId: "11111111-1111-4111-8111-111111111111",
  }, "https://example.invalid");
  assert.deepEqual(calls.find(c => c.name === "updateUser")?.args[0], { password: "new-test-password", current_password: "old-test-password" });
  assert.ok(result.message?.includes("saved"));
  assert.equal("redirect" in result, false);
});

test("provider password rejection never produces success or signs out", async () => {
  const { auth, calls } = fixture();
  auth.updateUser = async () => ({ data: null, error: { code: "current_password_required" } }) as never;
  await assert.rejects(authenticateSeller(auth, {
    action: "reset", password: "new-test-password", confirm: "new-test-password",
    accountId: "11111111-1111-4111-8111-111111111111",
  }, "https://example.invalid"), /current password/);
  assert.equal(calls.some(c => c.name === "signOut"), false);
});
