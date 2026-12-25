/**
 * Source contracts for the lazy context chunk — no DSH runtime needed.
 * Run: node test/context-tab.test.js
 *
 * The chunk carries the surviving surfaces (cost settings page, gateway model
 * catalog page, sidebar dashboard + quota card) and the contracts they share.
 * The context surfaces (session Context tab, `/context` modal, right-sidebar
 * tab) are gone; the assertions below keep them gone.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../client.context.js', import.meta.url), 'utf8');

// ── the context surfaces are gone ───────────────────────────────────────────
// Removing a surface means removing its registration, its ids, its Host
// projection and its locale keys: a dangling slot or an unreferenced key is a
// live bug, and a half-removed surface renders a blank card.
for (const slot of ['conversation.view', 'conversation.input.overlay', 'sidebar.right.pane.tab']) {
  assert.ok(!src.includes(`name: '${slot}'`), `${slot} must not be registered any more`);
}
assert.ok(!src.includes("id: 'tc-context-modal'"), 'the /context modal is gone');
assert.ok(!src.includes("name: 'context', order: 2"), 'the /context input trigger is gone');
assert.ok(!src.includes('function ContextView(') && !src.includes('function ContextModal('),
  'the context view and modal components are gone');
for (const cls of ['tc-item', 'tc-compose', 'tc-tabbar', 'tc-subbar', 'tc-donut']) {
  assert.ok(!src.includes(cls), `${cls} styled the context card and must be gone`);
}
for (const key of ['surfaceTitle', 'surfaceSystem', 'surfaceTools', 'surfaceKinds', 'surfaceTop',
  'surfaceSearch', 'surfaceCompose', 'surfaceColShare', 'modalTitle', 'estimateNote',
  'cmdTitle', 'filesTitle', 'timingTitle', 'browserTitle', 'fleetCost']) {
  assert.ok(!src.includes(`${key}:`), `${key} is a context-only locale key and must be gone`);
}
// `tcSurface` was the item card's input and `contextBreakdown` the composition
// readout; no surviving surface reads either.
assert.ok(!src.includes('tcSurface'), 'the chunk no longer reads the tcSurface projection');
assert.ok(!src.includes('contextBreakdown'), 'no context-composition readout is left');

// ── what the chunk still owns ───────────────────────────────────────────────
for (const id of ["id: 'turn-cost'", "id: 'tc-overview'", "id: 'tc-models-chip'"]) {
  assert.ok(src.includes(id), `${id} surface still registers`);
}
// One settings page, one nav entry: the cost preferences and the gateway catalog
// answer one question about this session, and two neighbouring nav rows made the
// reader open both to answer it.
assert.equal(src.split("name: 'settings.section', id: '").length - 1, 1,
  'exactly one settings section registers');
assert.equal(src.split("name: 'settings.section.icon', id: '").length - 1, 1,
  'exactly one section icon registers');
assert.equal(src.split("id: 'tc-models'").length - 1, 0, 'the second settings entry is gone');
assert.ok(!src.includes('modelsNav'), 'the retired nav label is gone from both dictionaries');
assert.equal(src.split('function ModelsSection(').length - 1, 1, 'the catalog block is still here');
assert.equal(src.split('function SettingsSection(').length - 1, 1, 'the settings page is still here');
assert.equal(src.split('function OverviewPanel(').length - 1, 1, 'the dashboard is still here');
// The merged page composes both halves: dropping either component reference
// would leave the page silently missing a whole block.
assert.match(src, /h\(SettingsRow, \{ t, pricing \}\)/,
  'the settings page carries the cost rows');
assert.match(src, /h\(ModelsSection, \{ t, catalog, interval \}\)/,
  'the settings page carries the catalog block');

// ── card rows fill edge to edge ──────────────────────────────────────────────
// A 12-column grid leaves a hole whenever a row's spans do not add up to 12: a
// lone col-4 after a card that rendered nothing, or col-4 + col-4 with nothing
// after it. Rows are flex instead, the span is the grow weight, and the leftover
// width of a short row goes back to the cards in it.
assert.match(src, /\.tc-grid\{display:flex;flex-wrap:wrap/, 'card rows are flex, not a 12-column grid');
assert.ok(!src.includes('grid-column:span'), 'no grid-column spans left behind');
for (const span of ['4', '6']) {
  assert.ok(src.includes(`.tc-col-${span}{flex:${span} 1 `), `col-${span} keeps its span as a flex weight`);
}
assert.match(src, /@media \(max-width:820px\)\{\.tc-grid>\*\{flex-basis:100%/,
  'phones drop to one card per row by basis, not by a grid span override');

console.log('ok — context surfaces removed; catalog, settings and dashboard contracts hold');
// ── gateway model catalog (cache-first surfaces) ────────────────────────────
// The list must be a read that paints and then revalidates, never a poll that
// blocks. These are source contracts: the chunk is loaded by the DSH web app,
// not by Node, so the file is asserted rather than executed.
assert.ok(src.includes("const MODELS_URL = '/dsh-session-insight/models';"), 'catalog route constant');
assert.equal(src.split("function createModelsStore(").length - 1, 1, 'one catalog store');
assert.equal(src.split('modelsStore.attach(').length - 1, 1, 'one reader attached to the store');
assert.ok(/modelsStore\.attach\(\(force\) => readModelsRoute\(force, \(url, init\) => fetch\(url, init\)\)\)/
  .test(src), 'the store reads the Host route through fetch');
assert.ok(src.includes('?force=1'), 'the explicit check asks for a forced cycle');
assert.ok(src.includes('MODELS_CACHE_KEY') && src.includes('localStorage.setItem'),
  'the last paint is persisted for the next page load');
assert.ok(src.includes('paintedFromCache') || src.includes('phase: \'cache\''),
  'the snapshot distinguishes a cached paint from a live one');
assert.ok(src.includes("snapshot.models.length > 0 ? 'stale' : 'error'"),
  'a failed read keeps the painted list, and only an empty one reports an error');
assert.ok(src.includes('MODELS_FOLLOW_TRIES'), 'follow-ups are bounded');

// The header chip is the lazy trigger: it mounts whenever settings opens, which is
// what makes the refresh on-demand instead of timed.
assert.equal(src.split("name: 'settings.action', id: 'tc-models-chip'").length - 1, 1,
  'the settings header carries the catalog chip');

// Locale hygiene: every catalog key exists in both dictionaries.
for (const key of ['modelsTitle', 'modelsIntro', 'modelsCount', 'modelsSyncedJustNow',
  'modelsSyncedAgo', 'modelsNeverSynced', 'modelsAgeMinutes', 'modelsAgeHours', 'modelsAgeDays',
  'modelsRefreshing', 'modelsFailed', 'modelsSyncNow', 'modelsSyncBusy', 'modelsAdded', 'modelsEmpty',
  'modelsNoRoute', 'modelsCapImage', 'modelsReasoning', 'modelsWindow', 'modelsOutput',
  'modelsChip', 'modelsChipBusy', 'modelsChipFailed', 'modelsChipTitle', 'modelsHint']) {
  assert.equal(src.split(`${key}:`).length - 1, 2, `${key} must exist in both dictionaries`);
}

// ── dashboard heatmap follows the range (v1.19) ──────────────────────────────
// The card next to the KPI row used to own a fixed 12-week window, so选「今天」
// 或「近 30 天」时它仍在画 84 天 —— 窗口和粒度都必须跟着上面那个分段控件走。
assert.ok(!src.includes('12 * 7'), 'the heatmap no longer hardcodes a 12-week window');
assert.ok(!src.includes('heatRange'), 'the fixed "last 12 weeks" caption is gone');
assert.ok(/heatUnit = preset\.days <= 1 \? 'hour' : 'day'/.test(src),
  '今天 draws hours, the wider ranges draw days');
// The hourly trend slots read the day's hour buckets, so their declaration must
// come before the slots: a `const` used earlier in the same scope throws a TDZ
// ReferenceError and blanks the entire dashboard the moment「今天」is clicked.
{
  const heatDecl = src.indexOf('const heatTokenHours =');
  const trendDecl = src.indexOf('const trendSlots =');
  assert.ok(heatDecl !== -1 && trendDecl !== -1 && heatDecl < trendDecl,
    'heatTokenHours is declared before trendSlots reads it');
  assert.ok(src.includes('for (const [hour, value] of Object.entries(dayRow.hours ?? {}))'),
    'today hourly tokens are summed from each hydrated day row');
}
assert.equal(src.split('function HeatCard(').length - 1, 1, 'one heatmap card');
assert.ok(/h\(HeatCard, \{\s*t, unit: heatUnit, keys: rangeKeys,/.test(src),
  'HeatCard is fed the range keys, not a window of its own');
assert.ok(src.includes("'data-span': String(rows.length)"),
  'the grid knows how many cells it is drawing, so the axis and the strip agree');
assert.ok(src.includes('tc-heat-axis'), 'the hourly strip carries a clock under it');

// ── the range cards fill their row (v1.21) ───────────────────────────────────
// 这两张卡以前从数据里给自己定尺寸：柱高写死 96px / 56px 的 em 堆叠，热力图格子
// 恒定 14px，于是「近 7 天」的卡只有 18px 高的格子条 + 一大片空底，而右边同伴被
// flex 拉伸到 207px，同一行的两张卡一个顶到底一个只画到 1/8 高度 —— 这是最扎眼的
// 不协调。现在两张卡都带 tc-fill：卡体吃掉整卡高度，图与格网按比例分掉它。
assert.ok(!src.includes("style: { height: '96px' }") && !src.includes("style: { height: '56px' }"),
  'no inline pixel chart heights: they inherit the flex-stretched card');
assert.match(src, /\.tc-card-body\.tc-fill\{[^}]*flex:1 1 auto/,
  'the dashboard chart cards opt into a body that fills the stretched card');
// Stretching is opt-in: the dashboard row pairs a 60-card session list with a
// ten-row model board, and stretching both turned the board into a 2700px card.
assert.ok(src.includes(".tc-overlay .tc-grid > .tc-card:not(.tc-fill){align-self:flex-start}"),
  'a dashboard card that does not ask for the row height keeps its own');
assert.ok(src.includes("const fill = bodyClass === 'tc-fill' ? 'tc-fill' : null;"),
  'the fill flag reaches the card element, where the stretch rule reads it');
assert.equal(src.split("bodyClass: 'tc-fill'").length - 1, 2,
  'exactly the trend card and the heatmap card fill their row');
assert.match(src, /\.tc-series\{flex:1 1 0/, 'the two series split the trend card height');
assert.match(src, /\.tc-series-lg\{flex:1\.4 1 0/, 'tokens keep the taller share of the trend card');
assert.match(src, /height: Math\.max\(2, Math\.round\(value \/ max \* 100\)\) \+ '%'/,
  'bar heights are percentages of the plot');
assert.ok(src.includes("'data-empty': value > 0 ? undefined : 'true'"),
  'a day that billed nothing keeps a baseline stub instead of vanishing');
assert.ok(!src.includes("const labelled = week.length <= 10"), 'labels no longer switch the card layout');
assert.ok(src.includes('tc-chart-axis') && src.includes("data-dense"), 'a dense range moves its dates to the axis');
// Axis labels are chosen, not stepped blindly: a 30-day stride landing on slot
// 28 would print「11-26」next to「11-27」in the same 12px.
assert.ok(src.includes('function axisMarks(length, step)'),
  'one helper decides which axis slots get a printed label');
assert.ok(src.includes('if (length <= 10) {'), 'a short strip names every slot');
assert.ok(src.includes('if (last - previous >= Math.max(2, Math.ceil(step / 2))) marks.add(last);'),
  'the last slot is dropped when its label would touch the one before it');
assert.ok(/function WeekBars\(/.test(src) && /function WeekAxis\(/.test(src), 'one bar plot and one axis builder');
// Heat cells are stretch tracks: the grid owns the size, every cell is a block
// of it, so 7 cells fill a 400px card and the month range is a full calendar.
assert.ok(!src.includes("data-span='30'") && !src.includes('--tc-heat-cell'), 'the 30-day grid no longer resizes cells');
assert.ok(!src.includes('--tc-heat-size'), 'no fixed 14px cell size: the cell is a percentage of the card');
assert.match(src, /\.tc-heat\{[^}]*grid-auto-columns:minmax\(0,1fr\)/,
  'heat columns are equal stretch tracks');
assert.match(src, /\.tc-heat\{[^}]*grid-template-rows:minmax\(0,1fr\)/,
  'the strip is one full-height row of blocks');
assert.match(src, /\.tc-heat i\{[^}]*width:100%;height:100%/, 'a cell fills its track');
assert.ok(src.includes('tc-heat-body') && src.includes('function HeatAxis('),
  'the strip sits in a body with the clock axis under it');
assert.ok(/@container \(max-width:150px\)/.test(src), 'a sub-pixel bar drops its own label');
assert.ok(src.includes("t('heatPeak'") && src.includes("t('heatQuiet'"),
  'the heatmap foot names the range peak, or says there was none');
// Hourly cells only exist on the newest two days of the Host projection, so the
// browser has to merge them across sessions and admit when they are missing.
assert.ok(src.includes('entry.hourRequests[hour] = safeCount(entry.hourRequests[hour]) + safeCount(value)'),
  'hourly cells are summed across sessions');
assert.ok(src.includes("const heatPending = heatUnit === 'hour' && heatEntry?.hasHourRequests !== true"),
  'a Host without hourly cells is reported, not drawn as 24 zeros');
assert.ok(src.includes('&& safeCount(heatEntry?.requests) > 0'),
  'only a day that really billed something is blamed on the Host');
// The strip reads request density, not tokens: the trend card beside it already
// draws tokens, and two cards drawing one number is one card drawn twice.
assert.ok(src.includes("const value = safeCount(hourRequests[hour])"),
  'hour cells hold request counts');
assert.ok(src.includes('requestsByDay.get(key)'), 'day cells hold request counts');
assert.ok(!src.includes("title: key + ' · ' + fmtInt(value) + ' tok · '"),
  'the day cells no longer repeat the trend card\'s token figure');
for (const key of ['heatPerHour', 'heatPerDay', 'heatRequests', 'heatPending', 'heatPeak', 'heatQuiet']) {
  assert.equal(src.split(`${key}:`).length - 1, 2, `${key} must exist in both dictionaries`);
}

// The trend card is driven by the same range as the KPI row above it, and says
// which range that is instead of a stale「近 7 日」title.
assert.ok(!src.includes("activityTitle: '近 7 日用量'"),
  'the trend card title no longer claims a fixed seven days');
assert.match(src, /h\(WeekChartCard, \{ t, pricing, slots: trendSlots, currency, label: t\(preset\.label\), unit: heatUnit \}\)/,
  'the trend card names the selected range and the unit it is drawn at');
assert.ok(src.includes("const trendSlots = heatUnit === 'hour'"),
  '今天 gives the trend card the same 24 hourly slots as the heat strip beside it');
assert.ok(src.includes("[data-single='true']"),
  '今天 draws one series and lets it take the whole card');
