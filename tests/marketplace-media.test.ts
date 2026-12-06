import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { renderCatalogImage } from "../lib/marketplace/catalog/media.ts";

test("Coming Soon blur changes delivered pixels, not just CSS, and bounds image sizes", async () => {
  const pixels = Buffer.alloc(256 * 256 * 3);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const value = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 255 : 0;
    pixels.fill(value, (y * 256 + x) * 3, (y * 256 + x) * 3 + 3);
  }
  const source = await sharp(pixels, { raw: { width: 256, height: 256, channels: 3 } }).png().toBuffer();
  const clear = await renderCatalogImage(source, 200, false);
  const blurred = await renderCatalogImage(source, 200, true);
  assert.notDeepEqual(clear, blurred);
  const clearStats = await sharp(clear).stats(), blurStats = await sharp(blurred).stats();
  assert.ok(blurStats.channels[0].stdev < clearStats.channels[0].stdev / 4);
  assert.equal((await sharp(blurred).metadata()).format, "webp");
  assert.equal((await sharp(blurred).metadata()).width, 200);
  assert.equal((await sharp(await renderCatalogImage(source, 999999, true)).metadata()).width, 256);
});
