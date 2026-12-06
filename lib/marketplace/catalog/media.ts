import sharp from "sharp";

export async function renderCatalogImage(source: Buffer, requestedWidth: number, blurred: boolean) {
  const width = [160, 200, 640, 1000, 1400].includes(requestedWidth) ? requestedWidth : 1000;
  let pipeline = sharp(source).resize({ width, withoutEnlargement: true });
  if (blurred) pipeline = pipeline.blur(24);
  return pipeline.webp({ quality: 82 }).toBuffer();
}
