/**
 * Independent test for the Host half of the subscription quota: payload
 * normalization for both sources, the per-source cached reader, and the route
 * contract.
 *
 * `host/quota.js` is plain ESM with no DSH imports, so it runs directly in Node
 * with an injected `fetch`. Run: node test/host-quota.test.js
 */
import assert from 'node:assert/strict';
import {
  BALANCE_ENDPOINT, CACHE_MS, QUOTA_PATH, QUOTA_SOURCES, TIMEOUT_MS, KEY_REFS,
  USAGE_ENDPOINT, USAGE_WINDOWS, DEFAULT_SOURCE, WORKBUDDY_QUOTA_ENDPOINT,
  MINIMAX_QUOTA_ENDPOINT, MINIMAX_PLAN_ENDPOINT, normalizeBalance, normalizeOpenCodeUsage,
  normalizeMinimaxQuota, normalizeMinimaxPlan, normalizeWorkbuddyQuota,
  createQuotaReader, mountQuotaRoute,
  GATEWAY_URL_ENV, GATEWAY_KEY_REF, GATEWAY_BACKENDS_ENV, GATEWAY_QUOTA_PATH,
  GATEWAY_BACKEND_OF_SOURCE, resolveGateway, gatewayQuotaUrl, normalizeGatewayQuota,
} from '../host/quota.js';

// ── constants ───────────────────────────────────────────────────────────────
assert.equal(BALANCE_ENDPOINT, 'https://api.deepseek.com/user/balance');
assert.equal(USAGE_ENDPOINT, 'https://opencode.ai/zen/go/v1/usage');
assert.equal(QUOTA_PATH, '/dsh-session-insight/quota');
assert.equal(KEY_REFS.deepseek, 'DEEPSEEK_API_KEY');
assert.equal(KEY_REFS['opencode-go'], 'OPENCODE_GO_API_KEY');
assert.equal(KEY_REFS.workbuddy, 'WORKBUDDY_SHIM_TOKEN');
assert.equal(KEY_REFS.minimax, 'MINIMAX_CN_API_KEY');
assert.equal(MINIMAX_QUOTA_ENDPOINT, 'https://api.minimaxi.com/v1/api/openplatform/coding_plan/remains');
assert.equal(MINIMAX_PLAN_ENDPOINT, 'https://api.minimaxi.com/v1/api/openplatform/charge/combo/cycle_audio_resource_package?biz_line=2&cycle_type=1&resource_package_type=7');
assert.equal(WORKBUDDY_QUOTA_ENDPOINT, 'http://127.0.0.1:8898/quota');
assert.equal(DEFAULT_SOURCE, 'deepseek');
assert.deepEqual([...USAGE_WINDOWS], ['rolling', 'weekly', 'monthly']);
assert.equal(CACHE_MS, 5 * 60 * 1000);
assert.equal(TIMEOUT_MS, 12_000);
assert.deepEqual(Object.keys(QUOTA_SOURCES).sort(), ['deepseek', 'minimax', 'opencode-go', 'workbuddy']);

// ── normalizeBalance (DeepSeek body) ────────────────────────────────────────
const official = {
  is_available: true,
  balance_infos: [{ currency: 'CNY', total_balance: '19.92', granted_balance: '0.00', topped_up_balance: '19.92' }],
};
assert.deepEqual(normalizeBalance(official), {
  kind: 'balance',
  available: true,
  wallets: [{ currency: 'CNY', total: '19.92', toppedUp: '19.92', granted: '0.00' }],
});
assert.deepEqual(normalizeBalance({ is_available: false, balance_infos: [] }), { kind: 'balance', available: false, wallets: [] },
  'an empty but valid body is a real zero, not a failure');
assert.deepEqual(
  normalizeBalance({ balance_infos: [{ currency: 'USD', total_balance: 3.5, topped_up_balance: 3.5 }] }),
  { kind: 'balance', available: false, wallets: [{ currency: 'USD', total: '3.50', toppedUp: '3.50', granted: '0.00' }] },
  'numeric amounts and a missing granted field degrade predictably',
);
assert.equal(normalizeBalance({ balance_infos: [{ currency: 'CNY', total_balance: 'oops' }] }).wallets.length, 0,
  'an unparseable amount is dropped, not zeroed');
assert.equal(normalizeBalance({ balance_infos: 'nope' }), null, 'a bad shape fails outright');
assert.equal(normalizeBalance(null), null);

// ── normalizeWorkbuddyQuota (shim body) ─────────────────────────────────────
const shimBody = {
  supported: true,
  kind: 'windows',
  windows: [
    { key: 'plan_base', label: '套餐积分', percent: 0, status: 'ok', resetsAt: '2026-12-22T17:46:03Z', total: 4000, remain: 4000, used: 0 },
    { key: 'benefit', label: '奖励积分', percent: 93.9, status: 'ok', resetsAt: '2026-12-15T20:38:18Z', total: 3700, remain: 226.16, used: 3473.84 },
  ],
  plan: { name: '高级版', code: 'TCACA_code_026', paid: true, expiresAt: '2026-12-22T17:46:03Z' },
  totals: { total: 12700, remain: 9226.16, used: 3473.84, unit: 'credits' },
};
const wb = normalizeWorkbuddyQuota(shimBody);
assert.equal(wb.kind, 'windows');
assert.equal(wb.windows.length, 2);
assert.equal(wb.windows[1].label, '奖励积分', 'the vendor bucket name survives');
assert.equal(wb.windows[1].percent, 93.9);
assert.equal(wb.windows[1].total, 3700);
assert.equal(wb.plan.name, '高级版', 'the plan is what the countdown comes from');
assert.equal(wb.plan.expiresAt, '2026-12-22T17:46:03Z');
assert.equal(wb.totals.remain, 9226.16);
assert.equal(normalizeWorkbuddyQuota({ supported: false, reason: 'no token' }), null,
  'a shim that reports no allowance is a null, never a zero balance');
assert.equal(normalizeWorkbuddyQuota({ supported: true, windows: [] }), null);
assert.equal(normalizeWorkbuddyQuota({ supported: true, windows: [{ key: 'x', percent: 'nope' }] }), null);
assert.equal(normalizeWorkbuddyQuota(null), null);
const labelledNone = normalizeWorkbuddyQuota({ supported: true, windows: [{ key: 'plan_base', percent: 10 }] });
assert.deepEqual(labelledNone.plan, null, 'a shim without a plan section renders no plan line');
assert.equal(labelledNone.windows[0].label, undefined, 'an unlabelled bucket keeps its key only');
const snapped = normalizeWorkbuddyQuota({
  supported: true,
  windows: [{ key: 'a', percent: 150, label: '' }],
  totals: { total: -1, remain: 'x' },
});
assert.equal(snapped.windows[0].percent, 100, 'percent clamps');
assert.equal(snapped.windows[0].label, undefined, 'an empty label is not a label');
assert.equal(snapped.totals, null, 'an unusable totals block is dropped');

// ── normalizeOpenCodeUsage (OpenCode Go body) ───────────────────────────────
const usageBody = {
  usage: {
    rolling: { status: 'ok', percent: 16, resetsAt: '2026-11-19T07:07:04.000Z' },
    weekly: { status: 'ok', percent: 24, resetsAt: '2026-11-23T00:00:00.000Z' },
    monthly: { status: 'ok', percent: 47, resetsAt: '2026-12-02T15:30:38.000Z' },
  },
};
assert.deepEqual(normalizeOpenCodeUsage(usageBody), {
  kind: 'windows',
  windows: [
    { key: 'rolling', percent: 16, status: 'ok', resetsAt: '2026-11-19T07:07:04.000Z' },
    { key: 'weekly', percent: 24, status: 'ok', resetsAt: '2026-11-23T00:00:00.000Z' },
    { key: 'monthly', percent: 47, status: 'ok', resetsAt: '2026-12-02T15:30:38.000Z' },
  ],
}, 'every window is kept in label order');
assert.deepEqual(
  normalizeOpenCodeUsage({ usage: { rolling: { percent: 130 }, weekly: { percent: -4 } } }).windows,
  [{ key: 'rolling', percent: 100, status: 'ok', resetsAt: null }, { key: 'weekly', percent: 0, status: 'ok', resetsAt: null }],
  'percentages clamp to 0–100 and missing fields degrade',
);
assert.equal(normalizeOpenCodeUsage({ usage: { rolling: { percent: 'nope' } } }), null,
  'no usable window is a failure, not zero consumption');
assert.equal(normalizeOpenCodeUsage({ usage: {} }), null);
assert.equal(normalizeOpenCodeUsage({ usage: [] }), null);
assert.equal(normalizeOpenCodeUsage({}), null);
assert.equal(normalizeOpenCodeUsage(null), null);

// OpenCode requests need a fresh session identity per call.
const headersA = QUOTA_SOURCES['opencode-go'].headers();
const headersB = QUOTA_SOURCES['opencode-go'].headers();
assert.equal(headersA['x-opencode-client'], 'cli');
assert.notEqual(headersA['x-opencode-session'], headersB['x-opencode-session'], 'a session id is minted per request');
assert.notEqual(headersA['x-opencode-request'], headersB['x-opencode-request']);
assert.deepEqual(QUOTA_SOURCES.deepseek.headers(), {});

// ── normalizeMinimaxQuota (MiniMax Coding Plan body) ────────────────────────
// Captured from the live endpoint: the percents are remaining, not used.
const minimaxBody = {
  model_remains: [{
    start_time: 1797436608702,
    end_time: 1797454608702,
    remains_time: 17999995,
    current_interval_total_count: 0,
    current_interval_usage_count: 0,
    model_name: 'general',
    current_weekly_total_count: 0,
    current_weekly_usage_count: 0,
    weekly_start_time: 1797436608702,
    weekly_end_time: 1798041408702,
    weekly_remains_time: 604799995,
    current_interval_status: 1,
    current_interval_remaining_percent: 75,
    current_weekly_status: 1,
    current_weekly_remaining_percent: 40,
  }],
  base_resp: { status_code: 0, status_msg: 'success' },
};
assert.deepEqual(normalizeMinimaxQuota(minimaxBody), {
  kind: 'windows',
  windows: [
    { key: 'rolling', percent: 25, status: '1', resetsAt: new Date(1797454608702).toISOString() },
    { key: 'weekly', percent: 60, status: '1', resetsAt: new Date(1798041408702).toISOString() },
  ],
}, 'remaining percent is converted to used percent; epoch ms becomes ISO');

assert.deepEqual(
  normalizeMinimaxQuota({ model_remains: [{ model_name: 'general', current_interval_remaining_percent: 100 }] }).windows,
  [{ key: 'rolling', percent: 0, status: 'ok', resetsAt: null }],
  'count fields ignored; a missing weekly percent just drops that window',
);
assert.equal(normalizeMinimaxQuota({ base_resp: { status_code: 2057, status_msg: 'not token plan token' } }), null,
  'a non-zero base_resp is a failure, never a zero balance');
assert.equal(normalizeMinimaxQuota({ model_remains: 'nope' }), null);
assert.equal(normalizeMinimaxQuota({ model_remains: [{ model_name: 'general' }] }), null,
  'no usable percent is a failure');
assert.equal(normalizeMinimaxQuota(null), null);
assert.deepEqual(
  normalizeMinimaxQuota({ model_remains: [
    { model_name: 'MiniMax-M4', current_interval_remaining_percent: 90 },
    { model_name: 'general', current_interval_remaining_percent: 10, current_weekly_remaining_percent: 50 },
  ] }).windows.map((window) => window.percent),
  [90, 50],
  'the general row is the plan-wide bucket and wins over per-model rows',
);
assert.equal(
  normalizeMinimaxQuota({ model_remains: [
    { model_name: 'a', current_interval_remaining_percent: 80 },
    { model_name: 'b', current_weekly_remaining_percent: 10 },
  ] }).windows.find((window) => window.key === 'weekly').percent,
  90,
  'without a general row the tightest bucket is shown',
);

// The console purchase-page payload behind「下次续费日」.
const minimaxPlanBody = {
  current_subscribe: {
    current_subscribe_title: 'M Plan Explore - 月度会员',
    current_subscribe_combo_type: 106002,
    curr_subscribe_combo_id: '320002',
    nxt_subscribe_combo_id: '320002',
    current_subscribe_end_time_ts: 1799942400000,
    renewal_trigger_time_ts: 1799856000000,
    current_subscribe_purchase_id: '2133048996866827156',
    renewal_state: 0,
  },
  base_resp: { status_code: 0, status_msg: 'success' },
};
assert.deepEqual(normalizeMinimaxPlan(minimaxPlanBody), {
  name: 'M Plan Explore - 月度会员', code: '', paid: true,
  expiresAt: new Date(1799856000000).toISOString(),
}, 'auto-renew shows the console「下次续费日」renewal_trigger_time_ts');
assert.equal(
  normalizeMinimaxPlan({ current_subscribe: { ...minimaxPlanBody.current_subscribe, nxt_subscribe_combo_id: '' } }).expiresAt,
  new Date(1799942400000).toISOString(),
  'auto-renew off falls back to current_subscribe_end_time_ts',
);
assert.equal(
  normalizeMinimaxPlan({ current_subscribe: { ...minimaxPlanBody.current_subscribe, current_subscribe_combo_type: 28 } }).expiresAt,
  new Date(1799942400000).toISOString(),
  'a trial uses its end time, not a renewal trigger',
);
assert.equal(normalizeMinimaxPlan({ current_subscribe: { curr_subscribe_combo_id: '' } }), null,
  'no active subscription has no plan');
assert.equal(normalizeMinimaxPlan({ base_resp: { status_code: 1004 } }), null);
assert.equal(normalizeMinimaxPlan(null), null);

// Reading the minimax source fetches both its usage endpoint and the plan endpoint.
const minimaxCalls = [];
const minimaxReader = createQuotaReader({
  fetch: async (url, init) => {
    minimaxCalls.push({ url, auth: init.headers.authorization });
    const body = url === MINIMAX_PLAN_ENDPOINT ? minimaxPlanBody : minimaxBody;
    return { ok: true, status: 200, json: async () => body };
  },
  now: () => 1_000,
});
const minimaxKey = async (ref) => 'sk-' + ref;
const minimaxRead = await minimaxReader.read('minimax', minimaxKey, false);
assert.equal(minimaxRead.status, 'ready');
assert.equal(minimaxRead.source, 'minimax');
assert.equal(minimaxCalls.length, 2);
assert.equal(minimaxCalls[0].url, MINIMAX_QUOTA_ENDPOINT);
assert.equal(minimaxCalls[1].url, MINIMAX_PLAN_ENDPOINT);
assert.equal(minimaxCalls[0].auth, 'Bearer sk-MINIMAX_CN_API_KEY');
assert.deepEqual(minimaxRead.plan, {
  name: 'M Plan Explore - 月度会员', code: '', paid: true,
  expiresAt: new Date(1799856000000).toISOString(),
}, 'the subscription date reaches the client envelope');
assert.equal((await minimaxReader.read('minimax', minimaxKey, false)).cached, true);

// A plan-endpoint failure must not blank the usage windows.
const planBrokenReader = createQuotaReader({
  fetch: async (url) => {
    if (url === MINIMAX_PLAN_ENDPOINT) return { ok: false, status: 500, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => minimaxBody };
  },
  now: () => 1_000,
});
const planBroken = await planBrokenReader.read('minimax', minimaxKey, false);
assert.equal(planBroken.status, 'ready');
assert.equal(planBroken.windows.length, 2);
assert.equal(planBroken.plan, undefined, 'no expiry rather than a failed read');

// ── createQuotaReader ───────────────────────────────────────────────────────
let clock = 1_000;
const now = () => clock;
const calls = [];
const reader = createQuotaReader({
  fetch: async (url, init) => {
    calls.push({ url, ref: init.headers.authorization, session: init.headers['x-opencode-session'] });
    if (url === USAGE_ENDPOINT) return { ok: true, status: 200, json: async () => usageBody };
    return { ok: true, status: 200, json: async () => official };
  },
  now,
});
const readKey = async (ref) => 'sk-' + ref;
const seenRefs = [];
const trackingKey = async (ref) => { seenRefs.push(ref); return 'sk-' + ref; };

const deepseek = await reader.read('deepseek', trackingKey, false);
assert.equal(deepseek.status, 'ready');
assert.equal(deepseek.source, 'deepseek');
assert.equal(deepseek.kind, 'balance');
assert.equal(deepseek.wallets[0].total, '19.92');
assert.deepEqual(seenRefs, ['DEEPSEEK_API_KEY'], 'the source owns its credential reference');
assert.equal(calls[0].url, BALANCE_ENDPOINT);
assert.equal(calls[0].ref, 'Bearer sk-DEEPSEEK_API_KEY');

const opencode = await reader.read('opencode-go', trackingKey, false);
assert.equal(opencode.status, 'ready');
assert.equal(opencode.source, 'opencode-go');
assert.equal(opencode.kind, 'windows');
assert.equal(opencode.windows.length, 3);
assert.equal(seenRefs[1], 'OPENCODE_GO_API_KEY');
assert.equal(calls[1].url, USAGE_ENDPOINT);
assert.ok(calls[1].session.startsWith('session_'), 'OpenCode requests carry a session id');

// Cache is per source: reading one source never answers for the other.
assert.equal(calls.length, 2);
assert.equal((await reader.read('deepseek', readKey, false)).cached, true);
assert.equal((await reader.read('opencode-go', readKey, false)).cached, true);
assert.equal(calls.length, 2, 'both sources answer from their own cache entry');

clock += CACHE_MS + 1;
assert.equal((await reader.read('deepseek', readKey, false)).cached, undefined, 'the window expires');
assert.equal(calls.length, 3);
await reader.read('opencode-go', readKey, true);
assert.equal(calls.length, 4, 'force bypasses the cache');
reader.clear();
await reader.read('deepseek', readKey, false);
assert.equal(calls.length, 5, 'clear drops every cache entry');

// Unknown sources never reach the network.
const quiet = createQuotaReader({ fetch: async () => { throw new Error('should not be called'); } });
const unknown = await quiet.read('nope', readKey, false);
assert.equal(unknown.status, 'failed');
assert.equal(unknown.reason, 'unknown-source');

// Missing or empty keys are unconfigured, and never hit the network.
const noKey = createQuotaReader({ fetch: async () => { throw new Error('should not be called'); } });
assert.equal((await noKey.read('opencode-go', async () => undefined, false)).status, 'unconfigured');
assert.equal((await noKey.read('opencode-go', async () => '', false)).status, 'unconfigured');
assert.equal((await noKey.read('opencode-go', async () => { throw new Error('boom'); }, false)).status, 'unconfigured',
  'a throwing key reader is unconfigured, not a crash');

// HTTP failure and bad shapes fail without poisoning the cache.
const failing = createQuotaReader({ fetch: async () => ({ ok: false, status: 403, json: async () => ({}) }) });
const failed = await failing.read('opencode-go', readKey, false);
assert.equal(failed.status, 'failed');
assert.equal(failed.reason, 'http-403');
const brokenShape = createQuotaReader({ fetch: async () => ({ ok: true, status: 200, json: async () => ({ usage: {} }) }) });
assert.equal((await brokenShape.read('opencode-go', readKey, false)).reason, 'shape');
const throwing = createQuotaReader({ fetch: async () => { throw new Error('offline'); } });
assert.equal((await throwing.read('deepseek', readKey, false)).reason, 'network');

// A failing read after a success keeps serving the cached success.
let mode = 'ok';
const flaky = createQuotaReader({
  fetch: async () => (mode === 'ok'
    ? { ok: true, status: 200, json: async () => usageBody }
    : { ok: false, status: 500, json: async () => ({}) }),
  now: () => 5_000,
});
await flaky.read('opencode-go', readKey, false);
mode = 'fail';
assert.equal((await flaky.read('opencode-go', readKey, true)).status, 'failed', 'a forced read reports the failure');
assert.equal((await flaky.read('opencode-go', readKey, false)).status, 'ready', 'the last good body still answers');

// A vendor hang is reported as a timeout.
const hanging = createQuotaReader({
  timeoutMs: 10,
  fetch: (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  }),
});
assert.equal((await hanging.read('opencode-go', readKey, false)).reason, 'timeout');

// ── mountQuotaRoute ─────────────────────────────────────────────────────────
const registered = [];
const routeCtx = {
  webServer: {
    register(route) {
      registered.push(route);
      return () => { registered.splice(registered.indexOf(route), 1); };
    },
  },
};
const routeReader = {
  read: async (sourceId, readKeyFn, force) => ({ status: 'ready', source: sourceId, forced: force === true, key: await readKeyFn(sourceId) }),
};
const dispose = mountQuotaRoute(routeCtx, routeReader, async (ref) => 'key-for-' + ref);
assert.equal(registered.length, 1);
const route = registered[0];
assert.equal(route.kind, 'exact');
assert.equal(route.path, QUOTA_PATH);

const readRoute = (method, url) => route.resource(new Request(url, { method }));
const defaultBody = await (await readRoute('GET', 'http://127.0.0.1:3080' + QUOTA_PATH)).json();
assert.deepEqual(defaultBody, { status: 'ready', source: 'deepseek', forced: false, key: 'key-for-deepseek' },
  'the route defaults to the wallet source');
const opencodeBody = await (await readRoute('GET', 'http://127.0.0.1:3080' + QUOTA_PATH + '?source=opencode-go&force=1')).json();
assert.deepEqual(opencodeBody, { status: 'ready', source: 'opencode-go', forced: true, key: 'key-for-opencode-go' });
const unknownSource = await readRoute('GET', 'http://127.0.0.1:3080' + QUOTA_PATH + '?source=nope');
assert.equal(unknownSource.status, 400, 'an unknown source is refused, not silently defaulted');
assert.equal((await unknownSource.json()).reason, 'unknown-source');
const headResponse = await readRoute('HEAD', 'http://127.0.0.1:3080' + QUOTA_PATH);
assert.equal(headResponse.status, 200);
const postResponse = await readRoute('POST', 'http://127.0.0.1:3080' + QUOTA_PATH);
assert.equal(postResponse.status, 405);
assert.equal(postResponse.headers.get('allow'), 'GET, HEAD');
const okResponse = await readRoute('GET', 'http://127.0.0.1:3080' + QUOTA_PATH);
assert.equal(okResponse.headers.get('content-type'), 'application/json; charset=utf-8');
assert.equal(okResponse.headers.get('cache-control'), 'no-store', 'the page must never cache a quota read');

dispose();
assert.equal(registered.length, 0, 'the disposer unregisters the route');

// ── gateway (ai-shim): one origin answers, the vendor path stays as fallback ─
// The self-hosted gateway owns both halves of the question — which backend a
// route bills and what is left on it — so when it is configured it answers
// first. Every failure must fall through to the direct vendor read: a gateway
// outage may not be able to blank a figure a vendor read can still produce.
assert.equal(GATEWAY_URL_ENV, 'DSH_SESSION_INSIGHT_GATEWAY_URL');
assert.equal(GATEWAY_KEY_REF, 'AI_ROUTER_API_KEY');
assert.equal(GATEWAY_BACKENDS_ENV, 'DSH_SESSION_INSIGHT_GATEWAY_BACKENDS');
assert.equal(GATEWAY_QUOTA_PATH, '/v1/quota');
assert.deepEqual({ ...GATEWAY_BACKEND_OF_SOURCE },
  { workbuddy: 'workbuddy', 'opencode-go': 'oc-go', deepseek: 'deepseek-official' });
assert.equal(resolveGateway({}), null, 'no URL means no gateway read at all');
assert.equal(resolveGateway({ DSH_SESSION_INSIGHT_GATEWAY_URL: '   ' }), null, 'a blank URL is unset');

const gatewayEnv = {
  DSH_SESSION_INSIGHT_GATEWAY_URL: 'https://gw.example/',
  DSH_SESSION_INSIGHT_GATEWAY_BACKENDS: 'opencode-go=ocg,deepseek',
};
const gateway = resolveGateway(gatewayEnv);
assert.equal(gateway.baseURL, 'https://gw.example', 'the trailing slash is dropped once, here');
assert.equal(gateway.keyRef, GATEWAY_KEY_REF);
assert.equal(gateway.backends['opencode-go'], 'ocg', 'a pair renames that backend');
assert.equal(gateway.backends.deepseek, undefined, 'an empty right-hand side disables that source');
assert.equal(gateway.backends.workbuddy, 'workbuddy', 'unmentioned sources keep the default');
assert.equal(gatewayQuotaUrl(gateway, 'workbuddy', false), 'https://gw.example/v1/quota?backend=workbuddy');
assert.equal(gatewayQuotaUrl(gateway, 'workbuddy', true), 'https://gw.example/v1/quota?backend=workbuddy&refresh=1');
assert.equal(gatewayQuotaUrl(gateway, 'deepseek', false), null, 'a disabled source has no gateway URL');

const gatewayBody = {
  object: 'list',
  data: {
    backends: [{
      backend: 'workbuddy', supported: true, kind: 'windows', adapter: 'shim',
      windows: [
        { name: 'plan_base', label: '套餐积分', percent: 17.4, status: 'ok',
          resets_at: '2026-12-23T01:46:03Z', total: 4000, remain: 3303.2 },
        { name: 'benefit', label: '奖励积分', percent: 97.3, status: 'ok',
          resets_at: '2026-12-23T01:46:03Z', total: 3700, remain: 100 },
      ],
      plan: { name: '高级版', paid: true, expires_at: '2026-12-23T01:46:03Z' },
      totals: { total: 12700, remain: 8403.2, used: 4296.8, unit: 'credits' },
    }],
  },
};
assert.deepEqual(normalizeGatewayQuota('workbuddy', gatewayBody), {
  kind: 'windows',
  windows: [
    { key: 'plan_base', label: '套餐积分', percent: 17.4, status: 'ok', resetsAt: '2026-12-23T01:46:03Z', total: 4000, remain: 3303.2 },
    { key: 'benefit', label: '奖励积分', percent: 97.3, status: 'ok', resetsAt: '2026-12-23T01:46:03Z', total: 3700, remain: 100 },
  ],
  plan: { name: '高级版', code: '', paid: true, expiresAt: '2026-12-23T01:46:03Z' },
  totals: { total: 12700, remain: 8403.2, used: 4296.8, unit: 'credits' },
});
// Anything the gateway cannot answer for is a fallback signal, not a verdict.
assert.equal(normalizeGatewayQuota('workbuddy', { data: { backends: [
  { backend: 'workbuddy', supported: false, reason: '没有订阅额度接口' }] } }), null,
  'an unsupported backend means the vendor read still gets its turn');
assert.equal(normalizeGatewayQuota('workbuddy', { data: { backends: [
  { backend: 'workbuddy', supported: true, kind: 'models', models: {} }] } }), null,
  'per-model free buckets are not the subscription answer');
assert.equal(normalizeGatewayQuota('oc-go', gatewayBody), null, 'a source the gateway does not route cannot answer');
assert.equal(normalizeGatewayQuota('workbuddy', { status: 'failed' }), null, 'a malformed body is a fallback');

/** A reader whose gateway answers, plus a vendor endpoint that must not be touched. */
const gatewaySeen = [];
const vendorSeen = [];
const viaGateway = createQuotaReader({
  gateway: resolveGateway({ DSH_SESSION_INSIGHT_GATEWAY_URL: 'https://gw.example' }),
  fetch: async (url, init) => {
    if (String(url).startsWith('https://gw.example')) {
      gatewaySeen.push({ url: String(url), auth: init.headers.authorization });
      return { ok: true, status: 200, json: async () => gatewayBody };
    }
    vendorSeen.push(String(url));
    return { ok: true, status: 200, json: async () => ({ usage: {} }) };
  },
  now: () => 1_000,
});
const gatewayRead = await viaGateway.read('workbuddy', async (ref) => (ref === GATEWAY_KEY_REF ? 'gw-key' : 'vendor-key'), false);
assert.equal(gatewayRead.status, 'ready');
assert.equal(gatewayRead.via, 'gateway', 'the body says where the number came from');
assert.equal(gatewaySeen[0].url, 'https://gw.example/v1/quota?backend=workbuddy');
assert.equal(gatewaySeen[0].auth, 'Bearer gw-key', 'the gateway bearer is the provider key, not a vendor key');
assert.equal(vendorSeen.length, 0, 'a gateway answer costs no vendor call');
assert.equal((await viaGateway.read('workbuddy', async () => 'gw-key', false)).cached, true,
  'the gateway answer is cached per source like any other read');

/** Same reader, gateway now broken: the vendor read must still answer. */
const fallingBack = createQuotaReader({
  gateway: resolveGateway({ DSH_SESSION_INSIGHT_GATEWAY_URL: 'https://gw.example' }),
  fetch: async (url) => {
    if (String(url).startsWith('https://gw.example')) return { ok: false, status: 502, json: async () => ({}) };
    return {
      ok: true, status: 200,
      json: async () => ({ usage: { rolling: { percent: 4 }, weekly: { percent: 12 }, monthly: { percent: 30 } } }),
    };
  },
  now: () => 2_000,
});
const fallbackRead = await fallingBack.read('opencode-go', async (ref) => (ref === GATEWAY_KEY_REF ? 'gw-key' : 'vendor-key'), false);
assert.equal(fallbackRead.status, 'ready');
assert.equal(fallbackRead.via, undefined, 'the vendor body is unchanged — no gateway marker');
assert.equal(fallbackRead.windows.length, 3);

/** A gateway that is not configured at all: behaviour is exactly the vendor path. */
const noGateway = createQuotaReader({
  gateway: null,
  fetch: async () => ({ ok: true, status: 200, json: async () => ({ usage: { rolling: { percent: 1 } } }) }),
  now: () => 3_000,
});
const plain = await noGateway.read('opencode-go', async () => 'vendor-key', false);
assert.equal(plain.status, 'ready');
assert.equal(plain.via, undefined);

console.log('host-quota.test.js: all assertions passed');
