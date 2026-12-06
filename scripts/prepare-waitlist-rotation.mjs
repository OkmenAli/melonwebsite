import { parseEnv } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes, scryptSync } from "node:crypto";
import { execFileSync } from "node:child_process";
const folder = ".migration-private/security-rotation";
try {
  const env = parseEnv(await readFile(".env.migration.local", "utf8"));
  if (new URL(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname !== "numdnllmjjklhmuajynq.supabase.co" || !env.WAITLIST_ADMIN_EMAIL) throw new Error();
  await mkdir(folder, { recursive: false });
  const identity = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "[System.Security.Principal.WindowsIdentity]::GetCurrent().Name"], { encoding: "utf8", windowsHide: true }).trim();
  execFileSync("icacls.exe", [folder, "/inheritance:r", "/grant:r", `${identity}:(OI)(CI)F`], { stdio: "pipe", windowsHide: true });
  const password = randomBytes(30).toString("base64url"), salt = randomBytes(16).toString("hex");
  const next = { ...env,
    WAITLIST_SECRET_VERSION: "v2",
    WAITLIST_CHALLENGE_SECRET: randomBytes(32).toString("hex"),
    WAITLIST_UNSUBSCRIBE_SECRET: randomBytes(32).toString("hex"),
    WAITLIST_RATE_SECRET: randomBytes(32).toString("hex"),
    WAITLIST_ADMIN_PASSWORD_HASH: `${salt}:${scryptSync(password, salt, 64).toString("hex")}`,
    WAITLIST_MAINTENANCE: "false", WAITLIST_STORAGE: "supabase", MARKETPLACE_SELLER_ENABLED: "false",
  };
  // The retired secret is retained in the original ignored operator file only.
  delete next.WAITLIST_DATA_SECRET;
  await writeFile(`${folder}/candidate.env`, Object.entries(next).map(([k,v]) => `${k}=${JSON.stringify(v)}`).join("\n")+"\n", { flag: "wx", mode: 0o600 });
  await writeFile(`${folder}/admin-password.txt`, password+"\n", { flag: "wx", mode: 0o600 });
  console.log("PASS: separate replacement keys and admin password prepared in an owner-only ignored folder. Existing credentials and deployed configuration are unchanged.");
} catch { console.error("Credential preparation stopped safely. No credential values printed."); process.exitCode=1; }
