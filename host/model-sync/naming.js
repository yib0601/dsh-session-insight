/**
 * DSH display-name semantics for a router `/v1/models` row.
 *
 * Responsibility: turn one listing row's platform (`backends`), billing tier and
 * capacity into the exact `name` string the DSH model picker shows, idempotently.
 * Not responsible: fetching, YAML/settings writing, capability fields.
 *
 * The name is a generated field with two writers in a DSH profile (this sync and
 * the settings page, which writes the upstream `name` back). So it must be
 * idempotent: `_stripGenerated` removes a prefix/tail this module itself emitted
 * before re-emitting it, otherwise a re-run stacks
 * `WorkBuddy · 付费 · WorkBuddy · 付费 · Hy4`.
 *
 * Contract: `<平台> · <计费> · <名字>[ · <窗口>]`, where the platform segment is
 * the real platform label for a single-provider row, and `聚合` / `自动降级` for a
 * multi-source row (`source_type: equiv`, split by `source_kind`) — a drifting
 * platform name would be a lie, and the same segment structure keeps the picker
 * scannable down the column.
 * {@link nameOk} gates a whole listing before anything is written: a row missing
 * `backends`/`billing` (cold router) degrades to a plain model name, which the
 * gate accepts, while a legacy marker (` · Trae`) is refused so one GUI never
 * shows two naming styles.
 */

/** router `backends` id → platform label shown in the picker. */
export const PLATFORM_LABELS = Object.freeze({
  trae: 'Trae',
  'oc-zen': 'OpenCode Zen',
  'oc-go': 'OpenCode Go',
  'deepseek-official': 'DeepSeek',
  'oc-harness': 'OpenCode Harness',
  'workbuddy-intl': 'WorkBuddy INTL',
  opencode: 'OpenCode',
  openrouter: 'OpenRouter',
  siliconflow: 'SiliconFlow',
  inferencenet: 'Inference.net',
  chutes: 'Chutes',
  pollinations: 'Pollinations',
  gemini: 'Gemini',
  workbuddy: 'WorkBuddy',
  qoder: 'Qoder',
  nvidia: 'NVIDIA NIM',
  mistral: 'Mistral',
  'github-models': 'GitHub Models',
  github_models: 'GitHub Models',
});

/**
 * router `billing` tier → the label the settings surface shows. Two tiers only:
 * zero price is Free, positive price is Paid; `mixed` is shown as `Paid`
 * because a row that mixes free and paid sources has no third meaning for a
 * caller — it can spend money, so it says Paid. The legacy `free_pool` tier is
 * folded into Free on read so old caches/profile names never leak a third label.
 */
export const BILLING_LABELS = Object.freeze({
  free: 'Free',
  mixed: 'Paid',
  paid: 'Paid',
});

/** Billing tiers that were renamed; read-side compatibility only (→ tier). */
const LEGACY_BILLING_TIERS = Object.freeze({
  free_pool: 'free',
});

/** Legacy billing words a profile may still carry in a generated name. */
const LEGACY_BILLING_WORDS = Object.freeze(['Free Pool']);

/**
 * Platform segment for a multi-source row, keyed by the row's `source_kind`.
 *
 * Two kinds, deliberately spelled differently: `聚合` is a model the user built
 * by hand in the router's `aggregates` table (it always fails over — building it
 * is the request), `自动降级` is a cross-provider failover the router only does
 * when `auto_failover` / `auto_merge` was explicitly turned on. Writing one word
 * (`自定义`) for both made seven auto-merged rows look like seven hand-built
 * aggregates. Both flags default off, so with a stock router the only multi-source
 * row a picker ever shows is a hand-built aggregate.
 */
export const SOURCE_LABELS = Object.freeze({
  aggregate: 'Aggregate',
  failover: 'Auto Failover',
});

/** Legacy single word: rows from a router that predates `source_kind` still say it. */
export const CUSTOM_LABEL = 'Custom';

/** Legacy markers the router once appended to its own `name`; re-expressed here. */
const ROUTER_MARKERS = Object.freeze([' · Trae', ' · 付费源待命']);

/** Billing labels that mean "free", so a `-free` tail is redundant. */
const FREE_BILLING_LABELS = new Set(['Free']);
const FREE_SUFFIX = /^(?<base>.+?)[-_:.]free$/iu;

/** A listing row's positive integer field, or `undefined`. */
export function positiveInt(value) {
  if (typeof value === 'boolean' || value === null || value === undefined) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && Number.isInteger(number) && number > 0 ? number : undefined;
}

/**
 * Compact window spelling: `1000000 → 1M`, `960000 → 960K`, unset → `''`.
 *
 * Must stay byte-identical to the router's `dsh_names.fmt_window`: the profile
 * has two writers (this sync and `sync_dsh_models.py --check`), so a formatting
 * divergence turns into a permanent ping-pong — `1048576` renders `1.0M` with
 * `toPrecision(2)` but `1M` with Python's `%.2g`, and each writer then rewrites
 * the other's output every cycle. Two significant digits, trailing `.0` dropped.
 */
export function fmtWindow(tokens) {
  const number = positiveInt(tokens);
  if (number === undefined) return '';
  if (number >= 1_000_000) {
    const million = number / 1_000_000;
    return Math.abs(million - Math.round(million)) < 0.005
      ? `${String(Math.round(million))}M`
      : `${String(Number(million.toPrecision(2)))}M`;
  }
  return `${String(Math.round(number / 1000))}K`;
}

/** Strip a redundant `-free` tail: "免费" is stated once, by the billing label. */
function stripFreeSuffix(base) {
  const match = FREE_SUFFIX.exec(base ?? '');
  return match === null ? base : match.groups.base;
}

/**
 * Whether a generated name is inside the contract.
 * @param name - candidate display name.
 * @returns `false` only for a legacy router marker **at the end** of the name;
 *   everything else is accepted, including the degraded plain-model-name form a
 *   cold router produces.
 *
 * The tail-only test matters because a marker is also a legitimate platform
 * segment: the router's `trae` backend has a model whose real name is
 * `Trae 默认`, so its compliant display name is `Trae · 免费 · Trae 默认`. A
 * substring test sees ` · Trae` inside that and refuses the whole listing, which
 * silently stops every catalog sync (no `reasoningEfforts` reaches the profile).
 */
export function nameOk(name) {
  const text = String(name ?? '');
  return !ROUTER_MARKERS.some((marker) => text.endsWith(marker));
}

/** Every label this module may have emitted as the platform segment. */
const ALL_SOURCE_LABELS = [...Object.values(SOURCE_LABELS), CUSTOM_LABEL];

/**
 * Remove a prefix/tail this module previously emitted, so a re-run is a no-op.
 *
 * `extraLabels` carries the source-kind words: when a row flips between direct
 * and multi-source, the prefix from the previous cycle is also ours and must go,
 * otherwise a re-run stacks `聚合 · 自动降级 · 聚合 · 免费 · X`.
 */
function stripGenerated(base, labels, billingLabel, window) {
  let text = base;
  for (const label of [...labels, ...ALL_SOURCE_LABELS]) {
    const prefix = `${label} · `;
    if (text.startsWith(prefix)) { text = text.slice(prefix.length); break; }
  }
  if (billingLabel !== '') {
    // Also strip a legacy billing word (`Free Pool · `) left in an old profile.
    for (const label of [billingLabel, ...LEGACY_BILLING_WORDS]) {
      const prefix = `${label} · `;
      if (text.startsWith(prefix)) { text = text.slice(prefix.length); break; }
    }
    if (FREE_BILLING_LABELS.has(billingLabel)) text = stripFreeSuffix(text);
  }
  if (window !== '' && text.endsWith(` · ${window}`)) text = text.slice(0, -window.length - 3).trimEnd();
  return text;
}

/**
 * The platform segment of a multi-source row, or `''` for a direct one.
 * @param row - one `/v1/models` row.
 * @returns `聚合` (aggregates) / `自动降级` (equivalents, routes), `自定义` for a
 *   row whose router does not send `source_kind` yet, `''` when single-source.
 */
export function multiSourceLabel(row) {
  const entry = row ?? {};
  if (String(entry.source_type ?? '') !== 'equiv') return '';
  return SOURCE_LABELS[String(entry.source_kind ?? '')] ?? CUSTOM_LABEL;
}

/**
 * Build the display name for one listing row.
 * @param id - model id the endpoint accepts.
 * @param row - that row of the `/v1/models` reply.
 * @returns the picker label: `<platform|自定义> · <billing> · <name>[ · <window>]`,
 *   or the bare model name when the row states no platform.
 */
export function displayName(id, row) {
  const entry = row ?? {};
  let base = String(entry.name ?? '').trim() || id;
  // The gateway renders the whole label itself (`<platform|Aggregate> · <billing> · <name> · <window>`);
  // a name that already starts with a known segment is used verbatim — no second composition.
  const head = base.includes(' · ') ? base.split(' · ')[0] : '';
  const knownHeads = new Set([...Object.values(PLATFORM_LABELS), ...Object.values(SOURCE_LABELS), CUSTOM_LABEL]);
  const window = fmtWindow(entry.context_window ?? entry.contextWindow);
  if (knownHeads.has(head)) {
    // The gateway composed it: use it as given unless it contradicts this row
    // (a missing window, a source segment that no longer matches the kind, or a
    // legacy billing word in an old cached name).
    const multiNow = multiSourceLabel(entry);
    const segments = base.split(' · ');
    const stale = (window !== '' && !base.endsWith(` · ${window}`))
      || (multiNow !== '' && head !== multiNow)
      || (segments.length > 2 && LEGACY_BILLING_WORDS.includes(segments[1]));
    if (!stale) return base;
  }
  for (const marker of ROUTER_MARKERS) {
    while (base.endsWith(marker)) base = base.slice(0, -marker.length).trimEnd();
  }
  let labels = [];
  for (const backend of Array.isArray(entry.backends) ? entry.backends : []) {
    const label = PLATFORM_LABELS[String(backend)] ?? String(backend);
    if (label !== '' && !labels.includes(label)) labels.push(label);
  }
  const rawBilling = typeof entry.billing === 'string' ? entry.billing.trim().toLowerCase() : '';
  const billing = LEGACY_BILLING_TIERS[rawBilling] ?? rawBilling;
  const billingLabel = billing === '' ? '' : (BILLING_LABELS[billing] ?? BILLING_LABELS.paid);
  base = stripGenerated(base, labels, billingLabel, window);
  if (FREE_BILLING_LABELS.has(billingLabel)) base = stripFreeSuffix(base);
  if (base === '') base = id;

  const multi = multiSourceLabel(entry);
  if (multi !== '') {
    // Provider set drifts on failover: label the platform segment by source
    // kind (`聚合` / `自动降级`) and keep the remaining segments identical to a
    // direct row.
    labels = [multi];
  }
  if (labels.length === 0) {
    // No platform: a bare model name beats half a format, which would read as
    // inconsistent next to fully labelled rows.
    return base;
  }
  const parts = [labels.join('/')];
  if (billingLabel !== '') parts.push(billingLabel);
  parts.push(base);
  if (window !== '') parts.push(window);
  return parts.join(' · ');
}
