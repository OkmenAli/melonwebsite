import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import sharp from 'sharp';
import { emptyProduct } from '../lib/marketplace/catalog/model.ts';
const base = process.env.MARKETPLACE_TEST_BASE;
assert.match(base, /^https:\/\/melonwebsite-[a-z0-9]+-okmenalis-projects\.vercel\.app$/);
const folder = '.migration-private/marketplace-release-testing';
const accounts = JSON.parse(await readFile(`${folder}/auth-accounts.json`, 'utf8'));
const b = accounts.find(a => a.label === 'b');
const bypass = (await readFile(`${folder}/bypass.txt`, 'utf8')).trim();
const seller = { cookie: '' }, admin = { cookie: '' }, anon = { cookie: '' };
let entry, stage = 'login';
async function req(actor, path, method = 'GET', body, mime = 'application/json') {
  const r = await fetch(base + path, { method, redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { Origin: base, Cookie: actor.cookie, 'x-vercel-protection-bypass': bypass, 'Content-Type': mime }, body: body === undefined ? undefined : mime === 'application/json' ? JSON.stringify(body) : body });
  if (r.headers.getSetCookie().length) actor.cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  return r;
}
async function json(actor, path, method = 'GET', body, mime) {
  const r = await req(actor, path, method, body, mime); assert.equal(r.status, 200); return r.json();
}
try {
  assert.equal(b.email, 'support+marketplace-test-b@themelon.app');
  await json(seller, '/api/seller/auth', 'POST', { action: 'login', email: b.email, password: b.password });
  const env = parseEnv(await readFile('.env.migration.local', 'utf8'));
  await json(admin, '/api/admin/marketplace-waitlist/session', 'POST', { email: env.WAITLIST_ADMIN_EMAIL, password: (await readFile('.env.waitlist-admin-password.local', 'utf8')).trim() });
  const pixels = Buffer.alloc(256 * 256 * 3);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) pixels.fill((Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 255 : 0, (y * 256 + x) * 3, (y * 256 + x) * 3 + 3);
  const png = await sharp(pixels, { raw: { width: 256, height: 256, channels: 3 } }).png().toBuffer();
  stage = 'private-upload';
  const asset = await json(seller, '/api/seller/catalog/media', 'POST', png, 'image/png');
  await writeFile(`${folder}/coming-soon-assets.json`, JSON.stringify({ assetId: asset.id, base }));
  assert.equal((await req(anon, `/api/marketplace/media/${asset.id}`)).status, 404);
  const payload = { ...emptyProduct, name: 'RELEASE TEST COMING SOON - NOT FOR SALE', brand: 'Release Test B', category: 'category-4', description: 'Controlled release test only.', size: 'Test', images: [asset.id], comingSoon: true, hidePrice: true, blurImages: true, markets: [{ country: 'CA', currency: 'CAD', price_minor: 12345, compare_at_minor: 15000, inventory: 5, available: true }] };
  stage = 'submit-and-publish';
  entry = (await json(seller, '/api/seller/catalog', 'POST', { kind: 'product', action: 'submit', version: 0, payload })).entry;
  await writeFile(`${folder}/coming-soon-entry.json`, JSON.stringify({ id: entry.id, slug: entry.slug, base }));
  assert.equal((await req(anon, `/api/marketplace/catalog?slug=${entry.slug}&country=CA`)).status, 404);
  await json(admin, '/api/admin/catalog', 'POST', { action: 'review', id: entry.id, version: entry.version, decision: 'publish', note: 'Controlled protected release test', featured: false });
  stage = 'hidden-price';
  const publicData = await json(anon, `/api/marketplace/catalog?slug=${entry.slug}&country=CA`);
  assert.equal(publicData.entry.payload.markets[0].price_minor, 0);
  assert.equal(publicData.entry.payload.markets[0].compare_at_minor, null);
  assert.equal(publicData.entry.in_stock, false);
  assert.equal((await req(anon, `/api/marketplace/catalog?slug=${entry.slug}&country=US`)).status, 404);
  stage = 'blurred-response';
  const clear = Buffer.from(await (await req(seller, `/api/marketplace/media/${asset.id}?width=200`)).arrayBuffer());
  const blurred = Buffer.from(await (await req(anon, `/api/marketplace/media/${asset.id}?width=200&blur=false`)).arrayBuffer());
  assert.ok((await sharp(blurred).stats()).channels[0].stdev < (await sharp(clear).stats()).channels[0].stdev / 4);
  const html = await (await req(anon, `/marketplace/product/${entry.slug}?country=CA`)).text();
  assert.ok(html.includes('Price coming soon'));
  assert.ok(!html.includes('123.45'));
  await writeFile(`${folder}/coming-soon-result.json`, JSON.stringify({ checkedAt: new Date().toISOString(), base, hiddenPrices: true, serverBlur: true, countryIsolation: true }));
  console.log('PASS: hosted Coming Soon publication, public price redaction, CA-only visibility, rendered hidden-price label, server blur despite bypass query; owner image stays clear.');
} catch (e) { console.error('Coming Soon test stopped at', stage, 'status', typeof e.actual === 'number' ? e.actual : 'assertion'); process.exitCode = 1; }
finally {
  if (entry) {
    try {
      const state = await json(seller, '/api/seller/catalog');
      const current = state.entries.find(e => e.id === entry.id);
      await json(seller, '/api/seller/catalog', 'POST', { id: current.id, kind: 'product', action: 'archive', version: current.version, payload: {} });
      assert.equal((await req(anon, `/api/marketplace/catalog?slug=${entry.slug}&country=CA`)).status, 404);
      console.log('Test product archived and public access denied.');
    } catch { console.error('Test product cleanup needs review.'); process.exitCode = 1; }
  }
  if (admin.cookie) await req(admin, '/api/admin/marketplace-waitlist/session', 'DELETE');
  if (seller.cookie) await req(seller, '/api/seller/auth', 'POST', { action: 'logout' });
}
