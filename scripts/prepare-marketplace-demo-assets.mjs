import { mkdir, access, writeFile } from "node:fs/promises";
if (process.env.VERCEL || process.env.NODE_ENV === "production")
  throw new Error("Local demo setup only.");
await mkdir(".migration-private/demo-assets", { recursive: true });
for (const [name, id] of [
  ["honey", 9477268],
  ["oats", 19102024],
  ["soap", 6187540],
]) {
  const path = `.migration-private/demo-assets/${name}.jpg`;
  try {
    await access(path);
    continue;
  } catch {}
  const response = await fetch(
    `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=800`,
  );
  if (
    !response.ok ||
    !response.headers.get("content-type")?.startsWith("image/")
  )
    throw new Error(`Unable to download ${name} photo.`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > 2000000) throw new Error("Demo photo exceeds size limit.");
  await writeFile(path, bytes, { flag: "wx" });
}
console.log(
  "Local demo photos ready. No production assets or records modified.",
);
