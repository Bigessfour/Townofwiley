#!/usr/bin/env node
/**
 * E2E audit: Town Lambdas + runtime config vs SSOT after the 570→818 cutover.
 *
 * Usage (profile tow / account 818904800844):
 *   AWS_PROFILE=tow node scripts/audit-tow-backend.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_ACCOUNT = JSON.parse(
  readFileSync(join(repoRoot, 'infrastructure/town-aws-account.json'), 'utf8'),
).accountId;
const BINDINGS = JSON.parse(
  readFileSync(join(repoRoot, 'infrastructure/gen1-production-bindings.json'), 'utf8'),
);
const MANIFEST = JSON.parse(
  readFileSync(join(repoRoot, 'infrastructure/aws-infrastructure.manifest.json'), 'utf8'),
);
const INVENTORY = JSON.parse(
  readFileSync(join(repoRoot, 'infrastructure/cms-inventory.json'), 'utf8'),
);

const failures = [];
const warnings = [];

function awsJson(args) {
  const out = execFileSync('aws', [...args, '--output', 'json'], {
    encoding: 'utf8',
    env: process.env,
  });
  return out.trim() ? JSON.parse(out) : {};
}

function fail(msg) {
  failures.push(msg);
  console.error(`FAIL: ${msg}`);
}

function warn(msg) {
  warnings.push(msg);
  console.warn(`WARN: ${msg}`);
}

function ok(msg) {
  console.log(`OK: ${msg}`);
}

function deriveSuffix(apiId) {
  const marker = `-${apiId}-`;
  for (const model of INVENTORY.models || []) {
    const name = model.tableName || '';
    const idx = name.indexOf(marker);
    if (idx >= 0) return name.slice(idx);
  }
  return `-${apiId}-NONE`;
}

async function fetchText(url) {
  const res = await fetch(url, { redirect: 'follow' });
  const text = await res.text();
  return { status: res.status, contentType: res.headers.get('content-type') || '', text };
}

const identity = awsJson(['sts', 'get-caller-identity']);
if (identity.Account !== EXPECTED_ACCOUNT) {
  fail(`caller account ${identity.Account} != SSOT ${EXPECTED_ACCOUNT}`);
  console.error('Aborting remaining live checks.');
  process.exit(1);
}
ok(`caller account ${identity.Account}`);

const expectedSuffix = deriveSuffix(BINDINGS.appSync.apiId);
ok(`expected CMS_TABLE_SUFFIX ${expectedSuffix}`);

const requiredFns = (MANIFEST.lambdaFunctions || []).filter((f) => f.required !== false);
const optionalNamed = [
  'TownOfWileyCmsChangeNotifier',
  'TownOfWileyCmsMediaUpload',
  'TownOfWileyCommunityCalendar',
];

const listed = awsJson(['lambda', 'list-functions']).Functions || [];
const byName = new Map(listed.map((f) => [f.FunctionName, f]));

for (const entry of [...requiredFns, ...optionalNamed.map((n) => ({ functionName: n }))]) {
  const name = entry.functionName;
  if (!name || !byName.has(name)) {
    if (entry.required) fail(`missing required Lambda ${name}`);
    else warn(`optional Lambda not deployed: ${name}`);
    continue;
  }
  const cfg = awsJson(['lambda', 'get-function-configuration', '--function-name', name]);
  const env = cfg.Environment?.Variables || {};
  const envBlob = JSON.stringify(env);
  if (envBlob.includes('570912405222') && name !== 'TownOfWileySevereWeatherBackend') {
    fail(`${name} env still references personal account 570912405222`);
  } else if (envBlob.includes('570912405222') && name === 'TownOfWileySevereWeatherBackend') {
    ok(`${name} SMS ARN still on 570 phone (RAM share TownOfWiley-SMS-TollFree) — expected until number moves`);
  }

  if (name === 'TownOfWileyCmsChangeNotifier') {
    if (env.CMS_TABLE_SUFFIX !== expectedSuffix) {
      fail(
        `CmsChangeNotifier CMS_TABLE_SUFFIX=${env.CMS_TABLE_SUFFIX || '(empty)'} expected ${expectedSuffix}`,
      );
    } else {
      ok('CmsChangeNotifier CMS_TABLE_SUFFIX matches inventory');
    }
    if (env.CMS_SNAPSHOT_BUCKET !== BINDINGS.hosting.s3Bucket) {
      fail(`CmsChangeNotifier snapshot bucket ${env.CMS_SNAPSHOT_BUCKET}`);
    }
    if (env.COGNITO_USER_POOL_ID !== BINDINGS.cognito.userPoolId) {
      fail(`CmsChangeNotifier Cognito pool ${env.COGNITO_USER_POOL_ID}`);
    }
    const esm = awsJson([
      'lambda',
      'list-event-source-mappings',
      '--function-name',
      name,
    ]).EventSourceMappings || [];
    if (esm.length < 8) fail(`CmsChangeNotifier only ${esm.length} stream mappings`);
    const soft = esm.filter(
      (m) => m.BisectBatchOnFunctionError !== true || Number(m.MaximumRetryAttempts) < 0,
    );
    if (soft.length) {
      fail(
        `CmsChangeNotifier ${soft.length} ESM(s) missing bisect/bounded retries (AWS stream guidance)`,
      );
    } else {
      ok(`CmsChangeNotifier ${esm.length} ESMs bisect + bounded retries`);
    }
  }

  if (name === 'TownOfWileyCommunityCalendar') {
    if (env.COGNITO_USER_POOL_ID !== BINDINGS.cognito.userPoolId) {
      fail(
        `CommunityCalendar Cognito ${env.COGNITO_USER_POOL_ID} != staff pool ${BINDINGS.cognito.userPoolId}`,
      );
    } else {
      ok('CommunityCalendar Cognito matches Townofwiley-staff');
    }
  }

  const manifestEntry = (MANIFEST.lambdaFunctions || []).find((f) => f.functionName === name);
  if (manifestEntry?.functionUrlEndpoint) {
    try {
      const urlCfg = awsJson(['lambda', 'get-function-url-config', '--function-name', name]);
      const live = (urlCfg.FunctionUrl || '').replace(/\/$/, '');
      const expected = manifestEntry.functionUrlEndpoint.replace(/\/$/, '');
      if (live !== expected) {
        fail(`${name} Function URL drift live=${live} manifest=${expected}`);
      } else {
        ok(`${name} Function URL matches manifest`);
      }
    } catch {
      if (manifestEntry.functionUrl?.required) fail(`${name} missing Function URL`);
    }
  }
}

const runtime = await fetchText('https://townofwiley.gov/runtime-config.js');
const admin = await fetchText('https://townofwiley.gov/runtime-config-admin.js');
if (!runtime.text.includes(BINDINGS.appSync.graphqlEndpoint)) {
  fail('runtime-config.js missing Gen1 AppSync endpoint');
} else {
  ok('runtime-config.js AppSync endpoint');
}
if (runtime.text.includes('x7poehudqvamneqni5s6e2cjxy')) {
  fail('runtime-config.js still references deprecated Gen2 AppSync id');
}
if (admin.contentType.includes('html') || admin.text.trimStart().startsWith('<!')) {
  fail('runtime-config-admin.js served HTML (SPA fallback)');
} else {
  ok('runtime-config-admin.js is JS');
}
if (admin.text.includes('x7poehudqvamneqni5s6e2cjxy')) {
  fail('runtime-config-admin.js still references deprecated Gen2 AppSync id');
}
if (!admin.text.includes('mediaUpload') || !admin.text.includes('auditLog')) {
  fail('runtime-config-admin.js missing cms.mediaUpload and/or cms.auditLog');
} else {
  ok('runtime-config-admin.js has mediaUpload + auditLog');
}
if (!admin.text.includes(BINDINGS.appSync.apiId)) {
  warn('runtime-config-admin.js clerkSetup studio URL may not point at Gen1 AppSync apiId');
}

const snapshot = await fetchText('https://townofwiley.gov/cms-revision.json');
try {
  const rev = JSON.parse(snapshot.text);
  ok(`cms-revision savedAt ${rev.savedAt || rev.revision}`);
} catch {
  fail('cms-revision.json not JSON');
}

console.log('');
console.log(`Audit complete: ${failures.length} failure(s), ${warnings.length} warning(s)`);
if (failures.length) process.exit(1);
