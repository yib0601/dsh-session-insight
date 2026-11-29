/**
 * Host half of the session-insight bundle: per-turn cost, context breakdown,
 * subscription quota and self-hosted model-catalog sync.
 *
 * The Client half owns all rendering and pricing. This half registers the
 * `tc*` session projections that fold the durable Session log into per-request
 * context history, request-header metadata and daily activity, answers the
 * quota route, and keeps a gateway-backed model catalog equal to the gateway's
 * own `/v1/models`.
 *
 * `ctx.inject(['sessionProjections'])` is required, not decorative: the bundle
 * row may be loaded before the projection service exists, and a direct
 * `ctx.get('sessionProjections')` then returns undefined for the whole session,
 * leaving every context card empty. `inject` defers activation until the
 * service is provided and re-runs if it is re-declared.
 *
 * Activation stays defensive: a projection failure must never take down the
 * already-working per-turn / session cost features, so failures are recorded on
 * `ctx.logger` instead of thrown. Registrations are released on plugin unload
 * so HMR reloads do not leak refs.
 * (Host touch 11 — forces a module reload after host/ edits.)
 */
import { Config as bundleConfig, cfgSectionValue } from './host/config.js';
import { contextProjections } from './host/projections.js';
import { createQuotaReader, mountQuotaRoute, resolveGateway } from './host/quota.js';
import { createModelsSurface, mountModelSync, normalizeIntervalSec, resolveSyncOptions } from './host/model-sync/mount.js';

/**
 * The bundle's own config. `models.syncIntervalSec` is the only user-editable
 * field; see `host/config.js` for why it lives there and nowhere else.
 */
export const Config = bundleConfig;

export function apply(ctx, config) {
  // Subscription balance route: one same-origin GET that the Client renders at
  // the sidebar foot. `webServer` and `credentials` are both optional for this
  // plugin — without either, the route is simply absent and the Client keeps a
  // plain overview button, so a bare Host still gets the cost features.
  ctx.inject(['webServer', 'credentials'], (scoped) => {
    const webServer = scoped.get ? scoped.get('webServer') : scoped.webServer;
    const credentials = scoped.get ? scoped.get('credentials') : scoped.credentials;
    if (webServer === undefined || webServer === null || typeof webServer.register !== 'function') return;
    if (credentials === undefined || credentials === null || typeof credentials.resolve !== 'function') return;
    // The self-hosted gateway (`ai-shim`) answers first when `DSH_SESSION_INSIGHT_GATEWAY_URL`
    // is set: it owns both halves of the question — which backend a route bills
    // (`/v1/models` rows carry `quota.source`) and what is left on it (`/v1/quota`).
    // Unset keeps the three direct vendor reads; see host/quota.js.
    const gateway = resolveGateway(process.env);
    if (gateway !== null) {
      ctx.logger?.info?.(`[dsh-session-insight] quota via gateway ${gateway.baseURL}`);
    }
    const reader = createQuotaReader(gateway === null ? {} : { gateway });
    // The route names a credential reference per source; resolution happens on
    // every read so a rotated key reaches the next poll without a restart.
    const readKey = async (ref) => {
      const resolved = await credentials.resolve(ref);
      return resolved === undefined || resolved === null ? undefined : resolved.value;
    };
    scoped.effect(() => mountQuotaRoute(scoped, reader, readKey), 'dsh-session-insight: quota route');
  });

  // Model-catalog sync: a route the installed pi-ai catalog does not describe
  // (a self-hosted gateway) has no runtime model directory, so the profile's
  // `models` list *is* the picker. This loop keeps that list equal to the
  // gateway's own `/v1/models`, writing through the settings service — the only
  // writer that validates the entries, persists the profile patch and rebuilds
  // the route in one transaction. `settings` is required; `credentials` and
  // `webServer` are optional, so a bare Host still syncs a keyless route.
  // The route is claimed from a `webServer`-scoped pass, then the loop attaches
  // from a `settings`-scoped one. Splitting them matters: a route registered only
  // from inside `inject(['settings'])` silently does not exist when that pass
  // never runs, and the path 404s while the rest of the plugin works. Claiming it
  // early also keeps the client readable — it gets `syncUnavailable` + a reason
  // instead of a 404 it can only report as an error.
  ctx.inject(['webServer'], (web) => {
    // 轮询间隔是**用户偏好**：`models.syncIntervalSec`（volatile，设置页「费用与模型」里模型目录那一格）
    // 说了算；环境变量 `..._MODEL_SYNC_MS` 设了则以它为准（运维的硬指令不被界面改写）。
    // 早期版本只认环境变量 —— 想改周期得动 profile 并重启 dsh，用户提的就是这点。
    const readIntervalSec = () => cfgSectionValue(config, 'models', 'syncIntervalSec');
    const options = resolveSyncOptions(process.env, readIntervalSec());
    if (!options.enabled) {
      ctx.logger?.info?.('[dsh-session-insight] model sync disabled by DSH_SESSION_INSIGHT_MODEL_SYNC');
      return;
    }
    let surface;
    try {
      surface = createModelsSurface(web, options);
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-session-insight] model route not registered: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    // `credentials` joins this pass so the loop only attaches once the store is
    // usable: the listing read authenticates with the route's key, and a pass
    // that ran without it would report `fetch-failed http-401` every cycle.
    ctx.inject(['settings', 'credentials'], (scoped) => {
      const settings = scoped.get ? scoped.get('settings') : scoped.settings;
      if (settings === undefined || settings === null || typeof settings.update !== 'function') {
        ctx.logger?.warn?.('[dsh-session-insight] settings service unusable; model sync skipped (route answers sync-unavailable)');
        return;
      }
      let loop;
      try {
        loop = mountModelSync(scoped, options, surface);
      } catch (error) {
        ctx.logger?.warn?.(`[dsh-session-insight] model sync not mounted: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
      // 改完那一格立即换定时器，不重启进程：宿主对任意 volatile 字段都会发
      // `loader/volatile-update`（本 bundle 上只有这一个 volatile 字段）���所以按
      // 「值有没有变」判断，`applyInterval` 对同一个值是无副作用的空操作。
      // 环境变量定的周期不跟着走（`intervalSource === 'env'`）：那是运维的硬指令。
      if (options.intervalSource === 'env') return;
      ctx.on?.('loader/volatile-update', () => {
        const next = normalizeIntervalSec(readIntervalSec()) * 1000;
        if (!loop.applyInterval(next)) return;
        ctx.logger?.info?.(`[dsh-session-insight] model sync interval → ${next <= 0 ? 'off' : `${next / 1000}s`}`);
      });
    });
  });

  ctx.inject(['sessionProjections'], (scoped) => {
    const projections = scoped.get
      ? scoped.get('sessionProjections')
      : scoped.sessionProjections;
    if (projections === undefined || projections === null || typeof projections.register !== 'function') {
      ctx.logger?.warn?.('[dsh-session-insight] sessionProjections unusable; context projections skipped');
      return;
    }

    const handles = [];
    let disposed = false;

    const ready = Promise.all(contextProjections.map(async (definition) => {
      try {
        const handle = await projections.register(definition);
        if (disposed) { await handle.dispose(); return; }
        handles.push(handle);
        ctx.logger?.info?.(`[dsh-session-insight] projection ${definition.key} registered`);
      } catch (error) {
        ctx.logger?.warn?.(`[dsh-session-insight] projection ${definition.key} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }));

    scoped.effect(() => () => {
      disposed = true;
      void ready.then(() => {
        for (const handle of handles) void handle.dispose();
      });
    }, 'dsh-session-insight: context projections');
  });
}
