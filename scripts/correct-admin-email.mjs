import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
const project = 'prj_YPtviIHH8gP1jhks4NuNNtqSC2WT', team = 'team_mc57mNt1iJhF1gJAmW5ir8bp';
try {
  const auth = JSON.parse(await readFile(`${process.env.APPDATA}/com.vercel.cli/Data/auth.json`, 'utf8'));
  async function api(path, options = {}) {
    const r = await fetch(`https://api.vercel.com${path}?teamId=${team}`, { ...options, headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' } });
    assert.ok(r.ok); return r.json();
  }
  const alias = await api('/v4/aliases/www.themelon.app');
  assert.equal(alias.deployment.id, 'dpl_BTUmrZbY5om6RAh4gKrHcR7BCwPq');
  const list = await api(`/v9/projects/${project}/env`);
  const entries = list.envs.filter(e => e.key === 'WAITLIST_ADMIN_EMAIL');
  assert.ok(entries.some(e => e.target.includes('production')));
  for (const e of entries) await api(`/v9/projects/${project}/env/${e.id}`, { method: 'PATCH', body: JSON.stringify({ value: 'support@themelon.app' }) });
  for (const path of ['.env.migration.local', '.env.local', '.migration-private/security-rotation/candidate.env']) {
    let text; try { text = await readFile(path, 'utf8'); } catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    const before = parseEnv(text);
    if (!Object.hasOwn(before, 'WAITLIST_ADMIN_EMAIL')) continue;
    const updated = text.replace(/^WAITLIST_ADMIN_EMAIL=.*$/m, 'WAITLIST_ADMIN_EMAIL="support@themelon.app"');
    const after = parseEnv(updated);
    assert.equal(after.WAITLIST_ADMIN_EMAIL, 'support@themelon.app');
    delete before.WAITLIST_ADMIN_EMAIL; delete after.WAITLIST_ADMIN_EMAIL;
    assert.deepEqual(after, before);
    await writeFile(path, updated);
  }
  console.log('PASS: administrator email corrected in existing Vercel bindings and local environment files; all other local values preserved. Live release requires redeployment.');
} catch { console.error('Email correction stopped safely; no credentials displayed.'); process.exitCode = 1; }
