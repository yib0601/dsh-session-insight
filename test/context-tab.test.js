/** Surface contract tests for the context chunk — no DSH runtime needed. Run: node test/context-tab.test.js */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../client.context.js', import.meta.url), 'utf8');

// One session tab only: the Agent family is a card inside the Context tab, so no
// second `conversation.view` registration may come back.
assert.ok(!src.includes("'tc-fleet'"), 'no separate fleet tab id');
assert.ok(!src.includes("label: () => t('fleetTab')"), 'no separate fleet tab label');

// The family card is what the Context tab renders in place of the child-only list.
assert.ok(src.includes('function familyRows('), 'family row builder exists');
assert.ok(
  /h\(AgentNetworkCard, \{\s*t, pricing, tier, currency,\s*sessions:/.test(src),
  'AgentNetworkCard receives pricing, tier and currency',
);
assert.ok(src.includes("t('fleetSelf')") && src.includes("t('fleetParent')") && src.includes("t('fleetChild')"),
  'family roles are labelled');

// Locale hygiene: keys the aggregated card uses stay, the page-only keys are gone.
for (const key of ['fleetCost', 'fleetSelf', 'fleetParent', 'fleetChild', 'fleetTaskNote']) {
  assert.equal(src.split(`${key}:`).length - 1, 2, `${key} must exist in both dictionaries`);
}
for (const key of ['fleetTab', 'fleetTitle', 'fleetMembers', 'fleetRunning', 'fleetChildren',
  'fleetTokens', 'fleetNetwork', 'fleetTimeline', 'fleetEvents', 'fleetEmpty', 'fleetNoEvents']) {
  assert.ok(!src.includes(`${key}:`), `${key} is unused after the merge`);
}

// ── context items card (v1.11) ────────────────────────────────────────────────
// The card is mounted in both Context surfaces (session tab + `/context` modal)
// and fed by the Host's `tcSurface` projection; it must never be re-derived in
// the browser, because the Host prices with the same estimator DSH uses.
assert.equal(src.split("useOptional(useProjection, 'tcSurface')").length - 1, 1,
  'the session tab reads tcSurface from the projection');
assert.equal(src.split("useOptional(props.useProjection, 'tcSurface')").length - 1, 1,
  'the /context modal reads tcSurface too');
assert.equal(src.split('h(SurfaceCard, { t, surface })').length - 1, 2,
  'both surfaces mount the card exactly once');
assert.ok(!src.includes("from '@deepseek-ai/dsh-token-meter"),
  'the browser chunk never imports the Host estimator');
assert.ok(!/estimateSystemMessage\(/.test(src) && !/systemSectionsOf\(/.test(src),
  'pricing and sectioning live on the Host, not in the chunk');

// Locale hygiene for every new key: both dictionaries, one each.
for (const key of ['surfaceTitle', 'surfacePending', 'surfaceSystem', 'surfaceSystemEmpty',
  'surfaceTools', 'surfaceToolsEmpty', 'surfaceKinds', 'surfaceTop', 'surfaceTopEmpty',
  'surfaceKindUser', 'surfaceKindAssistant', 'surfaceKindReasoning',
  'surfaceKindCall', 'surfaceKindResult', 'surfaceKindDeveloper', 'surfaceKindOther',
  'surfaceSim', 'surfaceApprox', 'surfaceSearch', 'surfaceSortTokens', 'surfaceSortName',
  'surfaceCompose', 'surfaceOfContext', 'surfaceOfBucket', 'surfaceUnitChars',
  'surfaceUnitSections', 'surfaceUnitTools', 'surfaceUnitItems',
  'surfaceColName', 'surfaceColTokens', 'surfaceColShare']) {
  assert.equal(src.split(`${key}:`).length - 1, 2, `${key} must exist in both dictionaries`);
  // Kind labels are reached through the `kindLabels` map, so a bare string
  // literal counts as a use alongside a direct `t('…')` call.
  assert.ok(src.includes(`t('${key}')`) || src.includes(`'${key}'`), `${key} must be used`);
}

// The card must let the reader read the item, not just its size: every row is
// an expandable button whose body is the item's own text, and the body is
// searched along with the label so "where does it say X" works.
assert.ok(src.includes('tc-item-head'), 'item rows are expandable buttons');
assert.ok(/'aria-expanded': expanded/.test(src), 'rows expose their open state');
assert.ok(src.includes('tc-item-text') && src.includes('tc-item-body'),
  'the expanded row renders the item body');
assert.ok(/\.tc-item-text\{/.test(src), 'the body gets its own monospace, scrollable style');
for (const key of ['surfaceTapHint', 'surfaceBodyEmpty', 'surfaceBodyTruncated']) {
  assert.equal(src.split(`${key}:`).length - 1, 2, `${key} must exist in both dictionaries`);
}
// Searching covers the body, not only the label.
assert.ok(/hit\(row, row\.text, row\.hint, row\.body\)/.test(src),
  'the filter matches the body text too');
// All three tabs render the expandable rows, so no tab silently loses the body.
assert.equal((src.match(/renderRows\((toolList|sectionRows|topRows)/g) || []).length, 3,
  'every tab renders expandable rows');
// The system tab is the default: "what does the prompt say" is the question the
// card exists to answer.
assert.ok(/React\.useState\('system'\)/.test(src), 'the system-prompt tab opens by default');

// ── visual hierarchy (v1.12) ─────────────────────────────────────────────────
// Four levels, each answering a different question, in reading order:
// whole window → which bucket → the bucket's own scale → the item.
assert.ok(src.includes("className: 'tc-compose'") && /tc-compose\{/.test(src.replace(/\n/g, '')),
  'level 1: one band for the whole window');
assert.ok(src.includes("className: 'tc-tabbar'") && src.includes("className: 'tc-tab'"),
  'level 2: the bucket selector is its own tab bar');
assert.ok(src.includes("className: 'tc-subbar'"), 'level 3: the current bucket shows its own total');
assert.ok(src.includes("className: 'tc-item-cols'"),
  'level 4: labelled columns, so the right-hand numbers are not anonymous');
// Each row carries both a relative magnitude (bar vs the biggest row) and an
// absolute share (of the bucket), computed from the bucket total, not the row max.
assert.ok(src.includes("className: 'tc-item-share'") && /pct\(row\.value, tabTotal\)/.test(src),
  'each row states its share of the bucket');
assert.ok(/width: pct\(row\.value, rows\[0\]\?\.value \|\| 1\)/.test(src),
  'each row bar is relative to the biggest row');
// The lead row keeps full-strength treatment so the list has a head.
assert.ok(/data-lead/.test(src) && /\.tc-item\[data-lead='true'\]/.test(src),
  'the largest row is visually the lead');
// A hint column answers "what is in it" without opening the row.
assert.ok(src.includes("className: 'tc-item-hint'") && /function hintOf\(text, label\)/.test(src),
  'rows carry a normalized one-line gist');
assert.ok(/raw\.replace\(HINT_RULES/.test(src), 'the gist strips the section banner decoration');
// Narrow is a container fact: the same card is full-width in the tab and ~380px
// in the right sidebar, so degradation must come from container queries.
assert.ok(/container-type:\s*inline-size/.test(src), 'the card body is a size container');
assert.ok(/@container \(max-width:460px\)/.test(src) && /@container \(max-width:820px\)/.test(src),
  'narrow layouts drop the gist, then the bar');
// The two summary blocks must not both claim to be "the window": kinds is the
// message bucket's own breakdown and only shows on that tab.
assert.ok(/tab !== 'top'/.test(src), 'message-kind split belongs to the messages tab');

// ── card rows fill edge to edge ──────────────────────────────────────────────
// A 12-column grid leaves a hole whenever a row's spans do not add up to 12: a
// lone col-4 after a card that rendered nothing, or col-4 + col-4 with nothing
// after it. Rows are flex instead, the span is the grow weight, and the leftover
// width of a short row goes back to the cards in it.
assert.match(src, /\.tc-grid\{display:flex;flex-wrap:wrap/, 'card rows are flex, not a 12-column grid');
assert.ok(!src.includes('grid-column:span'), 'no grid-column spans left behind');
for (const span of ['3', '4', '6', '8', '9', '12']) {
  assert.ok(src.includes(`.tc-col-${span}{flex:${span} 1 `), `col-${span} keeps its span as a flex weight`);
}
assert.match(src, /@media \(max-width:820px\)\{\.tc-grid>\*\{flex-basis:100%/,
  'phones drop to one card per row by basis, not by a grid span override');

console.log('ok — the Context tab aggregates the Agent family card; no fleet tab');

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
assert.equal(src.split("id: 'tc-models', order: 31, label: () => t('modelsNav')").length - 1, 2,
  'the catalog page and its nav icon share one id');

// Locale hygiene: every catalog key exists in both dictionaries.
for (const key of ['modelsNav', 'modelsTitle', 'modelsIntro', 'modelsCount', 'modelsSyncedJustNow',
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
