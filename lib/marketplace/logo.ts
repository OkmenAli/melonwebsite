import sharp from "sharp";
export const maxLogoBytes = 4 * 1024 * 1024;
export async function sanitizeLogo(bytes: Buffer, type: string | null) {
  if (!bytes.length || bytes.length > maxLogoBytes)
    throw new Error("Choose an image smaller than 4 MB.");
  const formats: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpeg",
    "image/webp": "webp",
  };
  if (!type || !formats[type])
    throw new Error("Choose a PNG, JPEG or WebP image.");
  try {
    const image = sharp(bytes, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const metadata = await image.metadata();
    if (metadata.format !== formats[type] || (metadata.pages ?? 1) !== 1)
      throw new Error();
    // Re-encoding strips metadata and appended payloads; preserve transparent logos.
    const output = await image
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
    if (output.length > maxLogoBytes) throw new Error();
    return output;
  } catch {
    throw new Error(
      "This image could not be processed. Choose a valid, single-frame PNG, JPEG or WebP image.",
    );
  }
}
