import { execFileSync } from "node:child_process";
import { mkdir, writeFile, readFile, copyFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
const root = resolve(".migration-private/security-release-20261205");
const overlays = ["package.json", "package-lock.json", "next.config.ts", "lib/waitlist/core.ts", "lib/waitlist/server.ts", "lib/waitlist/keys.ts", "lib/waitlist/storage/supabase.ts", "lib/marketplace/environment.ts", "lib/marketplace/supabase/admin.ts"];
try {
  const revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (revision !== "ee5efaa76f57e5907310acca405ef59cd40702a6") throw new Error();
  const files = execFileSync("git", ["ls-tree", "-r", "--name-only", "HEAD"], { encoding: "utf8" }).trim().split("\n");
  await mkdir(root, { recursive: false });
  for (const file of files) {
    if (file.startsWith(".env") || file.includes("..")) throw new Error();
    const destination = resolve(root, file);
    await mkdir(dirname(destination), { recursive: true });
    const content = execFileSync("git", ["show", `HEAD:${file}`], { maxBuffer: 32 * 1024 * 1024 });
    await writeFile(destination, content);
  }
  const checksums = {};
  for (const file of overlays) {
    const destination = resolve(root, file);
    await mkdir(dirname(destination), { recursive: true });
    const content = await readFile(file);
    await writeFile(destination, content);
    checksums[file] = createHash("sha256").update(content).digest("hex");
  }
  await mkdir(resolve(root, ".vercel"));
  await writeFile(resolve(root, ".vercel/project.json"), JSON.stringify({ projectId: "prj_YPtviIHH8gP1jhks4NuNNtqSC2WT", orgId: "team_mc57mNt1iJhF1gJAmW5ir8bp", projectName: "melonwebsite" }));
  await copyFile(".migration-private/security-rotation/candidate.env", resolve(root, ".env.local"));
  await writeFile(".migration-private/security-rotation/release-manifest.json", JSON.stringify({ baseline: revision, overlays: checksums, releaseDirectory: root, marketplaceFeaturesIncluded: false }, null, 2));
  console.log("PASS: security-only release prepared from the verified production commit, with nine explicit security overlays. No seller/demo/catalogue pages included.");
} catch { console.error("Security release preparation stopped safely."); process.exitCode = 1; }
