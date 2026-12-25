/**
 * Wire model sync into a DSH Host: settings, credential, schedule and route.
 *
 * Responsibility: adapt the framework to {@link createModelSync} — read the route
 * out of the `llm-pi-ai` settings document, resolve its key through the credential
 * store, run the cycle on a boot delay plus an interval, and expose the outcome on
 * one same-origin route. Not responsible: HTTP, field semantics, naming, diffing.
 *
 * Why this is a plugin and not a profile script: a route the installed pi-ai
 * catalog does not describe has no runtime model directory — the stored `models`
 * list *is* the catalog. Keeping it equal to the gateway is therefore a
 * configuration write, and DSH's own settings service is the only writer that
 * validates the result, persists it to the profile patch and rebuilds the provider
 * in one transaction. The plugin owns the loop; nothing in DSH is patched.
 *
 * Zero configuration by default (`ai-router` every ten minutes). The interval is
 * a user preference, so it lives in the bundle's own Config (`models.syncIntervalSec`,
 * volatile → editable in Settings without a restart) and {@link applyInterval}
 * swaps the running timer when the setting changes. Environment overrides remain
 * for the odd deployment, and an explicit `..._MODEL_SYNC_MS` **wins over** the
 * setting — an operator's hard instruction is not something a settings page
 * should silently rewrite:
 *   `DSH_SESSION_INSIGHT_MODEL_SYNC=0`     — disable the loop entirely
 *   `DSH_SESSION_INSIGHT_MODEL_ROUTES`     — comma-separated provider routes
 *   `DSH_SESSION_INSIGHT_MODEL_SYNC_MS`    — interval (default 600000; overrides the setting)
 *   `DSH_SESSION_INSIGHT_MODEL_BOOT_MS`    — first-run delay (default 20000)
 *   `DSH_SESSION_INSIGHT_MODEL_STALE_MS`   — how old a read may be before a read revalidates (default 300000)
 *   `DSH_SESSION_INSIGHT_SETTINGS_NS`      — settings entry id (default `llm-pi-ai`)
 */

import { AsyncResource } from 'node:async_hooks';

import { createModelSync } from './sync.js';

/** Same-origin route the Client (or curl) reads for sync status. */
export const MODELS_PATH = '/dsh-session-insight/models';
/** Settings entry that owns pi-ai provider profiles. */
export const DEFAULT_SETTINGS_NS = 'llm-pi-ai';
/** Delay before one retry after an unhealthy cycle (boot races heal in seconds). */
export const DEFAULT_RETRY_MS = 60_000;
/** Ceiling for the retry backoff, so a down gateway is not hammered. */
export const DEFAULT_RETRY_MAX_MS = 5 * 60_000;

/** Provider route synced when nothing else is configured. */
export const DEFAULT_ROUTES = Object.freeze(['ai-router']);
/** Default interval between cycles, in **seconds** (the unit the Config key uses). */
export const DEFAULT_INTERVAL_SEC = 600;
/**
 * Bounds for the interval setting, in seconds.
 *
 * The floor is not decoration: every cycle is one authenticated `GET /v1/models`
 * against the gateway, so a 1-second interval is a self-inflicted flood. The
 * ceiling keeps the arithmetic far from the `setInterval` overflow (2³¹−1 ms ≈
 * 24.8 days) — an interval past it would fire immediately and then spin.
 */
export const INTERVAL_SEC_LIMITS = Object.freeze({ min: 30, max: 86_400 });

/** Default interval in milliseconds (kept for the legacy env-only call sites). */
export const DEFAULT_INTERVAL_MS = DEFAULT_INTERVAL_SEC * 1000;
/** Default delay before the first cycle, so startup I/O is not competed with. */
export const DEFAULT_BOOT_MS = 20_000;
/**
 * Default age at which a cached catalog is stale.
 *
 * A read never waits for the gateway: it answers from the stored catalog and, when
 * the last successful cycle is older than this, revalidates in the background.
 * The window is sized so that opening settings repeatedly costs one gateway read,
 * not one per click, while a model added upstream still shows up on the next look.
 */
export const DEFAULT_STALE_MS = 5 * 60 * 1000;

/**
 * 键名：干净上下文锚点挂在 `globalThis` 上，因为它必须**跨 HMR 换模块**存活。
 *
 * 为什么需要：`settings.update()` 内部是 `dsh-hmr` 的 `runExclusive()`，而那个事务
 * 用一个 `AsyncLocalStorage` 标记「正在执行」。**ALS 会顺着异步资源传染给事务内部创建的
 * 一切**——定时器、`fs` 回调、`Promise.then` 全带着 `store = true`。本插件的轮询定时器
 * 若在那种上下文里创建（宿主写设置 → reconcile → 在事务内把插件重新挂起来，这是 HMR 的
 * 常规路径），此后每一轮 `settings.update()` 都会撞
 * `HMR transactions cannot be nested`，清单再也写不回去：`syncedAt` 冻结、`stale` 永久为真，
 * profile 里的模型清单从此不再跟随网关。实测（最小复现）冷启动正常、事务内 remount 后
 * 连续失败，且 `AsyncResource` 在脏处创建同样带脏 store，所以锚点只能在**干净的冷启动期**
 * 建一次并挂到 `globalThis`，热重载复用同一个实例。
 */
const CLEAN_SCOPE_KEY = Symbol.for('dsh-session-insight.model-sync.clean-scope');

/**
 * 返回「不在任何 HMR 事务内」的异步作用域。
 *
 * 锚点在**首次调用时**创建，此后一直复用（含热重载后的新模块实例，靠 `globalThis` 存活）。
 * 首次调用的上下文决定了它干不干净：`AsyncResource` 在脏处创建同样带脏 store，
 * 所以这里没有「事后洗白」的手段。正常情况下这条依赖成立 —— DSH 冷启动时 Loader 在
 * 干净上下文里加载插件，锚点就在那时建好，之后的 HMR reconcile 都复用它。
 *
 * 唯一的边界情况：插件**第一次**被挂载就发生在事务内（例如进程起来时跑的还是没有锚点的
 * 旧代码，随后 HMR 换了模块，新模块的首次 `mount` 落在事务里）。那时建的锚点会永久带脏
 * store。兜底见 {@link dropCleanScope}：写回撞到 `cannot be nested` 就把缓存丢掉，
 * 下一次从干净上下文（HTTP 读请求的 handler）进来时重建。
 *
 * @returns `AsyncResource`，调用方用 `runInAsyncScope()` 包裹会写配置的回调。
 */
function cleanScope() {
  const cached = globalThis[CLEAN_SCOPE_KEY];
  if (cached !== undefined) return cached;
  const scope = new AsyncResource('dsh-session-insight.model-sync');
  globalThis[CLEAN_SCOPE_KEY] = scope;
  return scope;
}

/**
 * 丢弃缓存的锚点，让下一次调用重建（仅在确认它被事务上下文毒化后调用）。
 *
 * 不能就地「洗白」一个 `AsyncResource`：它的上下文在构造那一刻就定了。所以只能换一个新的，
 * 而新的是否干净取决于下一次调用来自哪里 —— 因此这里只负责丢，不负责立刻重建。
 */
function dropCleanScope() {
  delete globalThis[CLEAN_SCOPE_KEY];
}

/** Parse a positive integer from an environment value, or fall back. */
function positiveFromEnv(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

/**
 * Clamp one interval setting to what the loop can actually honor.
 *
 * `0` is a legitimate value here (it means "no background polling at all"), so it
 * is passed through rather than raised to the floor; every other value is held
 * inside {@link INTERVAL_SEC_LIMITS}. Non-numbers fall back to the default.
 * @param value - seconds, or a string from a form/ref.
 * @returns seconds; `0` = polling disabled.
 */
export function normalizeIntervalSec(value) {
  const number = typeof value === 'object' && value !== null && typeof value.get === 'function'
    ? Number(value.get()) : Number(value);
  if (!Number.isFinite(number)) return DEFAULT_INTERVAL_SEC;
  if (number <= 0) return 0;
  return Math.min(INTERVAL_SEC_LIMITS.max, Math.max(INTERVAL_SEC_LIMITS.min, Math.round(number)));
}

/**
 * Resolve the loop's settings from the environment.
 *
 * `intervalSource` records **who** decided the interval:
 *   - `'env'`      — `DSH_SESSION_INSIGHT_MODEL_SYNC_MS` was set; the setting is
 *                    ignored, so a settings page can never quietly undo it;
 *   - `'setting'`  — nothing in the environment; the Config value is in charge and
 *                    {@link applyInterval} keeps the running timer in step with it.
 * @param env - process environment (test seam).
 * @param configuredSec - the Config's interval in seconds (may be a volatile ref).
 * @returns `{enabled, settingsNs, routes, intervalMs, intervalSource, bootMs, staleMs}`.
 */
export function resolveSyncOptions(env = {}, configuredSec = undefined) {
  const disabled = String(env.DSH_SESSION_INSIGHT_MODEL_SYNC ?? '').trim().toLowerCase();
  const routes = String(env.DSH_SESSION_INSIGHT_MODEL_ROUTES ?? '')
    .split(',')
    .map((route) => route.trim())
    .filter((route) => route !== '');
  const fromEnv = String(env.DSH_SESSION_INSIGHT_MODEL_SYNC_MS ?? '').trim();
  // 只有**真的写了**这个变量才算运维决定。别用 `Number('')` 判存在性：`Number('') === 0`，
  // 未设置会被读成「间隔 0 = 关闭轮询」，默认的十分钟就静默消失了。
  const envInterval = fromEnv === '' ? undefined : positiveFromEnv(fromEnv, undefined);
  const intervalSource = envInterval === undefined ? 'setting' : 'env';
  const intervalMs = intervalSource === 'env'
    ? envInterval
    : normalizeIntervalSec(configuredSec ?? DEFAULT_INTERVAL_SEC) * 1000;
  return {
    enabled: !(disabled === '0' || disabled === 'off' || disabled === 'false'),
    settingsNs: String(env.DSH_SESSION_INSIGHT_SETTINGS_NS ?? '').trim() || DEFAULT_SETTINGS_NS,
    routes: routes.length > 0 ? routes : [...DEFAULT_ROUTES],
    intervalMs,
    intervalSource,
    bootMs: positiveFromEnv(env.DSH_SESSION_INSIGHT_MODEL_BOOT_MS, DEFAULT_BOOT_MS),
    staleMs: positiveFromEnv(env.DSH_SESSION_INSIGHT_MODEL_STALE_MS, DEFAULT_STALE_MS),
  };
}

/** Find the settings entry that carries `providers`, preferring the named one. */
function settingsEntry(descriptors, settingsNs) {
  const named = descriptors.find((row) => row.ns === settingsNs);
  if (named !== undefined) return named;
  return descriptors.find((row) => row.user?.providers !== undefined || row.value?.providers !== undefined);
}

/**
 * One route's profile: the stored user override laid over the effective profile,
 * field by field.
 *
 * The two layers are merged, not chosen between: a settings write records only
 * the keys it changed (`models`, typically), so taking the override wholesale
 * would drop `baseURL`/`apiKeyEnv` that live in the effective profile — the
 * cycle then reads a route with no endpoint or no credential reference and
 * answers `fetch-failed http-401` forever.
 */
function routeProfile(descriptor, route) {
  const pick = (value) => (value !== undefined && typeof value === 'object' ? value : undefined);
  const override = pick(descriptor?.user?.providers?.[route]);
  const effective = pick(descriptor?.value?.providers?.[route]);
  if (override !== undefined && effective !== undefined) return { ...effective, ...override };
  return override ?? effective;
}

/**
 * Read the route's models from the profile override; falls back to the effective
 * profile so a catalog route's inherited list is not duplicated into the override
 * by the first write.
 */
function storedModels(descriptor, route) {
  const override = descriptor?.user?.providers?.[route]?.models;
  if (Array.isArray(override)) return override;
  const effective = descriptor?.value?.providers?.[route]?.models;
  return Array.isArray(effective) ? effective : [];
}

/**
 * 跨 HMR 换模块存活的唯一路由登记。
 *
 * `webServer.register` 对同一个 (kind, path) **第二次登记直接抛**
 * （`duplicate exact route`）。插件改一行代码就换一次模块实例，宿主要在旧实例
 * dispose 之前把新实例挂起来，于是第二次 `createModelsSurface` 撞重复：
 * 新实例 catch 住警告后直接 return（循环根本没起来），而旧实例的 `stop()` 已经
 * 把定时器清了 —— 路由还在、`syncedAt` 却永久冻结，界面上的模型清单从此不再
 * 跟随网关（实测症状：`/models` 一直 200 且 `stale:true`，`last.at` 停在几小时前）。
 *
 * 所以登记权挂在 `globalThis` 上：路径只登记一次，之后的每次挂载只是把新的
 * handle / 轮询间隔**换进**同一条路由，并在最外层用 `scoped.effect` 兜底释放。
 */
const SURFACE_KEY = Symbol.for('dsh-session-insight.model-sync.surface');

/**
 * 服务身份：Cordis 4 的 `ctx.get(name)` 每次返回一个新的 traceable Proxy，
 * 代理之间永远 `!==`。跨 HMR 复用登记时必须比较底层原始服务对象，否则每次
 * 重挂载都以为 webServer 换了新实例，二次 `register` 撞
 * `duplicate exact route`，新循环挂不上、旧实例清理又把 handle 清空，
 * `/models` 从此固定回答 `settings-unavailable`。
 */
const RAW_SERVICE = Symbol.for('cordis.original');
function serviceIdentity(service) {
  if (service === null || (typeof service !== 'object' && typeof service !== 'function')) return service;
  return service[RAW_SERVICE] ?? service;
}

/** 取出（或建出）这条路径在进程内唯一的登记。 */
function surfaceRegistry(webServer) {
  const identity = serviceIdentity(webServer);
  const existing = globalThis[SURFACE_KEY];
  if (existing !== undefined && existing !== null && existing.webServer === identity) return existing;
  // The web server itself was replaced: release the old route registration if it
  // is still reachable, then claim the path on the new instance.
  if (existing !== undefined && existing !== null) {
    try { existing.dispose?.(); } catch { /* old server already gone */ }
  }
  const state = { webServer: identity, handle: null, options: null, token: undefined, dispose: () => {} };
  const handler = async (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    const options = state.options;
    if (state.handle === null) {
      const body = {
        enabled: options?.enabled ?? true, route: null, routes: options === null ? [] : [...options.routes],
        settingsNs: options?.settingsNs ?? DEFAULT_SETTINGS_NS,
        baseURL: null, models: [], count: 0, syncedAt: null, quotaSources: null, quotaSourcesAt: null,
        stale: false, refreshing: false, last: null,
        // Actionable on purpose: this is what a 200-with-no-data looks like when
        // the settings pass never arrived, and it is what the catalog page shows.
        syncUnavailable: true, reason: 'settings-unavailable',
      };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    const url = new URL(request.url);
    const force = url.searchParams.get('force') === '1';
    if (force && typeof state.handle.forceRevalidate === 'function') {
      await state.handle.forceRevalidate().catch(() => {});
    } else if (typeof state.handle.revalidateIfStale === 'function') {
      // 读一眼就是一次廉价的自愈机会：定时器若因任何原因停了，这里把循环叫回来
      // （`sync.run` 单飞，重复触发只花一次网关请求）。
      state.handle.revalidateIfStale();
    }
    const body = {
      ...await state.handle.catalog(), last: state.handle.sync.last,
      intervalMs: options?.intervalMs, intervalSource: options?.intervalSource ?? 'setting', staleMs: options?.staleMs,
    };
    if (force) body.forced = true;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  };
  state.dispose = webServer.register({ kind: 'exact', path: MODELS_PATH, resource: handler });
  globalThis[SURFACE_KEY] = state;
  return state;
}

/**
 * Claim `/dsh-session-insight/models` as early as a `webServer` exists.
 *
 * The route must not depend on the settings service being ready: DSH composes
 * entries in several passes, and a plugin whose route only registers from inside
 * `inject(['settings'])` silently has no route at all when that pass never runs —
 * the path 404s forever while every other route of the same plugin works. So the
 * route is registered by whoever has `webServer`, answers「未挂载」with a reason
 * until the loop attaches, and serves the live catalog afterwards.
 *
 * The registration itself lives in {@link surfaceRegistry}: one path, one owner,
 * reusable by the next module instance after an HMR reload.
 *
 * @param scoped - Host context that can reach `webServer`.
 * @param options - {@link resolveSyncOptions} result.
 * @returns `{attach, mounted, path}`; `attach` takes {@link mountModelSync}'s handle.
 */
export function createModelsSurface(scoped, options) {
  const get = (name) => (typeof scoped.get === 'function' ? scoped.get(name) : scoped[name]);
  const webServer = get('webServer');
  const usable = webServer !== undefined && webServer !== null && typeof webServer.register === 'function';
  // 拿不到 webServer 时给一个本地占位登记：调用方（mountModelSync）只用到
  // `attach` 与 `mounted`，占位让"无路由的裸 Host"照样能跑循环。
  const state = usable ? surfaceRegistry(webServer) : { handle: null, options: null, dispose: () => {} };
  // 路由 handler 要按**当前**这次挂载的选项回答（间隔、stale 窗口、路由清单都是
  // 用户设置，HMR 后可能已经变了）。
  state.options = options;
  // 挂载令牌：HMR 的顺序是「新实例先 attach，旧实例随后 dispose」。没有令牌时
  // 旧实例的清理会把新实例刚挂上去的 handle 一起抹掉，路由又回到「未挂载」。
  const token = Symbol('dsh-session-insight.model-sync.mount');
  const detach = () => { if (state.token === token) { state.handle = null; state.token = undefined; } };
  const surface = {
    path: MODELS_PATH,
    attach(next) { state.handle = next; state.token = token; },
    get mounted() { return state.handle !== null; },
    dispose: state.dispose,
  };
  if (usable && typeof scoped.effect === 'function') {
    scoped.effect(() => detach, 'dsh-session-insight: model sync surface');
  }
  return surface;
}

/**
 * Mount the sync loop, and its status route when no {@link createModelsSurface}
 * already claimed it.
 *
 * @param scoped - Host context that can reach `settings` (and optionally
 *   `credentials` / `webServer`).
 * @param options - {@link resolveSyncOptions} result.
 * @param surface - a route registered earlier by {@link createModelsSurface};
 *   when given, this call only attaches the loop to it (the surface owns the
 *   path, so registering twice would throw).
 * @returns `{sync, status, stop, catalog}`; `stop` is idempotent.
 */
export function mountModelSync(scoped, options, surface) {
  const get = (name) => (typeof scoped.get === 'function' ? scoped.get(name) : scoped[name]);
  const settings = get('settings');
  const credentials = get('credentials');
  const readKey = async (ref) => {
    if (ref === undefined || ref === '' || credentials === undefined || typeof credentials.resolve !== 'function') return undefined;
    // A store failure is reported rather than folded into "no key": the cycle
    // turns an unresolved reference into `no-credential`, which names the
    // reference to fix instead of the bare `http-401` a keyless read produces.
    const resolved = await credentials.resolve(ref).catch((error) => {
      scoped.logger?.warn?.(`[dsh-session-insight] credential "${ref}" did not resolve: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    });
    return resolved === undefined || resolved === null ? undefined : resolved.value;
  };

  /**
   * Resolve the route to sync.
   * @param needsKey - whether to resolve the credential; the catalog read only
   *   needs the profile, and a key resolution is a store round-trip.
   */
  const readTarget = async (needsKey = true) => {
    let descriptors;
    try {
      descriptors = settings.describe();
    } catch (error) {
      scoped.logger?.warn?.(`[dsh-session-insight] settings describe failed: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
    const descriptor = settingsEntry(descriptors, options.settingsNs);
    if (descriptor === undefined) return null;
    const route = options.routes.find((candidate) => routeProfile(descriptor, candidate) !== undefined);
    if (route === undefined) return null;
    const profile = routeProfile(descriptor, route);
    if (typeof profile.baseURL !== 'string' || profile.baseURL === '') return null;
    const apiKeyRef = typeof profile.apiKeyEnv === 'string' && profile.apiKeyEnv !== '' ? profile.apiKeyEnv : undefined;
    return {
      settingsNs: descriptor.ns,
      route,
      baseURL: profile.baseURL,
      api: typeof profile.api === 'string' ? profile.api : 'openai-completions',
      apiKey: needsKey && apiKeyRef !== undefined ? await readKey(apiKeyRef) : undefined,
      // Named so an unresolved key is reported as `no-credential` instead of a
      // keyless read the gateway answers with a bare 401.
      apiKeyRef,
      headers: profile.headers !== null && typeof profile.headers === 'object' ? profile.headers : undefined,
      descriptor,
    };
  };

  const sync = createModelSync({
    readTarget: () => readTarget(true),
    readStored: (target) => storedModels(target.descriptor, target.route),
    writeModels: async (target, models) => {
      // The settings service validates the provider, writes the profile patch and
      // rebuilds the route in one transaction; a rejected entry throws and the
      // stored catalog stays as it was.
      await settings.update(target.settingsNs, { providers: { [target.route]: { models } } });
    },
    logger: scoped.logger,
  });

  /**
   * Last cycle that left the stored catalog correct. Only a cycle that ended
   * `written` or `unchanged` counts: a failed read, an empty listing or a rejected
   * write proves nothing about the catalog and must not stop the next look from
   * revalidating.
   */
  let syncedAt = null;
  /** Set while a read-triggered revalidation is in flight, so the reply can say so. */
  let revalidating = false;

  const isStale = (at) => syncedAt === null || at - syncedAt > options.staleMs;

  /** Run one cycle for its side effect; the outcome is what the next read reports. */
  /**
   * Model id → the billing source the gateway stated, from the last healthy read.
   *
   * The stored catalog cannot carry this (pi-ai owns the entry shape), so the Host
   * remembers it and serves it beside the catalog: the Client needs it the moment
   * it decides which subscription the foot should display, and asking the gateway
   * again per render is not an option.
   */
  let quotaSources = null;
  let quotaSourcesAt = null;

  let stopped = false;

  /**
   * 周期入口：**先把这一轮踢回干净作用域**，再进 `sync.run()`。
   *
   * `cycle()` 的每个调用者都从异步回调里来（定时器 / 重试 / HTTP 读），回调的上下文由
   * 创建它的那一刻决定。宿主可能在 HMR 事务内把插件重新挂起来（写设置 → reconcile →
   * remount 是常规路径），那时创建的定时器会带 `store = true`，一路传染进
   * `settings.update()` 并撞 `HMR transactions cannot be nested`。所以这里无条件再包一层：
   * 已经在干净上下文里就等价于直接调用，脏的时候则把整轮（含其内部创建的重试定时器）
   * 都搬回干净作用域。
   *
   * @returns 本轮 `sync.run()` 的结果。
   */
  const cycleInCleanScope = () => cleanScope().runInAsyncScope(() => cycle());

  /** One-shot retry armed by an unhealthy cycle (see {@link cycle}). */
  let retryTimer = null;
  /** Consecutive failures, so the retry backs off instead of hammering. */
  let retryCount = 0;
  const clearRetry = () => {
    if (retryTimer !== null) { clearTimeout(retryTimer); retryTimer = null; }
    retryCount = 0;
  };

  const cycle = async () => {
    const outcome = await sync.run();
    if (outcome.ok && (outcome.reason === 'written' || outcome.reason === 'unchanged')) {
      syncedAt = outcome.at;
      if (outcome.quotaSources !== null && typeof outcome.quotaSources === 'object') {
        quotaSources = { ...outcome.quotaSources };
        quotaSourcesAt = outcome.at;
      }
      clearRetry();
    } else if (!outcome.ok) {
      // 自愈：这一轮的失败**正是**锚点自己被毒化（它是在事务上下文里建出来的，
      // `AsyncResource` 的上下文在构造那一刻就定了，洗不白）。
      const poisoned = String(outcome.detail ?? '').includes('cannot be nested');
      if (poisoned) dropCleanScope();
      // A failure at boot is usually a service that was not ready yet (a
      // credential still hydrating gives an anonymous 401). Waiting a whole
      // interval for that would leave the catalog — and the billing-source map
      // the sidebar foot reads — stale for ten minutes, so look again shortly.
      //
      // **毒化时不排重试**：调用本函数的上下文此刻很可能正是那个事务，在这里
      // `cleanScope()` 只会再造一个脏锚点，重试永不收敛。恢复交给下一个干净调用者
      // ——HTTP 读请求的 handler 天然干净（打开设置页 / 目录页就会来一次），它重建锚点
      // 后写回即恢复。宁可停一轮，也不要拿脏锚点空转。
      if (!poisoned && retryTimer === null) {
        // Backoff: 60s, 120s, 240s … capped. A gateway that is down should not be
        // asked every minute forever, and a success resets the ladder.
        const base = options.retryMs ?? DEFAULT_RETRY_MS;
        const delay = Math.min(base * (2 ** retryCount), options.retryMaxMs ?? DEFAULT_RETRY_MAX_MS);
        retryCount += 1;
        // 重试定时器在干净作用域里创建：它是下一轮 `cycle()` 的上下文来源，脏了就会把
        // 失败一路带下去（本条与 `start`/`applyInterval` 的定时器是同一处要求）。
        retryTimer = cleanScope().runInAsyncScope(() => setTimeout(() => {
          retryTimer = null;
          if (!stopped) void cycleInCleanScope();
        }, delay));
        if (typeof retryTimer.unref === 'function') retryTimer.unref();
      }
    }
    return outcome;
  };

  /**
   * Revalidate without making the caller wait. `sync.run` is single-flight, so two
   * settings opens in the same window still cost one gateway request.
   */
  const revalidate = () => {
    if (revalidating) return;
    revalidating = true;
    void cycleInCleanScope().finally(() => { revalidating = false; });
  };

  /**
   * 过期才重校验：路由的每次读都调它一次。
   *
   * 定时器是唯一的周期驱动，它一旦因为任何原因停摆（HMR 换模块、宿主重排顺序、
   * 定时器被别的插件连带清掉），清单就永久冻结而界面看起来一切正常。让「读」
   * 也承担一次自愈机会，最多每 `staleMs` 花一次网关请求，与它本来就有的语义
   * （stale 就读一次网关）完全一致。`sync.run` 单飞，与定时器撞车也只是合并。
   */
  const revalidateIfStale = () => {
    if (revalidating) return;
    if (!isStale(Date.now())) return;
    revalidate();
  };

  /**
   * The catalog the picker currently serves, plus how fresh it is.
   *
   * `models` is read from the stored profile rather than from a private cache: the
   * stored list *is* the cache — it is what DSH renders — so the reply is always
   * consistent with the picker, and a restart needs no warm-up.
   */
  const catalog = async () => {
    const target = await readTarget(false);
    const at = Date.now();
    if (target === null) {
      return {
        enabled: options.enabled, route: null, routes: [...options.routes], settingsNs: options.settingsNs,
        baseURL: null, models: [], count: 0, syncedAt, quotaSources, quotaSourcesAt,
        stale: isStale(at), refreshing: revalidating,
      };
    }
    const models = storedModels(target.descriptor, target.route);
    return {
      enabled: options.enabled,
      route: target.route,
      routes: [...options.routes],
      settingsNs: target.settingsNs,
      baseURL: target.baseURL,
      models,
      count: models.length,
      syncedAt,
      quotaSources,
      quotaSourcesAt,
      stale: isStale(at),
      refreshing: revalidating,
    };
  };

  /** Status summary used by `mountModelSync`'s return value and logs. */
  const status = () => ({
    enabled: options.enabled,
    settingsNs: options.settingsNs,
    routes: [...options.routes],
    intervalMs: options.intervalMs,
    intervalSource: options.intervalSource ?? 'setting',
    staleMs: options.staleMs,
    running: sync.running,
    syncedAt,
    last: sync.last,
  });

  let bootTimer;
  let intervalTimer;
  /**
   * 在干净作用域里建定时器：定时器回调继承的是「建它的那一刻」的上下文，而 `start()`
   * 可能在 HMR 事务内被调用（宿主写设置 → reconcile → 把插件重新挂起来）。详见
   * {@link cleanScope} 与 {@link cycleInCleanScope}。
   * @param schedule - 真正的 `setTimeout`/`setInterval` 调用。
   * @returns 定时器句柄。
   */
  const cleanTimer = (schedule) => cleanScope().runInAsyncScope(schedule);
  const start = () => {
    if (!options.enabled || options.intervalMs <= 0) return;
    bootTimer = cleanTimer(() => setTimeout(() => { if (!stopped) void cycleInCleanScope(); }, options.bootMs));
    intervalTimer = cleanTimer(() => setInterval(() => { if (!stopped) void cycleInCleanScope(); }, options.intervalMs));
    if (typeof bootTimer.unref === 'function') bootTimer.unref();
    if (typeof intervalTimer.unref === 'function') intervalTimer.unref();
  };
  /**
   * Swap the running timer for a new cadence, without touching the boot delay.
   *
   * This is what makes the interval a *setting* rather than a startup flag: DSH
   * hands volatile edits to the live plugin, and the only evidence of the new
   * value is that the ref now reads differently. Idempotent on purpose — the
   * caller may invoke it on every volatile update of any field in the bundle
   * (`watchInterval`, `notes.repo` …), and a no-op must cost nothing.
   *
   * `0` (or a disabled loop) stops polling but keeps the loop alive: a later
   * read still revalidates on demand, which is exactly what the setting promises.
   * @param intervalMs - the new cadence; non-positive disables polling.
   */
  const applyInterval = (intervalMs) => {
    const next = Number.isFinite(intervalMs) && intervalMs > 0 ? Math.round(intervalMs) : 0;
    if (next === options.intervalMs) return false;
    options.intervalMs = next;
    clearInterval(intervalTimer);
    intervalTimer = undefined;
    if (stopped || !options.enabled || next <= 0) return true;
    // 这条路径正发生在「改设置」的 volatile 更新里，最容易被事务上下文沾上。
    intervalTimer = cleanTimer(() => setInterval(() => { if (!stopped) void cycleInCleanScope(); }, next));
    if (typeof intervalTimer.unref === 'function') intervalTimer.unref();
    return true;
  };
  const stop = () => {
    stopped = true;
    clearTimeout(bootTimer);
    clearInterval(intervalTimer);
    clearRetry();
  };
  start();
  scoped.effect(() => stop, 'dsh-session-insight: model sync loop');

  const handle = {
    catalog, sync, status, applyInterval, revalidate, revalidateIfStale, stop,
    /** 等这一轮真正跑完（`force=1` 的「现在就去查」语义）。 */
    async forceRevalidate() {
      revalidating = true;
      try { return await cycleInCleanScope(); } finally { revalidating = false; }
    },
  };
  if (surface !== undefined && surface !== null) {
    // The route is already serving (`/dsh-session-insight/models`); hand it the loop so
    // reads see the live catalog instead of the「未挂载」answer.
    surface.attach(handle);
    return { ...handle, stop };
  }
  // 没给 surface（例如以后的调用方）：自己走同一份登记，绝不重复 register。
  if (get('webServer') !== undefined) createModelsSurface(scoped, options).attach(handle);

  return { ...handle, stop };
}
