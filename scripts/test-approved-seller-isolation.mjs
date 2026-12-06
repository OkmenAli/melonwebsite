import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
const base = 'https://melonwebsite-lm2s3hewk-okmenalis-projects.vercel.app';
const folder = '.migration-private/marketplace-release-testing';
let cookie = '', bypass, stage = 'configuration';
async function request(path, body) {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { Origin: base, Cookie: cookie, 'Content-Type': 'application/json', 'x-vercel-protection-bypass': bypass }, body: body ? JSON.stringify(body) : undefined });
  return { r, data: await r.json() };
}
try {
  const env = parseEnv(await readFile('.env.migration.local', 'utf8'));
  assert.equal(new URL(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL).hostname, 'numdnllmjjklhmuajynq.supabase.co');
  const db = createClient(env.NEXT_PUBLIC_MARKETPLACE_SUPABASE_URL, env.MARKETPLACE_SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  bypass = (await readFile(`${folder}/bypass.txt`, 'utf8')).trim();
  const accounts = JSON.parse(await readFile(`${folder}/auth-accounts.json`, 'utf8'));
  const a = accounts.find(x => x.label === 'a'), b = accounts.find(x => x.label === 'b');
  const business = await db.from('marketplace_businesses').select('*').eq('owner_id', a.id).single();
  assert.equal(business.error, null);
  assert.equal(business.data.status, 'approved');
  const target = await db.from('marketplace_catalog').select('*').eq('business_id', business.data.id).eq('draft->>name', 'RELEASE TEST A PRIVATE DRAFT').single();
  assert.equal(target.error, null);
  assert.equal(target.data.status, 'draft');
  stage = 'second-seller-login';
  const login = await request('/api/seller/auth', { action: 'login', email: b.email, password: b.password });
  assert.equal(login.r.status, 200);
  cookie = login.r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const own = await request('/api/seller/catalog');
  assert.equal(own.r.status, 200);
  assert.ok(!JSON.stringify(own.data).includes(target.data.id));
  stage = 'foreign-update';
  const update = await request('/api/seller/catalog', { action: 'save', kind: 'product', id: target.data.id, version: target.data.version, payload: { ...target.data.draft, name: 'UNAUTHORIZED CHANGE' } });
  assert.ok([403, 404, 409, 422].includes(update.r.status));
  stage = 'foreign-archive';
  const archive = await request('/api/seller/catalog', { action: 'archive', kind: 'product', id: target.data.id, version: target.data.version, payload: {} });
  assert.ok([403, 404, 409, 422].includes(archive.r.status));
  const after = await db.from('marketplace_catalog').select('*').eq('id', target.data.id).single();
  assert.equal(after.error, null);
  assert.deepEqual(after.data, target.data);
  await writeFile(`${folder}/approved-seller-isolation.json`, JSON.stringify({ checkedAt: new Date().toISOString(), foreignReadAbsent: true, foreignWriteDenied: true, foreignArchiveDenied: true, originalUnchanged: true }));
  console.log('PASS: approved seller B cannot read, overwrite or archive seller A draft; original row unchanged.');
} catch { console.error('Approved seller isolation stopped at', stage, '; no records or credentials displayed.'); process.exitCode = 1; }
finally { if (cookie) await request('/api/seller/auth', { action: 'logout' }); }
