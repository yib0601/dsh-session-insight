/**
 * The bundle's own Config: the one place a user-editable preference lives.
 *
 * After the project-memory engine left this package, `models.syncIntervalSec`
 * is the only writable field left — the model-catalog page writes it, the Host
 * reads it to pick the polling interval. Everything else this plugin renders
 * (currency, badge visibility, budget) is a browser preference in
 * `window.localStorage`, and the quota / model routes are keyed by
 * environment variables rather than by Config.
 *
 * `asVolatile` and the two readers below live here rather than next to the
 * engine: `.volatile()` is a *field-level* marker, so a settings write replaces
 * only that field with a ref while its parent object stays a plain object. Both
 * facts are about DSH's settings plumbing, not about any one feature.
 */
import Schema from '@deepseek-ai/schemastery';

/**
 * Mark a schema field as writable from the settings page on a live update.
 *
 * `.volatile()` needs schemastery >= 3.18.3; an older host would throw at module
 * load time (the whole plugin then fails to start), so the method is probed and
 * the field silently degrades to a static value.
 * @template T
 * @param {T} schema 任意 schemastery schema
 * @returns {T}
 */
export function asVolatile(schema) {
  const method = schema?.volatile;
  if (typeof method === 'function') return method.call(schema);
  if (!warnedNoVolatile) {
    warnedNoVolatile = true;
    console.warn(
      '[dsh-session-insight] host schemastery has no .volatile() (needs >= 3.18.3); ' +
        'setting-page writes are unavailable, config values stay static',
    );
  }
  return schema;
}

let warnedNoVolatile = false;

/**
 * Read one top-level field's *current* value.
 * @param {object | undefined} config 插件 Config
 * @param {string} key 顶层字段名
 * @returns {*} 字段值；volatile 字段取 `ref.get()`
 */
export function cfgValue(config, key) {
  const value = config?.[key];
  return value && typeof value.get === 'function' ? value.get() : value;
}

/**
 * Read a field nested one level down (e.g. `models.syncIntervalSec`).
 *
 * Unwrapping once is not enough: volatile is per field, so `cfgValue(config,
 * 'models')` returns `{ syncIntervalSec: <ref> }` — a plain object holding a
 * ref. Treating that ref as a number yields NaN and the caller falls back to its
 * default, which reads exactly like "the setting never took effect".
 * @param {object | undefined} config 插件 Config
 * @param {string} section 顶层字段名（子对象）
 * @param {string} key 子对象里的字段名
 * @returns {*} 字段值；该字段是 volatile 时取 `ref.get()`
 */
export function cfgSectionValue(config, section, key) {
  const parent = cfgValue(config, section);
  if (parent === null || typeof parent !== 'object') return undefined;
  return cfgValue(parent, key);
}

/**
 * Collect the top-level field names touched by a `loader/volatile-update`.
 *
 * An empty path list means "the whole Config may have changed": that returns
 * `null` (callers re-read everything) instead of an empty set, which would be
 * read as "nothing changed" — the opposite conclusion.
 * @param {readonly (readonly string[])[] | undefined} paths 变更路径
 * @returns {Set<string> | null} 顶层字段名；`null` = 全部
 */
export function changedConfigKeys(paths) {
  if (!Array.isArray(paths) || paths.length === 0) return null;
  const keys = new Set();
  for (const path of paths) {
    if (!Array.isArray(path) || path.length === 0) return null;
    keys.add(path[0]);
  }
  return keys;
}

export const Config = Schema.object({
  // 模型目录同步（「设置 → 费用与模型」里模型目录块的唯一一格）。
  //
  // 为什么这个间隔要进 Config 而不是只认环境变量：轮询间隔是**每个部署各不相同的
  // 偏好**（网关身后跟着几个上游、换模型多快），而环境变量只能改 profile 里那行 yml、
  // 改完还得重启 dsh。标 volatile 之后设置页改完立即生效：Host 收到
  // `loader/volatile-update` 就把 `setInterval` 换成新周期（见 host/model-sync/mount.js
  // 的 applyInterval），不重启进程、不重拉网关。
  //
  // 语义（单位**秒**，与设置页那一格 1:1）：
  //   · `0` = 关闭兜底轮询，只在查看模型时核对（等价于 `..._MODEL_SYNC_MS=0`）；
  //   · 环境变量 `DSH_SESSION_INSIGHT_MODEL_SYNC_MS` 仍是**上限值**：设了就以它为准，
  //     profile 里这个键被忽略（运维侧的硬指令不该被界面随手改掉）。
  models: Schema.object({
    syncIntervalSec: asVolatile(Schema.number().default(600)),
  }).default({}),
});
