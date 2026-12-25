/**
 * Independent test for the model-catalog sync: display-name semantics, row →
 * DSH entry mapping, listing parsing, and the sync cycle's refusals.
 *
 * `host/model-sync/*.js` is plain ESM with no DSH imports, so it runs directly in
 * Node with an injected `fetch`. Run: node --test test/
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { BILLING_LABELS, displayName, fmtWindow, nameOk, PLATFORM_LABELS } from '../host/model-sync/naming.js';
import {
  GENERATED_COMPAT, MODALITIES, REASONING_LEVELS, buildCatalog, buildEntry, isGeneratedReasoning,
  quotaSourceOf,
  modalitiesOf, reasoningLevelsOf,
} from '../host/model-sync/catalog.js';
import {
  ANTHROPIC_VERSION, MAX_RESPONSE_BYTES, fetchModels, fillMissingPlatforms, listingUrl, parseListing,
} from '../host/model-sync/listing.js';
import { createModelSync, CYCLE_TIMEOUT_MS } from '../host/model-sync/sync.js';
import {
  DEFAULT_BOOT_MS, DEFAULT_INTERVAL_MS, DEFAULT_INTERVAL_SEC, INTERVAL_SEC_LIMITS, DEFAULT_ROUTES, DEFAULT_SETTINGS_NS,
  MODELS_PATH, mountModelSync, resolveSyncOptions, normalizeIntervalSec,
  createModelsSurface, DEFAULT_RETRY_MS, DEFAULT_RETRY_MAX_MS,
} from '../host/model-sync/mount.js';

// ── constants ───────────────────────────────────────────────────────────────
assert.equal(MODELS_PATH, '/dsh-session-insight/models');
assert.equal(DEFAULT_SETTINGS_NS, 'llm-pi-ai');
assert.deepEqual([...DEFAULT_ROUTES], ['ai-router']);
assert.equal(DEFAULT_INTERVAL_MS, 600_000);
assert.equal(DEFAULT_BOOT_MS, 20_000);
assert.deepEqual([...MODALITIES], ['text', 'image']);
assert.equal(REASONING_LEVELS.at(-1), 'max');
assert.equal(ANTHROPIC_VERSION, '2023-06-01');
assert.equal(MAX_RESPONSE_BYTES, 4 * 1024 * 1024);
assert.equal(PLATFORM_LABELS.workbuddy, 'WorkBuddy');
assert.equal(BILLING_LABELS.free_pool, undefined, 'free_pool is folded into Free, not a third label');
assert.equal(displayName('x', { name: 'X', backends: ['workbuddy'], billing: 'free_pool' }), 'WorkBuddy · Free · X');

// ── naming ──────────────────────────────────────────────────────────────────
assert.equal(fmtWindow(1_000_000), '1M');
assert.equal(fmtWindow(960_000), '960K');
assert.equal(fmtWindow(192_000), '192K');
assert.equal(fmtWindow(undefined), '');
// Must match router/dsh_names.fmt_window byte for byte, or the two writers of
// one profile ping-pong forever: `1048576` is 1M (not `1.0M`), `10485765` is 10M.
for (const [tokens, want] of [[1_048_576, '1M'], [1_500_000, '1.5M'], [2_000_000, '2M'], [10_485_765, '10M']]) {
  assert.equal(fmtWindow(tokens), want, `window ${tokens}`);
}
assert.equal(fmtWindow(0), '');

const direct = { name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 };
assert.equal(displayName('kimi-k3', direct), 'WorkBuddy · Paid · Kimi-K3 · 1M');
assert.equal(displayName('kimi-k3', { ...direct, source_type: 'equiv', source_kind: 'failover' }),
  'Auto Failover · Paid · Kimi-K3 · 1M',
  'an equivalents row labels its platform segment Auto Failover, never a drifting platform name');
assert.equal(displayName('kimi-k3', { ...direct, source_type: 'equiv', source_kind: 'aggregate' }),
  'Aggregate · Paid · Kimi-K3 · 1M', 'a hand-built aggregate says Aggregate, so the two stay distinguishable');
assert.equal(displayName('kimi-k3', { ...direct, source_type: 'equiv' }), 'Custom · Paid · Kimi-K3 · 1M',
  'a router that predates source_kind still renders the legacy word');
for (const stale of ['Aggregate', 'Auto Failover', 'Custom']) {
  assert.equal(
    displayName('kimi-k3', { ...direct, source_type: 'equiv', source_kind: 'aggregate', name: `${stale} · Paid · Kimi-K3` }),
    'Aggregate · Paid · Kimi-K3 · 1M', `a stale ${stale} prefix is stripped before re-emitting`);
}
assert.equal(displayName('hy4', { name: 'Hy4', backends: ['workbuddy'], billing: 'free', source_type: 'equiv', source_kind: 'failover' })
  .split(' · ').length, 3, 'both source types emit the same segment count');
assert.ok(!/直连/iu.test(displayName('hy4', direct)), 'a direct row never says 直连');
assert.equal(displayName('mystery', { name: 'Mystery' }), 'Mystery',
  'no platform and no capacity degrades to the bare model name');
assert.equal(displayName('x', { name: 'X · Trae' }), 'X', 'legacy router marker is stripped');
assert.equal(displayName('x', { name: 'X', backends: ['oc-go', 'oc-zen'], billing: 'free' }),
  'OpenCode Go/OpenCode Zen · Free · X');
assert.equal(displayName('flint-40b', { name: 'flint-40b-free', backends: ['oc-zen'], billing: 'free' }),
  'OpenCode Zen · Free · flint-40b', 'a "-free" tail is not repeated beside Free');

// idempotent: feeding the generated name back yields the same string
for (const [id, row] of [
  ['kimi-k3', direct],
  ['hy4-flash', { name: 'Hy4-Flash', backends: ['workbuddy'], billing: 'free', context_window: 960_000 }],
  ['hy4flash-free', { name: 'Hy4-flash 限免', backends: ['workbuddy'], billing: 'free', context_window: 960_000 }],
  ['hy4flash-free-legacy', { name: 'Hy4-flash 限免', backends: ['workbuddy'], billing: 'free_pool', context_window: 960_000 }],
  ['auto', { name: 'auto', backends: ['workbuddy'], billing: 'free', context_window: 256_000 }],
]) {
  const once = displayName(id, row);
  assert.equal(displayName(id, { ...row, name: once }), once, `idempotent for ${id}`);
}

assert.equal(nameOk('WorkBuddy · Paid · Kimi-K3 · 1M'), true);
assert.equal(nameOk('Hy4 · 付费源待命'), false);
assert.equal(nameOk('Hy4 · Trae'), false);
assert.equal(nameOk('Kimi-K3'), true, 'a degraded plain name is still inside the contract');
// 标记词同时也是合法的平台段：trae 后端有个模型真名就叫「Trae 默认」，
// 它的合规显示名里必然含有 ` · Trae`。按子串判会把正常行判成违规，整份清单一
// 个模型都写不进去（实测：profile 从 2026-11-29 起整轮同步失败，思考强度菜单
// 因此永远不出现）。只判结尾才能既拦住遗留标记、又放行平台段。
assert.equal(nameOk('Trae · 免费 · Trae 默认'), true, 'platform segment is not a legacy marker');

// ── catalog: row → entry ────────────────────────────────────────────────────
const row = {
  id: 'kimi-k3',
  name: 'Kimi-K3',
  backends: ['workbuddy'],
  billing: 'paid',
  input: ['text', 'image'],
  context_window: 1_000_000,
  max_tokens: 32_000,
  reasoning: { levels: ['off', 'low', 'high', 'max'], default: 'high' },
};
assert.deepEqual(modalitiesOf(row), ['text', 'image']);
assert.equal(modalitiesOf({}), undefined, 'an undeclared modality list stays unknown');
assert.deepEqual(reasoningLevelsOf(row), ['off', 'low', 'high', 'max']);
assert.equal(reasoningLevelsOf({ reasoning: { effort: 'medium' } }), undefined);

assert.equal(isGeneratedReasoning(undefined), true);
assert.equal(isGeneratedReasoning({ off: null, low: 'low' }), true);
assert.equal(isGeneratedReasoning({ off: null }), false, 'an all-off block is not this module\'s output');
assert.equal(isGeneratedReasoning({ low: 'light' }), false, 'a foreign wire value marks a hand-tuned block');
assert.equal(isGeneratedReasoning({ turbo: 'turbo' }), false);

const entry = buildEntry('kimi-k3', row);
assert.deepEqual(entry, {
  id: 'kimi-k3',
  name: 'WorkBuddy · Paid · Kimi-K3 · 1M',
  input: ['text', 'image'],
  contextWindow: 1_000_000,
  maxTokens: 32_000,
  reasoningEfforts: { off: null, low: 'low', high: 'high', max: 'max' },
  compat: { ...GENERATED_COMPAT },
});

// a hand-tuned reasoning block survives: only the other generated fields refresh
const handTuned = {
  id: 'kimi-k3',
  name: 'Kimi-K3',
  input: ['text'],
  reasoningEfforts: { low: 'light', high: 'high' },
  compat: { forceAdaptiveThinking: false, custom: true },
  maxRequestImages: 8,
};
const kept = buildEntry('kimi-k3', row, handTuned);
assert.deepEqual(kept.reasoningEfforts, { low: 'light', high: 'high' });
assert.deepEqual(kept.compat, { forceAdaptiveThinking: false, custom: true });
assert.deepEqual(kept.input, ['text', 'image'], 'declared modalities still refresh');
assert.equal(kept.name, 'WorkBuddy · Paid · Kimi-K3 · 1M');
assert.equal(kept.maxRequestImages, 8, 'fields this module does not own survive');

// a silent row keeps what the entry already declared
const silent = buildEntry('kimi-k3', { backends: ['workbuddy'], billing: 'paid' }, { id: 'kimi-k3', input: ['text'], contextWindow: 123 });
assert.deepEqual(silent.input, ['text'], 'an undeclared modality list is not overwritten with a guess');
assert.equal(silent.contextWindow, 123);

// a non-thinking model drops the block and the compat switches it needed
const flat = buildEntry('flat', { name: 'Flat', backends: ['workbuddy'], billing: 'free', reasoning: { levels: ['off'] } }, { compat: { ...GENERATED_COMPAT } });
assert.equal(flat.reasoningEfforts, undefined);
assert.equal(flat.compat, undefined);

// the two compat switches leave a user's other switches alone
const mixed = buildEntry('mix', { name: 'Mix', reasoning: { levels: ['low'] } }, { compat: { allowEmptySignature: false, extra: true } });
assert.deepEqual(mixed.compat, { allowEmptySignature: true, extra: true, forceAdaptiveThinking: true });

const { entries, invalid } = buildCatalog([
  { id: 'a', row: { name: 'A', backends: ['workbuddy'], billing: 'paid', context_window: 1000 } },
  { id: 'b', row: { name: 'B · Trae' } },
], new Map());
assert.equal(entries.length, 2);
assert.deepEqual(invalid, [], 'the legacy marker is stripped before the gate runs');

const refused = buildCatalog([{ id: 'c', row: { name: 'C' } }], new Map());
assert.deepEqual(refused.invalid, []);

// The gateway states which plan pays per row (`ai-shim`'s `quota.source`); a DSH
// model entry cannot carry that field, so the sync lifts it out and the Host
// serves it beside the catalog.
const withQuota = buildCatalog([
  { id: 'wb', row: { name: 'WB', quota: { source: 'workbuddy', basis: 'single' } } },
  { id: 'mixed', row: { name: 'M', quota: { source: null, basis: 'mixed' } } },
  { id: 'silent', row: { name: 'S' } },
  { id: 'plain', row: { name: 'P', quota: 'nonsense' } },
], new Map());
assert.deepEqual(withQuota.quotaSources, { wb: 'workbuddy', mixed: null },
  'a stated source and a stated "nothing readable" both survive; silence is not a verdict');
assert.equal(withQuota.entries.some((entry) => 'quota' in entry), false,
  'the entry itself stays inside the pi-ai schema');
assert.deepEqual(quotaSourceOf({ quota: { source: 'oc', basis: 'single' } }), 'oc');
assert.equal(quotaSourceOf({ quota: { source: null, basis: 'unreadable' } }), null);
assert.equal(quotaSourceOf({ name: 'no quota field' }), undefined);

// ── listing ─────────────────────────────────────────────────────────────────
assert.equal(listingUrl('https://gw.example', 'anthropic-messages'), 'https://gw.example/v1/models?limit=1000');
assert.equal(listingUrl('https://gw.example/v1', 'anthropic-messages'), 'https://gw.example/v1/models?limit=1000',
  'one trailing /v1 is normalised away, not doubled');
assert.equal(listingUrl('https://gw.example/v1/', 'openai-completions'), 'https://gw.example/v1/models');
assert.equal(listingUrl('https://gw.example/v1beta', 'google-generative-ai'), 'https://gw.example/v1beta/models?pageSize=1000');

assert.deepEqual(parseListing({ data: [{ id: 'a' }, { id: 'a' }, { id: 'b' }, { no: 'id' }] }).map((pair) => pair.id), ['a', 'b']);
assert.deepEqual(parseListing({ models: { m1: { id: 'ignored' }, m2: { name: 'M2' } } }).map((pair) => pair.id), ['m1', 'm2'],
  'an enriched models map keys the id');
assert.throws(() => parseListing({ nope: true }), /neither a "data" array nor a "models" map/u);

const cold = [{ id: 'a' }, { id: 'b', backends: [] }, { id: 'c', backends: ['workbuddy'] }];
fillMissingPlatforms(cold);
assert.deepEqual(cold.map((row2) => row2.backends), [['workbuddy'], ['workbuddy'], ['workbuddy']],
  'a single-platform listing fills the rows a cold gateway left blank');
const twoPlatforms = [{ id: 'a', backends: ['workbuddy'] }, { id: 'b', backends: ['oc-zen'] }, { id: 'c' }];
fillMissingPlatforms(twoPlatforms);
assert.equal(twoPlatforms[2].backends, undefined, 'two platforms: no guessing');

const fakeResponse = (body, init = {}) => ({
  ok: init.ok ?? true,
  status: init.status ?? 200,
  headers: { get: (name) => (name === 'content-length' ? (init.length ?? null) : null) },
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

{
  let seenUrl;
  let seenHeaders;
  const rows = await fetchModels({
    baseURL: 'https://gw.example',
    api: 'anthropic-messages',
    apiKey: 'sk-test',
    fetchImpl: async (url, init) => { seenUrl = url; seenHeaders = init.headers; return fakeResponse({ data: [{ id: 'a', name: 'A', backends: ['workbuddy'], billing: 'paid' }] }); },
  });
  assert.equal(seenUrl, 'https://gw.example/v1/models?limit=1000');
  assert.equal(seenHeaders['x-api-key'], 'sk-test');
  assert.equal(seenHeaders['anthropic-version'], ANTHROPIC_VERSION);
  assert.equal(rows[0].id, 'a');
}

{
  let seenUrl;
  await fetchModels({
    baseURL: 'https://gw.example/v1',
    api: 'openai-completions',
    apiKey: 'sk-test',
    fetchImpl: async (url) => { seenUrl = url; return fakeResponse({ data: [] }); },
  });
  assert.equal(seenUrl, 'https://gw.example/v1/models', 'OpenAI protocols keep the base path');
}

await assert.rejects(
  fetchModels({ baseURL: 'https://gw.example', api: 'openai-completions', fetchImpl: async () => fakeResponse({}, { ok: false, status: 401 }) }),
  (error) => error.message === 'http-401',
);
await assert.rejects(
  fetchModels({ baseURL: 'https://gw.example', api: 'openai-completions', fetchImpl: async () => fakeResponse('not json') }),
  (error) => error.message === 'shape',
);
await assert.rejects(
  fetchModels({ baseURL: 'https://gw.example', api: 'openai-completions', maxBytes: 8, fetchImpl: async () => fakeResponse('{"data":[{"id":"a"}]}') }),
  (error) => error.message === 'oversized',
);
await assert.rejects(
  fetchModels({ baseURL: 'https://gw.example', api: 'openai-completions', fetchImpl: async () => { throw new Error('ECONNREFUSED'); } }),
  (error) => error.message === 'network',
);

// ── sync cycle ──────────────────────────────────────────────────────────────
const target = { settingsNs: 'llm-pi-ai', route: 'ai-router', baseURL: 'https://gw.example', api: 'anthropic-messages', apiKey: 'sk-test' };
const listing = { data: [
  { id: 'kimi-k3', name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', input: ['text', 'image'], context_window: 1_000_000, max_tokens: 32_000 },
] };
const makeSync = (overrides = {}) => {
  const writes = [];
  const warnings = [];
  const sync = createModelSync({
    readTarget: async () => target,
    readStored: () => [],
    writeModels: async (routeTarget, models) => { writes.push({ routeTarget, models }); },
    fetchImpl: async () => fakeResponse(listing),
    now: () => 1,
    logger: { warn: (message) => warnings.push(message), info: () => {} },
    ...overrides,
  });
  return { sync, writes, warnings };
};

{
  const { sync, writes } = makeSync();
  const outcome = await sync.run();
  assert.equal(outcome.reason, 'written');
  assert.equal(outcome.count, 1);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].models[0].name, 'WorkBuddy · Paid · Kimi-K3 · 1M');
  assert.deepEqual(writes[0].models[0].input, ['text', 'image']);
  assert.equal(sync.last.reason, 'written');
  assert.equal(sync.running, false);
}

{
  const stored = buildEntry('kimi-k3', listing.data[0]);
  const { sync, writes } = makeSync({ readStored: () => [stored] });
  const outcome = await sync.run();
  assert.equal(outcome.reason, 'unchanged', 'an identical catalog is not rewritten');
  assert.equal(writes.length, 0);
}

{
  const { sync, writes } = makeSync({ readTarget: async () => null });
  assert.equal((await sync.run()).reason, 'no-route');
  assert.equal(writes.length, 0);
}

{
  const { sync, writes } = makeSync({ fetchImpl: async () => fakeResponse({ data: [] }) });
  const outcome = await sync.run();
  assert.equal(outcome.reason, 'empty-listing');
  assert.equal(writes.length, 0, 'an empty listing never blanks the picker');
}

{
  const { sync, writes, warnings } = makeSync({ fetchImpl: async () => fakeResponse({}, { ok: false, status: 503 }) });
  const outcome = await sync.run();
  assert.equal(outcome.reason, 'fetch-failed');
  assert.equal(outcome.detail, 'http-503');
  assert.equal(writes.length, 0);
  assert.match(warnings.at(-1), /http-503/u);
}

{
  // A row whose generated name would leave the contract refuses the whole listing.
  const { sync, writes } = makeSync({
    fetchImpl: async () => fakeResponse({ data: [{ id: 'x', name: 'X · 付费源待命', backends: ['workbuddy'], billing: 'paid' }] }),
  });
  const outcome = await sync.run();
  assert.equal(outcome.reason, 'written', 'the marker is stripped before the gate, so the listing is writable');
  assert.equal(writes[0].models[0].name, 'WorkBuddy · Paid · X');
}

{
  const { sync } = makeSync({ writeModels: async () => { throw new Error('Config field "providers" is not volatile'); } });
  const outcome = await sync.run();
  assert.equal(outcome.reason, 'write-failed');
  assert.match(outcome.detail, /not volatile/u);
}

{
  // single flight: two callers share one cycle
  let fetches = 0;
  const { sync } = makeSync({ fetchImpl: async () => { fetches += 1; await new Promise((resolve) => setTimeout(resolve, 5)); return fakeResponse(listing); } });
  const [first, second] = await Promise.all([sync.run(), sync.run()]);
  assert.equal(fetches, 1);
  assert.deepEqual(first, second);
}

{
  // added/removed are reported for the log line
  const stored = buildEntry('old-model', { name: 'Old', backends: ['workbuddy'], billing: 'paid' });
  const { sync } = makeSync({ readStored: () => [stored] });
  const outcome = await sync.run();
  assert.equal(outcome.added, 1);
  assert.equal(outcome.removed, 1);
}

// ── interval setting vs environment ─────────────────────────────────────────
// The cadence is a user preference now (`models.syncIntervalSec`, volatile → the
// settings page owns it), and the environment variable stays an operator's hard
// override. Three things must hold: an unset variable is not read as "0", the
// setting is honored, and an explicit variable beats it.
assert.equal(DEFAULT_INTERVAL_SEC, 600);
assert.equal(DEFAULT_INTERVAL_MS, DEFAULT_INTERVAL_SEC * 1000);
assert.equal(normalizeIntervalSec(undefined), 600, 'absent → default');
assert.equal(normalizeIntervalSec('nope'), 600, 'unparsable → default');
assert.equal(normalizeIntervalSec(0), 0, '0 survives: it means "no background polling"');
assert.equal(normalizeIntervalSec(5), INTERVAL_SEC_LIMITS.min, 'the floor is clamped, not accepted');
assert.equal(normalizeIntervalSec(9e9), INTERVAL_SEC_LIMITS.max, 'the ceiling keeps setInterval sane');
assert.equal(normalizeIntervalSec({ get: () => 45 }), 45, 'a volatile ref is unwrapped');

assert.deepEqual(resolveSyncOptions({}), {
  enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'],
  intervalMs: 600_000, intervalSource: 'setting', bootMs: 20_000, staleMs: 300_000,
});
assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_STALE_MS: '1000' }).staleMs, 1_000);
assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC: '0' }).enabled, false);
assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC: 'off' }).enabled, false);
assert.deepEqual(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_ROUTES: ' ai-router , other ' }).routes, ['ai-router', 'other']);
assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC_MS: '60000' }).intervalMs, 60_000);
assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC_MS: 'soon' }).intervalMs, 600_000);
assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_SETTINGS_NS: 'llm-pi-ai-2' }).settingsNs, 'llm-pi-ai-2');

{
  // An unset variable must not be parsed as an interval: `Number('')` is 0, which
  // would silently read as「polling disabled」and quietly drop the ten-minute default.
  const unset = resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC_MS: '' });
  assert.equal(unset.intervalSource, 'setting');
  assert.equal(unset.intervalMs, 600_000);
  assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC_MS: '   ' }).intervalSource, 'setting');

  // The setting is in charge when the environment says nothing…
  const fromSetting = resolveSyncOptions({}, 30);
  assert.equal(fromSetting.intervalMs, 30_000);
  assert.equal(fromSetting.intervalSource, 'setting');
  assert.equal(resolveSyncOptions({}, { get: () => 45 }).intervalMs, 45_000, 'the volatile ref is the setting');
  assert.equal(resolveSyncOptions({}, 0).intervalMs, 0, 'the setting can turn background polling off');

  // …and an explicit variable wins over it: the settings page must not silently
  // rewrite an interval an operator pinned in the deployment.
  const pinned = resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC_MS: '120000' }, 30);
  assert.equal(pinned.intervalMs, 120_000);
  assert.equal(pinned.intervalSource, 'env');
  assert.equal(resolveSyncOptions({ DSH_SESSION_INSIGHT_MODEL_SYNC_MS: '0' }, 30).intervalMs, 0,
    'an operator can pin "no polling" too');
}

// ── framework glue: cache-first read, background revalidation ──────────────
{
  // A fake Host: settings document (whose stored list the update mutates, like
  // DSH does), credential store, web server, and the route it registers.
  const routeProfile = {
    displayName: 'AI Router', api: 'anthropic-messages', baseURL: 'https://gw.example', apiKeyEnv: 'AI_ROUTER_API_KEY',
    models: [{ id: 'kimi-k3', name: 'Kimi-K3' }],
  };
  const descriptor = {
    ns: 'llm-pi-ai',
    user: { providers: { 'ai-router': routeProfile } },
    value: { providers: { 'ai-router': routeProfile } },
  };
  const updates = [];
  const creds = [];
  const registered = new Map();
  const disposers = [];
  const scoped = {
    get: (name) => ({
      settings: {
        describe: () => [descriptor],
        update: async (ns, patch) => {
          updates.push({ ns, patch });
          routeProfile.models = patch.providers['ai-router'].models;
        },
      },
      credentials: { resolve: async (ref) => { creds.push(ref); return { value: 'sk-live' }; } },
      webServer: { register: (definition) => { registered.set(definition.path, definition); return () => {}; } },
    })[name],
    effect: (callback, name) => { disposers.push({ name, dispose: callback() }); },
    logger: { info: () => {}, warn: () => {} },
  };

  const originalFetch = globalThis.fetch;
  const calls = [];
  const listing = { data: [
    { id: 'kimi-k3', name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', input: ['text', 'image'], context_window: 1_000_000, max_tokens: 32_000, quota: { source: 'workbuddy', basis: 'single', backends: { workbuddy: 'workbuddy' } } },
    { id: 'glm-5.3', name: 'GLM-5.3', backends: ['workbuddy'], billing: 'paid', input: ['text', 'image'], context_window: 1_000_000, max_tokens: 64_000, quota: { source: 'workbuddy', basis: 'single', backends: { workbuddy: 'workbuddy' } } },
  ] };
  let release = () => {};
  let gate = null;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, headers: init.headers });
    if (gate !== null) await gate;
    return fakeResponse(listing);
  };

  const read = () => registered.get(MODELS_PATH).resource(new Request('http://127.0.0.1:3080/dsh-session-insight/models'));
  const timeout = (ms, label) => new Promise((_, reject) => { setTimeout(() => { reject(new Error(label)); }, ms); });

  try {
    const mounted = mountModelSync(scoped, {
      enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'], intervalMs: 0, bootMs: 0, staleMs: 300_000,
    });

    // 1. The first look paints the stored list and answers before the gateway does.
    gate = new Promise((resolve) => { release = resolve; });
    const first = await Promise.race([read(), timeout(1_000, 'a plain read blocked on the gateway')]);
    const painted = await first.json();
    assert.deepEqual(painted.models.map((model) => model.id), ['kimi-k3'], 'the stored catalog is the cache');
    assert.equal(painted.stale, true, 'never synced yet');
    assert.equal(painted.refreshing, true, 'the background revalidation is already running');
    assert.equal(painted.route, 'ai-router');
    assert.equal(painted.baseURL, 'https://gw.example');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://gw.example/v1/models?limit=1000');
    assert.equal(calls[0].headers['x-api-key'], 'sk-live', 'the route key is resolved through the credential store');
    assert.deepEqual(new Set(creds), new Set(['AI_ROUTER_API_KEY']), 'the route key comes from the credential store');

    // 2. The revalidation lands: it writes the drift through settings, and the next
    //    read shows the refreshed catalog as a cache, not as a wait.
    release();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    assert.equal(updates.length, 1);
    assert.equal(updates[0].ns, 'llm-pi-ai');
    assert.deepEqual(Object.keys(updates[0].patch), ['providers']);
    assert.deepEqual(updates[0].patch.providers['ai-router'].models.map((entry) => entry.id), ['kimi-k3', 'glm-5.3']);
    assert.deepEqual(updates[0].patch.providers['ai-router'].models[0].input, ['text', 'image']);
    gate = null;

    const before = calls.length;
    const second = await (await read()).json();
    assert.deepEqual(second.models.map((model) => model.id), ['kimi-k3', 'glm-5.3']);
    assert.equal(second.stale, false, 'the successful cycle marks the catalog fresh');
    assert.equal(second.refreshing, false);
    assert.equal(second.last.reason, 'written');
    assert.equal(calls.length, before, 'a fresh read does not hit the gateway again');
    // The route also carries the gateway's own「哪个模型在哪份订阅上」map: model
    // entries cannot hold it, and the Client needs it before it can decide what
    // the sidebar foot should display.
    assert.deepEqual(second.quotaSources, { 'kimi-k3': 'workbuddy', 'glm-5.3': 'workbuddy' });
    assert.equal(typeof second.quotaSourcesAt, 'number');

    // 3. `force=1` is the explicit path and does wait for the gateway.
    const forced = await (await registered.get(MODELS_PATH).resource(new Request('http://127.0.0.1:3080/dsh-session-insight/models?force=1'))).json();
    assert.equal(calls.length, before + 1);
    assert.equal(forced.last.reason, 'unchanged', 'no drift now, so nothing is rewritten');
    assert.equal(updates.length, 1);

    // 4. A POST is refused; the route is read-only.
    const rejected = await registered.get(MODELS_PATH).resource(new Request('http://127.0.0.1:3080/dsh-session-insight/models', { method: 'POST' }));
    assert.equal(rejected.status, 405);

    mounted.stop();
    assert.deepEqual(disposers.map((row) => row.name), [
      'dsh-session-insight: model sync loop',
      'dsh-session-insight: model sync surface',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

{
  // No settings entry, no route, or a disabled loop: mounting is still harmless.
  const empty = { get: () => undefined, effect: () => {}, logger: { info: () => {}, warn: () => {} } };
  const mounted = mountModelSync(empty, { enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'], intervalMs: 0, bootMs: 0, staleMs: 300_000 });
  assert.equal((await mounted.sync.run()).reason, 'no-route');
  mounted.stop();
}

test('the models route is claimed before settings exists', async () => {
  // Regression: the route used to be registered only from inside
  // `inject(['settings'])`. When that pass never runs the path 404s forever while
  // every other route of the same plugin works, and the client can only report an
  // error. It is now claimed as soon as `webServer` exists, answers
  // `syncUnavailable` with a reason until the loop attaches, and serves the live
  // catalog afterwards.
  const registered = new Map();
  const web = {
    get: (name) => ({ webServer: { register: (definition) => { registered.set(definition.path, definition); return () => { registered.delete(definition.path); }; } } })[name],
    logger: { info: () => {}, warn: () => {} },
  };
  const options = { enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'], intervalMs: 0, bootMs: 0, staleMs: 300_000 };
  const surface = createModelsSurface(web, options);
  assert.equal(registered.get(MODELS_PATH)?.path, MODELS_PATH, 'the path is claimed immediately');
  assert.equal(surface.mounted, false);

  const read = async (method = 'GET') => {
    const response = await registered.get(MODELS_PATH).resource(new Request('http://127.0.0.1:3080' + MODELS_PATH, { method }));
    const text = await response.text();
    // A 405 answers plain text (`method not allowed`); only the JSON bodies parse.
    return { status: response.status, body: text.startsWith('{') ? JSON.parse(text) : text };
  };
  const empty = await read();
  assert.equal(empty.status, 200, 'no 404: the route exists before the loop does');
  assert.equal(empty.body.syncUnavailable, true);
  assert.equal(empty.body.reason, 'settings-unavailable', 'the reason is actionable, not a silent gap');
  assert.deepEqual(empty.body.models, []);
  assert.equal((await read('POST')).status, 405, 'still read-only');

  surface.attach({
    catalog: async () => ({ ...empty.body, syncUnavailable: undefined, route: 'ai-router', models: [{ id: 'kimi-k3' }], count: 1, quotaSources: { 'kimi-k3': 'workbuddy' } }),
    sync: { last: { reason: 'written' } },
    status: () => ({}),
  });
  assert.equal(surface.mounted, true);
  const live = await read();
  assert.equal(live.body.route, 'ai-router');
  assert.deepEqual(live.body.quotaSources, { 'kimi-k3': 'workbuddy' });
  assert.equal(live.body.last.reason, 'written');
  surface.dispose();
  assert.equal(registered.size, 0, 'disposal releases the path');
});

test('a wedged cycle is abandoned, so the loop cannot freeze', async () => {
  // Regression: `run` is single-flight. One promise that never settles (a
  // credential or settings resolve that hangs) used to become the answer for
  // every later read — the catalog and the billing-source map stayed frozen at
  // the boot failure until the process restarted.
  assert.equal(CYCLE_TIMEOUT_MS, 90_000);
  let calls = 0;
  const sync = createModelSync({
    readTarget: async () => ({ route: 'ai-router', settingsNs: 'llm-pi-ai', baseURL: 'https://gw.example', api: 'openai-completions' }),
    readStored: async () => [],
    writeModels: async () => {},
    // First cycle hangs forever, after that the gateway answers normally.
    fetchImpl: () => {
      calls += 1;
      // Hangs past the cycle deadline, then settles on its own so the listing's own
      // abort timer is released and the test process can exit.
      if (calls === 1) return new Promise((_, reject) => { setTimeout(() => { reject(new Error('too slow')); }, 300); });
      return Promise.resolve(new Response(JSON.stringify({ data: [{ id: 'kimi-k3', name: 'Kimi-K3' }] }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }));
    },
    now: () => 1,
    cycleTimeoutMs: 20,
    logger: { warn: () => {}, info: () => {} },
  });
  const first = await sync.run();
  assert.equal(first.reason, 'timeout', 'the hung cycle is reported, not waited on');
  assert.equal(first.ok, false);
  const second = await sync.run();
  assert.equal(second.reason, 'written', 'the next cycle runs instead of joining the dead one');
  assert.equal(sync.last.reason, 'written');
  assert.equal(calls, 2);
});

test('an unhealthy cycle arms one short retry', async () => {
  assert.equal(DEFAULT_RETRY_MS, 60_000);
  assert.equal(DEFAULT_RETRY_MAX_MS, 5 * 60_000);
  let listings = 0;
  const registered = new Map();
  const descriptor = { ns: 'llm-pi-ai', value: { providers: { 'ai-router': { baseURL: 'https://gw.example', models: [] } } }, user: {} };
  const scoped = {
    get: (name) => ({
      settings: { describe: () => [descriptor], update: async () => {} },
      credentials: { resolve: async () => ({ value: 'k' }) },
      webServer: { register: (definition) => { registered.set(definition.path, definition); return () => {}; } },
    })[name],
    effect: (cb) => { cb(); return () => {}; },
    logger: { info: () => {}, warn: () => {} },
  };
  const originalFetch = globalThis.fetch;
  // The first listing is an anonymous 401 (a boot race: the credential store has
  // not hydrated yet); every later one answers normally.
  globalThis.fetch = async (url) => {
    if (!String(url).includes('/models')) return new Response('', { status: 404 });
    listings += 1;
    if (listings === 1) return new Response('unauthorized', { status: 401 });
    return new Response(JSON.stringify({ data: [{ id: 'kimi-k3', name: 'Kimi-K3', quota: { source: 'workbuddy', basis: 'single' } }] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const mounted = mountModelSync(scoped, {
      enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'], intervalMs: 0, bootMs: 0, staleMs: 300_000, retryMs: 30,
    });
    // A read is what a surface does: with nothing synced yet it starts a cycle in
    // the background — the exact path that used to leave a boot failure in place
    // for a whole interval.
    await (await registered.get(MODELS_PATH).resource(new Request('http://x/dsh-session-insight/models'))).json();
    await new Promise((resolve) => { setTimeout(resolve, 200); });
    assert.ok(listings >= 2, 'the retry looked again well before the ten-minute interval');
    const body = await (await registered.get(MODELS_PATH).resource(new Request('http://x/dsh-session-insight/models'))).json();
    assert.equal(body.last.ok, true, 'a later cycle is healthy');
    assert.ok(['written', 'unchanged'].includes(body.last.reason), `healthy reason, got ${body.last.reason}`);
    assert.deepEqual(body.quotaSources, { 'kimi-k3': 'workbuddy' }, 'the retry heals the map');
    mounted.stop();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a partial user override inherits endpoint and credential from the effective profile', async () => {
  // What a settings write leaves behind: the user layer records only the keys it
  // changed (`models`), while `baseURL`/`apiKeyEnv` stay in the effective profile.
  // Reading the override wholesale drops them, and the cycle can only answer
  // `fetch-failed http-401` — the failure this test pins down.
  const descriptor = {
    ns: 'llm-pi-ai',
    user: { providers: { 'ai-router': { models: [{ id: 'kimi-k3', name: 'Kimi-K3' }] } } },
    value: {
      providers: {
        'ai-router': {
          displayName: 'AI Router', api: 'anthropic-messages', baseURL: 'https://gw.example', apiKeyEnv: 'AI_ROUTER_API_KEY',
          models: [{ id: 'kimi-k3', name: 'Kimi-K3' }],
        },
      },
    },
  };
  const scoped = {
    get: (name) => ({
      settings: { describe: () => [descriptor], update: async () => {} },
      credentials: { resolve: async () => ({ value: 'sk-live' }) },
    })[name],
    effect: (cb) => { cb(); return () => {}; },
    logger: { info: () => {}, warn: () => {} },
  };
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers });
    return new Response(JSON.stringify({ data: [{ id: 'kimi-k3', name: 'Kimi-K3' }] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const mounted = mountModelSync(scoped, {
      enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'], intervalMs: 0, bootMs: 0, staleMs: 300_000,
    });
    const outcome = await mounted.sync.run();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://gw.example/v1/models?limit=1000', 'the endpoint comes from the effective profile');
    assert.equal(calls[0].headers['x-api-key'], 'sk-live', 'the credential reference comes from the effective profile');
    assert.ok(['written', 'unchanged'].includes(outcome.reason), `healthy reason, got ${outcome.reason}`);
    mounted.stop();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('an unresolved credential reference is reported by name, without a keyless read', async () => {
  const descriptor = {
    ns: 'llm-pi-ai',
    user: {},
    value: { providers: { 'ai-router': { api: 'anthropic-messages', baseURL: 'https://gw.example', apiKeyEnv: 'AI_ROUTER_API_KEY', models: [] } } },
  };
  const scoped = {
    get: (name) => ({
      settings: { describe: () => [descriptor], update: async () => {} },
      credentials: { resolve: async () => undefined },
    })[name],
    effect: (cb) => { cb(); return () => {}; },
    logger: { info: () => {}, warn: () => {} },
  };
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return new Response('unauthorized', { status: 401 }); };
  try {
    const mounted = mountModelSync(scoped, {
      enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'], intervalMs: 0, bootMs: 0, staleMs: 300_000,
    });
    const outcome = await mounted.sync.run();
    assert.equal(outcome.reason, 'no-credential', 'the reason names the fault, not the gateway');
    assert.equal(outcome.detail, 'AI_ROUTER_API_KEY', 'the reference to fix is named');
    assert.equal(calls, 0, 'no keyless read is attempted');
    mounted.stop();
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('the cadence is a setting: the running loop swaps its timer without a restart', async () => {
  // Regression: the interval used to be a startup flag (environment only), so
  // changing it meant editing the profile and restarting `dsh web`. It is now the
  // bundle's own volatile Config key, and DSH reports every live edit through
  // `loader/volatile-update` — so the loop has to re-arm itself, and a no-op
  // update of some *other* field (watchInterval, notes.repo …) must cost nothing.
  const timers = [];
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  globalThis.setInterval = (callback, ms) => {
    const timer = { callback, ms, cleared: false, unref() {} };
    timers.push(timer);
    return timer;
  };
  globalThis.clearInterval = (timer) => { if (timer !== undefined) timer.cleared = true; };
  const registered = new Map();
  const descriptor = {
    ns: 'llm-pi-ai',
    value: { providers: { 'ai-router': { baseURL: 'https://gw.example', models: [] } } },
  };
  const scoped = {
    get: (name) => ({
      settings: { describe: () => [descriptor], update: async () => {} },
      credentials: { resolve: async () => ({ value: 'k' }) },
      webServer: { register: (definition) => { registered.set(definition.path, definition); return () => {}; } },
    })[name],
    // DSH runs the callback at registration (that is how the route is claimed) and
    // returns its disposer; calling it is the difference between a mounted route
    // and a silently absent one.
    effect: (callback) => { callback(); return () => {}; },
    logger: { info: () => {}, warn: () => {} },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ id: 'kimi-k3', name: 'Kimi-K3' }] }), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
  try {
    const mounted = mountModelSync(scoped, {
      enabled: true, settingsNs: 'llm-pi-ai', routes: ['ai-router'],
      // The first cycle is deferred out of the way: this test is about the interval.
      intervalMs: 600_000, intervalSource: 'setting', bootMs: 1e9, staleMs: 300_000,
    });
    assert.equal(timers.length, 1, 'a positive interval arms one timer');
    assert.equal(timers[0].ms, 600_000);
    const first = timers[0];

    // A different value re-arms the timer, and the old one is released.
    assert.equal(mounted.applyInterval(30_000), true);
    assert.equal(first.cleared, true, 'the old cadence stops');
    assert.equal(timers.length, 2);
    assert.equal(timers[1].ms, 30_000);
    assert.equal(mounted.status().intervalMs, 30_000, 'the status reports the cadence in force');

    // The same value is a no-op, which is what makes it safe to call on every
    // volatile update of the whole bundle.
    assert.equal(mounted.applyInterval(30_000), false);
    assert.equal(timers.length, 2);

    // Environment-pinned deployments report who decided, so the page can say so.
    assert.equal(mounted.status().intervalSource, 'setting');

    // 0 turns background polling off: no timer, but the loop stays usable — a read
    // still revalidates on demand, which is exactly what the setting promises.
    assert.equal(mounted.applyInterval(0), true);
    assert.equal(timers[1].cleared, true);
    assert.equal(timers.length, 2, 'no new timer for a disabled cadence');
    const read = await (await registered.get(MODELS_PATH).resource(new Request('http://x' + MODELS_PATH + '?force=1'))).json();
    assert.equal(read.last.ok, true, 'an explicit check still works with polling off');
    assert.equal(read.intervalMs, 0);
    assert.equal(read.intervalSource, 'setting');

    // Turning it back on re-arms without needing a restart.
    assert.equal(mounted.applyInterval(90_000), true);
    assert.equal(timers.length, 3);
    assert.equal(timers[2].ms, 90_000);

    mounted.stop();
    assert.equal(timers[2].cleared, true, 'stop releases the timer');
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    globalThis.fetch = originalFetch;
  }
});

test('the interval reaches the loop through a volatile nested field, not a ref', async () => {
  // Regression: `.volatile()` is a FIELD-level marker, so the Host injects only
  // `models.syncIntervalSec` as a ref while `models` itself stays a plain object.
  // One level of unwrapping therefore yields a ref, not a number — and a naive
  // `Number(ref)` read is NaN, which falls back to the default and makes the
  // setting look like it never took effect.
  const { Config } = await import('../host/config.js');
  const { cfgSectionValue } = await import('../host/config.js');
  const [config] = [Config({})];
  const seconds = cfgSectionValue(config, 'models', 'syncIntervalSec');
  assert.equal(seconds, 600, 'the ref is unwrapped to the stored number');
  assert.equal(typeof seconds, 'number');
  assert.equal(resolveSyncOptions({}, seconds).intervalMs, 600_000);

  // A section that is absent (an older profile) is `undefined`, not a crash: the
  // resolver then applies its own default.
  assert.equal(cfgSectionValue(undefined, 'models', 'syncIntervalSec'), undefined);
  assert.equal(cfgSectionValue({}, 'models', 'syncIntervalSec'), undefined);
  assert.equal(resolveSyncOptions({}, cfgSectionValue({}, 'models', 'syncIntervalSec')).intervalMs, 600_000);
});

test('model sync test suite completed', () => {});
