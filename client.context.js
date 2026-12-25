/**
 * dsh-session-insight — context-insight surfaces (lazy sibling chunk).
 *
 * Supersedes dsh-context: the same surfaces, rebuilt on DSH's own built-in
 * projections plus our official-price cost engine — a `/context` command with a
 * centered modal, a session Context tab, a right-sidebar Context tab, a
 * cross-session dashboard opened from the sidebar foot, and its own settings
 * page for the cost preferences. Internal ids stay `tc*` so they never collide
 * with a co-installed plugin of similar name.
 *
 * Visual system: every surface uses the host's own semantic tokens (`--dsw-*`):
 * label-primary/secondary/tertiary for type, card-fill / settings-card-fill for
 * surfaces, chart-* and state-* for data colour. Nothing here hardcodes a hex
 * colour, so light and dark themes both read correctly.
 *
 * Sections: §1 locale · §2 stores/helpers · §3 primitives · §4 cards · §5 views
 * · §6 composition.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-session-insight',
  chunk: 'client.context.js',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;

    const NS = 'tcContext';
    /** Rows / cards rendered per page; "show more" grows by one page. */
    const PAGE_SIZE = 60;

    // ── §1 locale ────────────────────────────────────────────────────────────
    const LOCALE = {
      zh: {
        entry: '用量总览', dashboard: '用量总览',
        close: '关闭', loading: '读取中…',
        kpiSessions: '会话', kpiSessionsSub: '共 {total} 个会话', kpiTokens: '计费 tokens', kpiCost: '估算费用', kpiCache: '缓存命中',
        steps: '步骤', requests: '请求',
        used: '已用', free: '空闲', window: '上下文窗口',
        tools: '工具定义',
        input: '输入（未缓存）', cacheRead: '缓存命中', cacheWrite: '缓存写入', output: '输出',
        modelRequests: '请求',
        activityTitle: '用量趋势', noSessions: '暂无会话数据', openSession: '打开会话',
        answers: '助手消息',
        rangeToday: '今天', range7: '近 7 天', range30: '近 30 天',
        tallyTools: '工具调用排行', tallyPrograms: '命令程序排行', tallySkills: '技能加载',
        tallyEmpty: '所选时间范围内没有记录', tallyPending: '统计字段要等 DSH 重启后由 Host 折叠出来',
        browserShown: '显示 {shown} / {total}',
        browserMore: '显示更多（还有 {remaining} 条）',
        heatTitle: '活跃热力图', heatLess: '少', heatMore: '多', heatRequests: '请求数',
        heatPerHour: '按小时', heatPerDay: '按天', heatPending: '逐小时数据要等 DSH 重启后由 Host 折叠出来',
        heatPeak: '峰值 {day} · {value}', heatQuiet: '所选范围内没有请求',
        boardTitle: '跨会话模型花费', boardEmpty: '暂无模型用量',
        sessionSearch: '搜索会话', sessionSortCost: '按费用', sessionSortTokens: '按 Tokens', sessionSortRecent: '按最近',
        sessionsTitle: '会话',
        nav: '费用与模型', sectionIntro: '上半页是只作用于本浏览器的费用偏好（逐轮徽章、底部累计、金额币种、DeepSeek 计费时段与会话预算），下半页是自建网关的模型清单——两者本来就是同一件事：这个会话在花谁的钱、用哪个模型。',
        groupDisplay: '显示', groupPricing: '计价', groupBudget: '预算',
        prefBadge: '显示每轮费用徽章', prefBadgeDesc: '在每条回复底部显示该轮消耗金额',
        prefPill: '显示底部会话累计', prefPillDesc: '在输入框下方状态栏显示本会话累计消费',
        prefTier: 'DeepSeek 计费时段', prefTierDesc: 'DeepSeek 官方价分高峰与空闲两档，空闲为高峰半价',
        prefTierAuto: '自动（按北京时间）', prefTierPeak: '按高峰', prefTierOffPeak: '按空闲',
        prefCurrency: '金额币种', prefCurrencyDesc: 'DeepSeek 用官方人民币价；只发布美元价的厂商按汇率折算',
        prefCurrencyCny: '人民币', prefCurrencyUsd: '美元',
        prefBudget: '会话预算', prefBudgetDesc: '设成 0 表示不设上限；设置后底部累计显示「花费 / 预算」，超出转红',
        prefBudgetClear: '清除',
        prefResetTitle: '重置偏好', prefResetDesc: '把上面各项恢复为默认值。',
        prefReset: '恢复默认',
        modelsTitle: '模型目录',
        modelsIntro: '清单来自网关的 /v1/models：先显示上一次的清单，再在后台静默核对，变了才写回配置。',
        modelsCount: '{n} 个模型',
        modelsSyncedJustNow: '刚刚同步',
        modelsSyncedAgo: '{age}前同步',
        modelsNeverSynced: '尚未同步，正在后台核对',
        modelsAgeMinutes: '{n} 分钟',
        modelsAgeHours: '{n} 小时',
        modelsAgeDays: '{n} 天',
        modelsRefreshing: '后台更新中…',
        modelsFailed: '更新失败：{reason}（仍显示上次的清单）',
        modelsSyncNow: '立即同步',
        modelsSyncBusy: '同步中…',
        modelsAdded: '新增',
        modelsEmpty: '还没有模型清单；网关可达时下一次核对会填上。',
        modelsNoRoute: '当前 profile 里没有可同步的网关路由',
        modelsCapImage: '图片',
        modelsReasoning: '思考',
        modelsWindow: '窗口',
        modelsOutput: '输出',
        modelsChip: '模型 {n} · {age}',
        modelsChipBusy: '模型 · 同步中',
        modelsChipFailed: '模型 · 读取失败',
        modelsChipTitle: '点击立即核对网关',
        modelsHint: '「新增」= 这次核对新带回来的模型；能力取自网关声明。',
        modelsToastSynced: '已核对，共 {n} 个模型',
        modelsToastAdded: '已核对，共 {n} 个模型（新增 {added}）',
        modelsToastFailed: '核对失败（仍显示上次的清单）',
        modelsIntervalTitle: '兜底同步间隔',
        modelsIntervalDesc: '没人看模型时，后台每隔多久核对一次（秒）。填 {zero} 关闭；范围 {min}–{max}。',
        modelsIntervalUnit: '秒',
        modelsIntervalSaved: '已生效：每 {value}核对一次',
        modelsIntervalOff: '已生效：不再兜底轮询，只在查看模型时核对',
        modelsIntervalEnv: '当前由环境变量 DSH_SESSION_INSIGHT_MODEL_SYNC_MS 指定（{value}），这里改不动它',
        modelsIntervalHint: '回车或失焦即保存，写入 models.syncIntervalSec，不重启。',
        modelsIntervalInvalid: '请填 {min}–{max} 的整数秒，或填 {zero} 关闭',
        quotaTitle: '订阅额度', quotaTileOf: '{source} 额度',
        quotaSourceDeepseek: 'DeepSeek', quotaSourceOpencode: 'OpenCode Go',
        quotaSourceWorkbuddy: 'WorkBuddy',
        quotaSourceMinimax: 'MiniMax',
        quotaCreditsLine: '积分剩 {remain} / {total}',
        quotaWinRolling: '5h', quotaWinWeekly: '周', quotaWinMonthly: '月',
        quotaWinRollingLong: '5 小时', quotaWinWeeklyLong: '本周', quotaWinMonthlyLong: '本月',
        quotaWindowLine: '{label}：已用 {percent}%，{reset}',
        quotaLeftSuffix: '（{left}）',
        quotaWindowResets: '{time} 重置', quotaWindowResetUnknown: '重置时间未知',
        quotaCycleLine: '订阅周期 {time} 结束（{left}）',
        quotaRemainDays: '剩 {n} 天', quotaRemainHours: '剩 {n} 小时', quotaRemainMinutes: '剩 {n} 分',
        quotaDaysShort: '{n}天', quotaHoursShort: '{n}时', quotaExpiredShort: '过期',
        quotaExpired: '已到期', quotaCycleHint: '天数取月度额度窗口的重置时间：该窗口重置即订阅周期结束',
        quotaTotal: '当前余额 {amount}', quotaSplit: '充值 {toppedUp} · 赠送 {granted}',
        quotaUnavailable: '余额不足，无法发起新任务',
        quotaUpdated: '{time} 更新', quotaLoading: '读取中…', quotaFailed: '额度不可用',
        quotaUnconfigured: '未配置密钥', quotaEmpty: '零余额', quotaRefresh: '点按刷新额度',
        quotaStale: '显示的是上次成功读数，正在后台重试', quotaCached: '缓存读数',
        quotaNoSource: '此供应商无额度可查',
        quotaNoSourceHint: '当前路由是自建网关：它按上游密钥分别计费，网关本身不设配额，所以没有可显示的额度或到期时间',
      },
      en: {
        entry: 'Usage overview', dashboard: 'Usage overview',
        close: 'Close', loading: 'Loading…',
        kpiSessions: 'Sessions', kpiSessionsSub: '{total} sessions in total', kpiTokens: 'Billed tokens', kpiCost: 'Estimated cost', kpiCache: 'Cache hit',
        steps: 'Steps', requests: 'Requests',
        used: 'Used', free: 'Free', window: 'Context window',
        tools: 'Tool schemas',
        input: 'Input (uncached)', cacheRead: 'Cache hit', cacheWrite: 'Cache write', output: 'Output',
        modelRequests: 'requests',
        activityTitle: 'Usage trend', noSessions: 'No session data', openSession: 'Open session',
        answers: 'Assistant msgs',
        rangeToday: 'Today', range7: 'Last 7 days', range30: 'Last 30 days',
        tallyTools: 'Tool calls', tallyPrograms: 'Commands by program', tallySkills: 'Skill loads',
        tallyEmpty: 'Nothing in this range', tallyPending: 'Tallies need a DSH restart to be folded by the Host',
        browserShown: '{shown} of {total}',
        browserMore: 'Show more ({remaining} left)',
        heatTitle: 'Activity heatmap', heatLess: 'less', heatMore: 'more', heatRequests: 'requests',
        heatPerHour: 'by hour', heatPerDay: 'by day', heatPending: 'Hourly cells arrive once DSH restarts and the Host folds them',
        heatPeak: 'Peak {day} · {value}', heatQuiet: 'No requests in this range',
        boardTitle: 'Cost by model (all sessions)', boardEmpty: 'No model usage yet',
        sessionSearch: 'Search sessions', sessionSortCost: 'Cost', sessionSortTokens: 'Tokens', sessionSortRecent: 'Recent',
        sessionsTitle: 'Sessions',
        nav: 'Cost & models', sectionIntro: 'The upper half holds this browser\'s cost preferences (per-turn badges, the session total, display currency, DeepSeek billing tiers, the session budget); the lower half holds the self-hosted gateway\'s model list. Both answer one question about this session: whose money it spends, and on which model.',
        groupDisplay: 'Display', groupPricing: 'Pricing', groupBudget: 'Budget',
        prefBadge: 'Show the per-turn cost badge', prefBadgeDesc: 'Show the cost of each turn under its last message',
        prefPill: 'Show the session total', prefPillDesc: 'Show the accumulated session cost in the composer status bar',
        prefTier: 'DeepSeek rate tier', prefTierDesc: 'DeepSeek list price has peak and off-peak tiers; off-peak is half price',
        prefTierAuto: 'Automatic (Beijing time)', prefTierPeak: 'Peak only', prefTierOffPeak: 'Off-peak only',
        prefCurrency: 'Currency', prefCurrencyDesc: 'DeepSeek uses its official CNY price; USD-only vendors are converted at the configured rate',
        prefCurrencyCny: 'CNY', prefCurrencyUsd: 'USD',
        prefBudget: 'Session budget', prefBudgetDesc: 'Zero means no cap; with a cap the session total reads “spent / cap” and turns red past it',
        prefBudgetClear: 'Clear',
        prefResetTitle: 'Reset preferences', prefResetDesc: 'Restore every setting above to its default.',
        prefReset: 'Reset to defaults',
        modelsTitle: 'Model catalog',
        modelsIntro: 'The list comes from the gateway\'s /v1/models: paint the last list, then revalidate quietly in the background and write back only what changed.',
        modelsCount: '{n} models',
        modelsSyncedJustNow: 'synced just now',
        modelsSyncedAgo: 'synced {age} ago',
        modelsNeverSynced: 'not synced yet; checking in the background',
        modelsAgeMinutes: '{n} min',
        modelsAgeHours: '{n} h',
        modelsAgeDays: '{n} d',
        modelsRefreshing: 'Updating in the background…',
        modelsFailed: 'Update failed: {reason} (still showing the last list)',
        modelsSyncNow: 'Check now',
        modelsSyncBusy: 'Checking…',
        modelsToastSynced: 'Checked: {n} models',
        modelsToastAdded: 'Checked: {n} models ({added} new)',
        modelsToastFailed: 'Check failed (still showing the last list)',
        modelsAdded: 'new',
        modelsEmpty: 'No model list yet; the next check fills it in once the gateway answers.',
        modelsNoRoute: 'This profile has no gateway route to sync',
        modelsCapImage: 'image',
        modelsReasoning: 'thinking',
        modelsWindow: 'window',
        modelsOutput: 'out',
        modelsChip: 'models {n} · {age}',
        modelsChipBusy: 'models · syncing',
        modelsChipFailed: 'models · read failed',
        modelsChipTitle: 'Click to check the gateway now',
        modelsHint: '“new” = models this check just brought back; capabilities come from the gateway\'s own declaration.',
        modelsIntervalTitle: 'Background check interval',
        modelsIntervalDesc: 'How often the background loop checks the gateway, in seconds, when nobody is looking. Enter {zero} to turn it off; {min}–{max} otherwise.',
        modelsIntervalUnit: 's',
        modelsIntervalSaved: 'Active: checks every {value}',
        modelsIntervalOff: 'Active: no background polling — checks only when the catalog is opened',
        modelsIntervalEnv: 'Currently set by the environment variable DSH_SESSION_INSIGHT_MODEL_SYNC_MS ({value}); this field cannot change it',
        modelsIntervalHint: 'Saves on Enter or blur into models.syncIntervalSec; no restart.',
        modelsIntervalInvalid: 'Enter a whole number of seconds between {min} and {max}, or {zero} to turn it off',
        quotaTitle: 'Subscription quota', quotaTileOf: '{source} quota',
        quotaSourceDeepseek: 'DeepSeek', quotaSourceOpencode: 'OpenCode Go',
        quotaSourceWorkbuddy: 'WorkBuddy',
        quotaSourceMinimax: 'MiniMax',
        quotaCreditsLine: 'credits {remain} / {total} left',
        quotaWinRolling: '5h', quotaWinWeekly: 'wk', quotaWinMonthly: 'mo',
        quotaWinRollingLong: 'Rolling 5h', quotaWinWeeklyLong: 'This week', quotaWinMonthlyLong: 'This month',
        quotaWindowLine: '{label}: {percent}% used · {reset}',
        quotaLeftSuffix: ' ({left})',
        quotaWindowResets: 'resets {time}', quotaWindowResetUnknown: 'reset time unknown',
        quotaCycleLine: 'Billing period ends {time} ({left})',
        quotaRemainDays: '{n}d left', quotaRemainHours: '{n}h left', quotaRemainMinutes: '{n}m left',
        quotaDaysShort: '{n}d', quotaHoursShort: '{n}h', quotaExpiredShort: 'out',
        quotaExpired: 'expired', quotaCycleHint: 'Days left use the monthly window\'s reset as the period end',
        quotaTotal: 'Balance {amount}', quotaSplit: 'top-up {toppedUp} · bonus {granted}',
        quotaUnavailable: 'No balance left for a new task',
        quotaUpdated: 'updated {time}', quotaLoading: 'Loading…', quotaFailed: 'Balance unavailable',
        quotaUnconfigured: 'No provider key', quotaEmpty: 'Zero balance', quotaRefresh: 'Tap to refresh the balance',
        quotaStale: 'Showing the last good reading; retrying in the background', quotaCached: 'cached reading',
        quotaNoSource: 'This provider has no quota to read',
        quotaNoSourceHint: 'The current route is your own gateway: it bills per upstream key and sets no allowance of its own, so there is no quota or expiry to show',
      },
    };

    // ── §2 stores and helpers ───────────────────────────────────────────────
    function createFlagStore() {
      let value = false;
      const listeners = new Set();
      return {
        getSnapshot: () => value,
        subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
        set(next) {
          if (next === value) return;
          value = next;
          for (const fn of listeners) fn();
        },
      };
    }


    const STYLES = `
/* ── surface ─────────────────────────────────────────────────────────────── */
.tc-surface{font-size:13px;line-height:1.55;color:var(--dsw-alias-label-secondary);
  --tc-radius:var(--dsw-radius-md);--tc-radius-sm:var(--dsw-radius-sm)}
.tc-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0 0 12px}
.tc-head h2{margin:0;font-size:15px;font-weight:600;line-height:22px;color:var(--dsw-alias-label-primary)}
/* Rows must never end in a hole. A 12-column grid leaves one whenever a row's
   spans do not add up to 12 (a lone col-4 after a null card, or col-4 + col-4
   followed by nothing), so the row is laid out as flex instead: the basis
   encodes the span, the grow factor hands the leftover width of a short row
   back to the cards in it, and a row that is alone takes the full width. */
.tc-grid{display:flex;flex-wrap:wrap;align-items:stretch;gap:12px}
.tc-grid>*{min-width:0}
.tc-col-4{flex:4 1 calc(33.3333% - 8.5px)}
.tc-col-6{flex:6 1 calc(50% - 6.5px)}
@media (max-width:1180px){.tc-col-4{flex-basis:calc(50% - 6.5px)}}
@media (max-width:820px){.tc-grid>*{flex-basis:100% !important}}
/* ── cards ───────────────────────────────────────────────────────────────── */
.tc-card{box-sizing:border-box;min-width:0;display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;
  border:1px solid var(--dsw-alias-border-l1);border-radius:var(--tc-radius);background:var(--dsw-alias-card-fill);
  box-shadow:var(--dsw-elevation-panel)}
.tc-card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:20px}
.tc-card-head h3{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}
.tc-card-meta{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap}
.tc-card-body{display:flex;flex-direction:column;gap:10px;min-width:0;container-type:inline-size}
.tc-empty{display:flex;align-items:center;gap:8px;margin:0;padding:14px 0;font-size:12px;color:var(--dsw-alias-label-tertiary)}
.tc-note{margin:0;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
/* ── KPI tiles ───────────────────────────────────────────────────────────── */
.tc-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:12px}
.tc-tile{box-sizing:border-box;display:flex;flex-direction:column;gap:2px;padding:11px 13px 12px;
  border:1px solid var(--dsw-alias-border-l1);border-radius:var(--tc-radius);background:var(--dsw-alias-card-fill)}
.tc-tile-top{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--dsw-alias-label-tertiary)}
.tc-tile-top svg{width:12px;height:12px;flex:none;opacity:.85}
.tc-tile b{font-size:21px;line-height:26px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);letter-spacing:-.01em}
.tc-tile-sub{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-tile[data-tone='cost'] b{color:var(--dsw-alias-state-business-primary)}
.tc-tile[data-tone='warn'] b{color:var(--dsw-alias-state-warn-primary)}
/* ── data rows / legends ─────────────────────────────────────────────────── */
.tc-rows{display:flex;flex-direction:column;gap:7px;margin:0;padding:0;min-width:0}
.tc-row2{display:grid;grid-template-columns:minmax(72px,1fr) minmax(48px,.9fr) auto;align-items:center;gap:10px;
  font-size:12px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);min-width:0}
.tc-row2>span:first-child{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-row2>span:last-child{text-align:right;color:var(--dsw-alias-label-primary);white-space:nowrap}
.tc-dot{width:7px;height:7px;border-radius:2px;flex:none}
.tc-mini{position:relative;height:5px;border-radius:3px;overflow:hidden;background:var(--dsw-alias-bg-layer-2)}
.tc-mini i{display:block;height:100%;border-radius:3px}
/* ── stacked bar ─────────────────────────────────────────────────────────── */
.tc-legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-legend span{display:inline-flex;align-items:center;gap:5px}
.tc-legend b{font-weight:500;color:var(--dsw-alias-label-secondary)}
/* ── charts ──────────────────────────────────────────────────────────────── */
/* The plot takes whatever height the card hands it (a stretched row, a filled
   card) and a bar is a percentage of it, so both series grow into the space
   instead of stacking two short plots on a block of empty card. A quiet day
   keeps a faint stub on the baseline instead of vanishing: a week with one
   busy day then reads as a week, not as one lonely bar. */
.tc-chart{display:flex;align-items:flex-end;gap:4px;height:5.4em;margin-top:2px}
.tc-chart .col{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;
  align-items:center;gap:3px;height:100%}
.tc-chart .col i{display:block;width:min(100%,40px);border-radius:3px 3px 1px 1px;
  background:var(--dsw-alias-state-business-primary);opacity:.9}
.tc-chart .col i[data-empty='true']{height:2px;border-radius:1px;background:var(--dsw-alias-border-l2);opacity:1}
.tc-chart .col:hover i{opacity:1}
.tc-chart .col:hover i[data-empty='true']{background:var(--dsw-alias-label-tertiary)}
.tc-chart .col strong{font-size:9px;line-height:12px;font-weight:600;
  color:var(--dsw-alias-label-secondary);white-space:nowrap;font-variant-numeric:tabular-nums}
/* Bars beyond ten have a few pixels each: the figure has to shrink or it
   overlaps its neighbour, and it drops out entirely under 150px. */
.tc-chart[data-dense='true'] .col i{width:100%;max-width:22px}
.tc-chart[data-dense='true'] .col strong{font-size:8px;letter-spacing:-.02em}
.tc-chart[data-dense='true'] .col{container-type:inline-size}
@container (max-width:150px){.tc-chart[data-dense='true'] .col strong{visibility:hidden}}
.tc-chart-axis{display:flex;gap:4px;margin-top:2px;font-size:9px;line-height:11px;
  color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-chart-axis span{flex:1;min-width:0;text-align:center;white-space:nowrap;overflow:hidden}
.tc-chart-axis span.off{visibility:hidden}
.tc-chart-axis[data-dense='true'] span{font-size:8px}
.tc-block{display:flex;flex-direction:column;gap:2px;min-width:0}
.tc-block-head{display:flex;align-items:center;justify-content:space-between;gap:10px;
  font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-block-head b{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
/* A card body that fills its card: the row's cards are stretched to one height
   by the grid, so the taller card sets the height and the shorter one shares it
   out instead of leaving a band of empty card under its content. */
.tc-card-body.tc-fill{flex:1 1 auto;min-height:0}
/* …but stretching is opt-in. In the dashboard one row holds a 60-card session
   list next to a ten-row model board: stretching both turned the board into a
   2700px card with a short list of models at the top and 2600px of background.
   A card that does not ask for the row height keeps its own. */
.tc-overlay .tc-grid > .tc-card:not(.tc-fill){align-self:flex-start}
.tc-trend{flex:1 1 auto;display:flex;flex-direction:column;gap:8px;min-height:0}
.tc-series{flex:1 1 0;display:flex;flex-direction:column;gap:2px;min-height:0}
.tc-series-lg{flex:1.4 1 0}
/* 今天 draws one series: it takes the whole card instead of leaving the short
   half of the split empty until the cost series appears on a wider range. */
.tc-trend[data-single='true'] .tc-series-lg{flex:1 1 auto}
.tc-series .tc-chart{flex:1 1 auto;height:auto;min-height:40px}
/* ── heatmap ─────────────────────────────────────────────────────────────── */
/* A heat strip, never a small calendar in a big card: one row of stretch
   columns that fills the card, so 7 days are seven tall blocks and a month is
   thirty thin ones. The old 14px squares were handbag-sized in a 400px card and
   left four fifths of it as background; a 7×5 square calendar could not fill a
   405×120 box either without turning every cell into a 76×15 flap. */
.tc-heat-body{flex:1 1 auto;display:flex;flex-direction:column;gap:8px;min-width:0;min-height:0}
.tc-heat{flex:1 1 auto;min-height:110px;display:grid;
  --tc-heat-gap:3px;
  grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);
  grid-template-rows:minmax(0,1fr);gap:var(--tc-heat-gap);margin:0}
.tc-heat i{display:block;width:100%;height:100%;border-radius:3px;background:var(--dsw-alias-bg-layer-2)}
.tc-heat-axis{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);
  gap:var(--tc-heat-gap,3px);margin:0;font-size:9px;line-height:11px;text-align:center;
  color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-heat-axis span{white-space:nowrap;overflow:hidden}
.tc-heat-axis span.off{visibility:hidden}
/* The foot carries the reading the blocks cannot: where the range peaked, and
   what the shade scale means. */
.tc-heat-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;
  flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-heat-peak b{color:var(--dsw-alias-label-secondary);font-weight:600}
.tc-heat-legend{flex:0 1 auto;justify-content:flex-end;margin-top:0}
/* ── lists ───────────────────────────────────────────────────────────────── */
.tc-chip{display:inline-flex;align-items:center;gap:4px;padding:0 6px;height:18px;border-radius:var(--dsw-radius-xs);
  background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap}
.tc-chip[data-tone='read']{color:var(--dsw-alias-state-business-primary);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent)}
.tc-chip[data-tone='write']{color:var(--dsw-alias-state-warn-primary);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 14%,transparent)}
.tc-chip[data-tone='ok']{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent)}
/* ── controls ────────────────────────────────────────────────────────────── */
.tc-btn{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--tc-radius-sm);
  background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;padding:4px 10px;cursor:pointer}
.tc-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.tc-btn:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.tc-btn[data-active='true']{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}
/* Sidebar foot: a two-row card — entry + countdown, then one gauge per window. */
.tc-entry{box-sizing:border-box;width:100%;display:flex;flex-direction:column;align-items:stretch;gap:7px;
  padding:8px 10px 9px;border-radius:var(--tc-radius-sm);border:1px solid transparent;background:transparent;
  font:inherit;text-align:left;line-height:1.3}
.tc-entry:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tc-entry[aria-expanded='true']{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l1)}
.tc-entry-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
.tc-entry-label{font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-entry-remain{flex:none;padding:0 6px;height:16px;display:inline-flex;align-items:center;border-radius:9px;
  font-size:10px;font-weight:600;letter-spacing:.01em;font-variant-numeric:tabular-nums;white-space:nowrap;
  color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}
.tc-entry-remain[data-tone='warn']{color:var(--dsw-alias-state-warn-primary);
  background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent)}
.tc-entry-remain[data-tone='crit']{color:var(--dsw-alias-state-error-primary);
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 16%,transparent)}
.tc-entry-quota{font-size:15px;font-weight:600;line-height:20px;letter-spacing:-.01em;
  color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-entry-quota[data-state='ready']{color:var(--dsw-alias-label-primary)}
/* A remembered (or not-yet-reconfirmed) reading keeps its figure but drops the
   emphasis of a live one, so「旧数」and「刚读到」stay distinguishable at a glance. */
.tc-entry-quota[data-fresh='stale'],.tc-entry-gauges[data-fresh='stale']{opacity:.62}
/* A provider with no allowance is an explanation, not a figure: keep it quiet
   and let it wrap, so the sentence stays readable instead of truncating. */
.tc-entry-quota[data-state='nostore']{font-size:12px;font-weight:400;line-height:16px;
  color:var(--dsw-alias-label-tertiary);white-space:normal;overflow:visible;text-overflow:clip}
.tc-entry-gauges{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;min-width:0}
.tc-meter{display:flex;flex-direction:column;gap:4px;min-width:0;cursor:default}
.tc-meter-head{display:flex;align-items:baseline;justify-content:space-between;gap:2px;min-width:0}
.tc-meter-label{font-style:normal;font-size:11px;letter-spacing:.02em;color:var(--dsw-alias-label-tertiary);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tc-meter-value{font-size:11px;font-weight:600;line-height:14px;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums;white-space:nowrap}
.tc-meter-track{display:block;height:3px;border-radius:2px;overflow:hidden;background:var(--dsw-alias-bg-layer-2)}
.tc-meter-fill{display:block;height:100%;border-radius:2px;min-width:2px;
  background:var(--dsw-alias-state-business-primary);transition:width 180ms var(--ds-ease-in-out,ease-out)}
.tc-meter[data-tone='warn'] .tc-meter-value{color:var(--dsw-alias-state-warn-primary)}
.tc-meter[data-tone='warn'] .tc-meter-fill{background:var(--dsw-alias-state-warn-primary)}
.tc-meter[data-tone='crit'] .tc-meter-value{color:var(--dsw-alias-state-error-primary)}
.tc-meter[data-tone='crit'] .tc-meter-fill{background:var(--dsw-alias-state-error-primary)}
.tc-entry-rail{box-sizing:border-box;width:36px;height:36px;padding:0;gap:0;display:flex;flex-direction:column;
  align-items:center;justify-content:center;border-radius:var(--dsw-radius-sm)}
.tc-entry-rail b{max-width:32px;font-size:10px;font-weight:600;line-height:12px;color:var(--dsw-alias-label-primary);
  font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tc-entry-rail b[data-tone='warn']{color:var(--dsw-alias-state-warn-primary)}
.tc-entry-rail b[data-tone='crit']{color:var(--dsw-alias-state-error-primary)}
.tc-entry-rail i{font-style:normal;font-size:8px;line-height:10px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-entry-rail i[data-tone='warn']{color:var(--dsw-alias-state-warn-primary)}
.tc-entry-rail i[data-tone='crit']{color:var(--dsw-alias-state-error-primary)}
.tc-input{box-sizing:border-box;height:26px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--tc-radius-sm);
  background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;min-width:0}
.tc-input::placeholder{color:var(--dsw-alias-label-tertiary)}
.tc-input:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.tc-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tc-toolbar .tc-input{flex:1 1 150px}
/* clickable chips double as list filters */
.tc-chip[role='button']{cursor:pointer;border:1px solid transparent}
.tc-chip[role='button']:hover{border-color:var(--dsw-alias-border-l1)}
.tc-chip[data-on='true']{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
.tc-legend b{padding-right:2px}
.tc-legend em{font-style:normal;opacity:.75;font-variant-numeric:tabular-nums}
/* ── context browser content ─────────────────────────────────────────────── */
.tc-more{align-self:center;margin-top:2px;font-size:11px;padding:3px 12px}
.tc-overlay-mask{position:fixed;inset:0;z-index:9997;background:var(--dsw-alias-bg-mask-1);display:flex;justify-content:flex-end}
.tc-overlay{box-sizing:border-box;width:min(940px,94vw);height:100%;overflow:auto;background:var(--dsw-alias-bg-base);
  border-left:1px solid var(--dsw-alias-border-l1);padding:18px 22px 32px}
.tc-session{box-sizing:border-box;display:flex;flex-direction:column;gap:5px;padding:10px 12px;border-radius:var(--tc-radius-sm);
  border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-card-tile-fill);cursor:pointer;min-width:0}
.tc-session:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tc-session:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.tc-session b{font-size:12px;font-weight:500;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-session-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.tc-session-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
/* The dashboard's session list is 60 cards of a page: left to grow it made the
   row 2500px tall and the model board beside it a short strip at the top of a
   mostly-empty column. The list scrolls in place and keeps its own page size. */
.tc-overlay .tc-session-grid{max-height:min(42vh,380px);overflow:auto;padding-right:4px}
/* ── settings page ───────────────────────────────────────────────────────── */
.tc-settings{display:flex;flex-direction:column;gap:6px;max-width:720px;color:var(--dsw-alias-label-primary)}
/* The catalog block sits under the cost rows on the plugin's one settings page:
   it is a subsection, so it drops the page shell (no max-width of its own, no
   second heading level) and only keeps its own rhythm plus a divider that marks
   where「这个会话花谁的钱」turns into「这些模型从哪来」. */
.tc-models{display:flex;flex-direction:column;gap:6px;margin-top:18px;padding-top:16px;
  border-top:.5px solid var(--dsw-alias-border-l2)}
.tc-models-title{margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}
.tc-models-intro{margin:0 0 4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.tc-settings-title{margin:0;font-size:18px;font-weight:600;line-height:26px}
.tc-settings-intro{margin:0 0 4px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}
.tc-group-title{margin:10px 0 0;font-size:11px;font-weight:500;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}
.tc-pref{display:flex;flex-direction:column}
.tc-pref-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:14px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.tc-pref-row:last-child{border-bottom:none}
.tc-pref-text{min-width:0}
.tc-pref-title{font-size:14px;line-height:20px;color:var(--dsw-alias-label-primary)}
.tc-pref-desc{margin-top:2px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.tc-control{display:inline-flex;align-items:center;gap:8px;flex:none}
/* switch */
.tc-switch{position:relative;width:36px;height:20px;flex:none;padding:0;border-radius:10px;cursor:pointer;
  border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);transition:background .15s ease}
.tc-switch i{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-label-primary);
  transition:transform .15s ease;box-shadow:var(--dsw-shadow-lv1)}
.tc-switch[aria-checked='true']{background:var(--dsw-alias-state-business-primary);border-color:transparent}
.tc-switch[aria-checked='true'] i{transform:translateX(16px);background:var(--dsw-alias-label-primary-foreground)}
.tc-switch:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
/* segmented control: the pressed segment is the host's primary button — never a
   white-on-white slab (brand-primary resolves to #f9fafb in the dark theme). */
.tc-seg{display:inline-flex;flex:none;padding:2px;border-radius:var(--tc-radius-sm);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}
.tc-seg .tc-btn{border:none;background:transparent;border-radius:calc(var(--tc-radius-sm) - 2px);padding:3px 10px;color:var(--dsw-alias-label-tertiary)}
.tc-seg .tc-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
.tc-seg .tc-btn[aria-pressed='true']{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);font-weight:500}
.tc-budget{display:inline-flex;align-items:center;gap:6px;padding:0 8px;height:26px;border:1px solid var(--dsw-alias-border-l1);
  border-radius:var(--tc-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:12px}
.tc-budget input{width:80px;padding:0;border:none;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;text-align:right;outline:none}
/* Settings header chip + model catalog page: paint the cache, refresh upstream
   behind the panel. The chip is the lazy trigger — it mounts whenever settings
   opens, so no polling exists on this path. */
.tc-chip{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border-radius:12px;
  border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);
  font:inherit;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);
  font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer}
.tc-chip:hover{background:var(--dsw-alias-interactive-bg-hover)}
.tc-chip-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary);flex:none}
.tc-chip[data-busy='true'] .tc-chip-dot{animation:tc-pulse 1s ease-in-out infinite}
@keyframes tc-pulse{0%,100%{opacity:.28}50%{opacity:1}}
.tc-models-bar{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;
  padding:2px 0 10px;border-bottom:.5px solid var(--dsw-alias-border-l2);margin-bottom:2px}
.tc-models-meta{display:flex;flex-direction:column;gap:3px;min-width:0}
.tc-models-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.tc-models-status[data-busy='true']{color:var(--dsw-alias-state-business-primary)}
.tc-models-route{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-models-count{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);
  font-variant-numeric:tabular-nums}
/* The press's own echo: a check that changes nothing must still say it ran. */
.tc-models-toast{font-size:11px;line-height:16px;color:var(--dsw-alias-state-business-primary);
  animation:tc-toast-in .16s ease-out}
.tc-models-toast[data-tone='error']{color:var(--dsw-alias-state-error-primary)}
.tc-models-toast[data-tone='busy']{color:var(--dsw-alias-label-tertiary)}
@keyframes tc-toast-in{from{opacity:0;transform:translateY(-2px)}to{opacity:1;transform:none}}
/* The one writable row on the catalog page. It sits above the status bar, reads
   as a preference row (same rhythm as the「费用」page), and its number box reuses
   the budget field so the two settings pages share one control. */
.tc-models-interval{padding:12px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.tc-models-interval .tc-pref-desc[data-tone='error']{color:var(--dsw-alias-state-error-primary)}
.tc-models-interval .tc-pref-desc[data-tone='muted']{color:var(--dsw-alias-label-tertiary)}
.tc-models-interval .tc-budget input{width:64px}
.tc-models-interval .tc-budget[data-busy='true']{opacity:.6}
.tc-model-list{list-style:none;margin:6px 0 0;padding:0;display:flex;flex-direction:column}
.tc-model-row{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'main caps' 'id caps';
  gap:2px 16px;padding:9px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.tc-model-row:last-child{border-bottom:none}
.tc-model-main{grid-area:main;display:flex;align-items:center;gap:6px;min-width:0}
.tc-model-name{font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-model-tag{flex:none;padding:0 5px;height:15px;display:inline-flex;align-items:center;border-radius:8px;
  font-size:10px;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-state-business-primary);
  background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent)}
.tc-model-id{grid-area:id;font-family:var(--dsw-font-family-code,ui-monospace,monospace);font-size:11px;line-height:16px;
  color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc-model-caps{grid-area:caps;display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:flex-end}
.tc-model-cap{flex:none;padding:0 6px;height:17px;display:inline-flex;align-items:center;border-radius:9px;
  font-size:10px;line-height:17px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);
  font-variant-numeric:tabular-nums;white-space:nowrap}
`;

    function fmtInt(n) { return Number(n || 0).toLocaleString('en-US'); }

    /**
     * A one-line gist for the row list.
     *
     * Host previews are raw prompt text, so a section's preview opens with the
     * banner it came from (`═══ Name ═══`) and often with its markdown heading
     * (`## Name`) — both restate the label the first column already shows, then
     * drag a run of rule characters across the row. Strip the decoration, drop
     * the repeated label, and flatten whitespace: the hint has to say what is
     * *inside* the item, not where it starts.
     */
    const HINT_RULES = /[\u2550\u2500\u2501=\*_~#]{3,}/gu;
    const HINT_LEAD = /^[\s\u00b7:.,\u2014\u2013\u2022|>-]+/u;

    /** Compact count for chart labels: 12.3M / 840K, so a 2px bar still says a number. */
    function fmtShort(n) {
      const v = safeCount(n);
      if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B';
      if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M';
      if (v >= 1e3) return (v / 1e3).toFixed(v >= 1e4 ? 0 : 1) + 'K';
      return String(Math.round(v));
    }

    function safeCount(n) { return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0; }

    /** A bar label for money: two decimals where they matter, one where cents are noise. */
    function fmtMoneyShort(amount, currency) {
      const value = safeCount(amount);
      const symbol = currency === 'CNY' ? '¥' : '$';
      if (value >= 1) return symbol + value.toFixed(1);
      if (value >= 0.01) return symbol + value.toFixed(2);
      return value > 0 ? '<' + symbol + '0.01' : symbol + '0';
    }


    /** Roots that only set up the real command; never the program itself. */
    const WRAPPER_ROOTS = new Set(['cd', 'pushd', 'sudo', 'env', 'time', 'nohup', 'command', 'exec']);



    /** Format an amount in the user's display currency. */
    function money(pricing, amount, currency) {
      return pricing.formatMoney(amount, currency);
    }

    /**
     * Price one `tcActivity` model slot in the display currency.
     *
     * The Host folds each request's billing tier into the day row (`peak` /
     * `offPeak` buckets), because a day-level aggregate has no request timestamp
     * left to test. A pinned tier preference (`peak` / `offPeak`) overrides that
     * split for every slot; `auto` uses it as folded. Legacy flat slots (`{input,
     * cacheRead, …}`, pre-stateVersion-3) still price, at the folded-in `now`.
     *
     * @returns {number|null} null when the model has no official price row
     */
    function priceModelSlot(pricing, slot, model, tier, currency, now) {
      if (!model || slot === null || slot === undefined) return null;
      const forced = tier === 'peak' || tier === 'offPeak' ? tier : undefined;
      const priceOne = (buckets, at) => {
        if (buckets === null || buckets === undefined) return null;
        const priced = pricing.priceBucketsResult({
          input: safeCount(buckets.input), cacheRead: safeCount(buckets.cacheRead),
          cacheWrite: safeCount(buckets.cacheWrite), output: safeCount(buckets.output),
        }, model, now, at);
        return priced === null ? null : pricing.moneyOf(priced, currency).amount;
      };
      const split = slot.peak !== undefined || slot.offPeak !== undefined;
      if (!split) return priceOne(slot, forced);
      const peak = priceOne(slot.peak, forced ?? 'peak');
      const offPeak = priceOne(slot.offPeak, forced ?? 'offPeak');
      if (peak === null && offPeak === null) return null;
      return safeCount(peak) + safeCount(offPeak);
    }

    /** Tokens in one model slot, whether tier-split or legacy flat. */
    function slotTokens(slot) {
      if (slot === null || slot === undefined) return 0;
      const sum = b => safeCount(b?.input) + safeCount(b?.cacheRead)
        + safeCount(b?.cacheWrite) + safeCount(b?.output);
      if (slot.peak !== undefined || slot.offPeak !== undefined) return sum(slot.peak) + sum(slot.offPeak);
      return sum(slot);
    }


    /** Subscribe to the shared cost-preference store owned by the entry chunk. */
    function usePrefsOf(pricing) {
      return React.useSyncExternalStore(
        pricing.prefs.subscribe, pricing.prefs.getSnapshot, () => pricing.PREF_DEFAULTS);
    }

    function useOptional(hook, selector) {
      // Hooks must be called unconditionally; guard the hook itself instead.
      return typeof hook === 'function' ? hook(selector) : undefined;
    }

    // ── §2.5 subscription quota ──────────────────────────────────────────────
    // What is left of the subscription backing the current work, shown at the
    // sidebar foot. The Host route owns the platform request and the provider
    // key; this chunk only formats the body it returns, so nothing here prices
    // anything and no secret reaches the page. Two source shapes exist — a
    // wallet balance (DeepSeek) and consumption windows (OpenCode Go) — and the
    // source follows whatever the most recent request actually ran on.
    /** Client poll cadence; the Host caches its own read per source. */
    const QUOTA_POLL_MS = 5 * 60 * 1000;
    /** Same-origin route registered by the Host half. */
    const QUOTA_URL = '/dsh-session-insight/quota';
    /**
     * Route-parameter fallback only. It is never used to *decide* what to show:
     * a read waits until the session names a vendor (see `sourceOfSessions`),
     * because guessing here paints DeepSeek's official wallet on an account
     * that is running on someone else's subscription.
     */
    const QUOTA_DEFAULT_SOURCE = 'deepseek';
    /** Remembers the last vendor a session named, for blank sessions with no history. */
    const QUOTA_SOURCE_KEY = 'dsh-session-insight:quota-source';
    /**
     * Last successful read per source, so a reload paints the figure it already
     * had instead of flashing「读取中…」while the Host answers. The value is only
     * a starting point: the read that follows always replaces it.
     */
    const QUOTA_CACHE_KEY = 'dsh-session-insight:quota-cache';
    /**
     * How old a persisted read may be and still stand in for the live one. The
     * shortest vendor window (OpenCode's rolling 5h) resets within this span, so
     * anything older describes a period that has already ended; past it a spinner
     * is the honest answer.
     */
    const QUOTA_CACHE_TTL_MS = 5 * 60 * 60 * 1000;
    /**
     * How long a candidate source must stay the answer before the foot switches.
     *
     * The chosen source is derived state: it depends on which session is running,
     * which ones the list has hydrated, and which route each session's timeline
     * has recorded so far. Right after a page load, a reconnect, or the moment a
     * turn ends, those inputs land in several passes, so the derived answer walks
     * through intermediate values — and every intermediate value used to paint a
     * real figure. On a WorkBuddy session that showed up as the OpenCode windows
     * flashing in and out: the OpenCode reading was a halfway state, not an
     * answer. Waiting out a short settle window collapses that whole walk into
     * its final value, so only a source that *persists* is ever read.
     */
    const QUOTA_SOURCE_DEBOUNCE_MS = 1200;
    const WALLET_SIGN = { CNY: '¥', USD: '$' };

    function money2(amount, currency) {
      const value = Number(amount);
      if (!Number.isFinite(value)) return '';
      return (WALLET_SIGN[currency] || '') + value.toFixed(2);
    }

    /** `¥12.34 · $3.00` for a wallet list. */
    function moneyList(wallets) {
      const parts = [];
      for (const wallet of Array.isArray(wallets) ? wallets : []) {
        const text = money2(wallet && wallet.total, wallet && wallet.currency);
        if (text !== '') parts.push(text);
      }
      return parts.join(' · ');
    }

    /** Beijing `HH:MM` — same clock every other card reads. */
    function clock(ms) {
      const date = new Date(safeCount(ms) + 8 * 3600 * 1000);
      return String(date.getUTCHours()).padStart(2, '0') + ':' + String(date.getUTCMinutes()).padStart(2, '0');
    }

    /** Beijing `MM-DD HH:MM` for an ISO timestamp; empty when unusable. */
    function stampOf(iso) {
      const ms = Date.parse(String(iso || ''));
      if (!Number.isFinite(ms)) return '';
      const date = new Date(ms + 8 * 3600 * 1000);
      const month = String(date.getUTCMonth() + 1).padStart(2, '0');
      const day = String(date.getUTCDate()).padStart(2, '0');
      return month + '-' + day + ' ' + clock(ms);
    }

    /**
     * Same stamp for an instant already expressed in milliseconds.
     *
     * `quotaCycleOf` works in epoch ms (it compares spans, not strings), while
     * every wire field it derives from is ISO. Keeping the two apart means one
     * `stampOf` never has to guess which kind of value it was handed.
     */
    function stampOfMs(ms) {
      return Number.isFinite(ms) ? stampOf(new Date(ms).toISOString()) : '';
    }

    /** Milliseconds from `now` to an ISO instant; `null` when the stamp is unusable. */
    function msUntil(iso, now) {
      const at = Date.parse(String(iso || ''));
      if (!Number.isFinite(at)) return null;
      return at - (Number.isFinite(now) ? now : Date.now());
    }

    /**
     * Countdown of a millisecond span — `剩 12 天` / `剩 5 小时` / `剩 40 分`, or
     * `已到期`. Whole days floor rather than round: a countdown may never promise
     * time the account does not have.
     */
    function remainText(ms, t) {
      if (!Number.isFinite(ms)) return '';
      if (ms <= 0) return t('quotaExpired');
      const day = 86400000;
      const hour = 3600000;
      if (ms >= day) return t('quotaRemainDays', { n: Math.floor(ms / day) });
      if (ms >= hour) return t('quotaRemainHours', { n: Math.floor(ms / hour) });
      return t('quotaRemainMinutes', { n: Math.max(1, Math.floor(ms / 60000)) });
    }

    /** Countdown squeezed for the collapsed rail: `12天` / `5时` / `过期`. */
    function remainCompact(ms, t) {
      if (!Number.isFinite(ms)) return '';
      if (ms <= 0) return t('quotaExpiredShort');
      const day = 86400000;
      const hour = 3600000;
      if (ms >= day) return t('quotaDaysShort', { n: Math.floor(ms / day) });
      if (ms >= hour) return t('quotaHoursShort', { n: Math.floor(ms / hour) });
      return t('quotaHoursShort', { n: 1 });
    }

    /** Tone of a countdown: the paid time runs out this week ⇒ warn, in 3 days ⇒ crit. */
    function remainTone(ms) {
      if (!Number.isFinite(ms)) return 'calm';
      if (ms <= 3 * 86400000) return 'crit';
      if (ms <= 7 * 86400000) return 'warn';
      return 'calm';
    }

    /**
     * The subscription cycle behind a window source, `{ at, ms, window, kind }`.
     *
     * Two ways a vendor states it, in precedence order:
     *
     *  1. `plan.expiresAt` — a source that *knows* its own subscription expiry
     *     (WorkBuddy's credit packages, where the buckets each reset inside a
     *     billing period that ends at its own moment). Nothing is inferred.
     *  2. the monthly window's reset — the only expiry the OpenCode Go usage
     *     answer exposes (monthly is the billing period).
     *
     * A shorter window is a *usage* window, not the paid term: MiniMax's weekly
     * window resets every 7 days while its subscription renews monthly, and its
     * `remains` endpoint does not report the renewal date. Counting down to a
     * weekly reset would present a term far shorter than the paid time, so only
     * the `monthly` window may stand in for the billing period.
     *
     * Returns `null` when neither exists: a wallet source, a source with no
     * monthly window (MiniMax), or a monthly window with no reset stamp.
     */
    function quotaCycleOf(snapshot, now) {
      if (snapshot === null || snapshot === undefined) return null;
      if (snapshot.status !== 'ready' || snapshot.kind !== 'windows') return null;
      const anchor = Number.isFinite(now) ? now : Date.now();
      const declared = snapshot.plan === null || snapshot.plan === undefined ? null : snapshot.plan.expiresAt;
      const declaredAt = Date.parse(String(declared || ''));
      if (Number.isFinite(declaredAt)) {
        return { at: declaredAt, ms: declaredAt - anchor, window: null, kind: 'plan' };
      }
      for (const window of snapshot.windows) {
        if (window === null || typeof window !== 'object' || window.key !== 'monthly') continue;
        const at = Date.parse(String(window.resetsAt || ''));
        if (!Number.isFinite(at)) continue;
        return { at, ms: at - anchor, window, kind: 'window' };
      }
      return null;
    }

    /** One window's reset clause: `11-23 08:00 重置（剩 2 天）`. */
    function resetClauseOf(window, t, now) {
      const reset = stampOf(window.resetsAt);
      if (reset === '') return t('quotaWindowResetUnknown');
      const left = remainText(msUntil(window.resetsAt, now), t);
      const clause = t('quotaWindowResets', { time: reset });
      return left === '' ? clause : clause + t('quotaLeftSuffix', { left });
    }

    /** One window's hover line: label, used percent and the reset clause. */
    function windowLineOf(window, t, now) {
      return t('quotaWindowLine', {
        label: windowLong(window, t),
        percent: Math.round(safeCount(window.percent)),
        reset: resetClauseOf(window, t, now),
      });
    }

    /** Short window label used in dense figures (`5h16%`). */
    function windowShort(key, t) {
      if (key === 'rolling') return t('quotaWinRolling');
      if (key === 'weekly') return t('quotaWinWeekly');
      if (key === 'monthly') return t('quotaWinMonthly');
      return String(key);
    }

    /**
     * A credit amount, rounded for a tooltip: credits are decimal on the wire
     * (`9223.54`) but the last hundredth never changes a decision, and the raw
     * value in WorkBuddy's body has 20+ digits of float noise in it.
     */
    function credits(amount) {
      const value = Number(amount);
      if (!Number.isFinite(value)) return '';
      // Two decimals, then strip only a trailing `.00` — never the significant
      // ones. A big total rounds to whole credits because at that scale the
      // hundredths are noise, but a bucket with 226 of 3700 left is exactly the
      // number someone reads off the tooltip.
      const fixed = value >= 1000 ? value.toFixed(0) : value.toFixed(2);
      return fixed.replace(/\.00$/u, '');
    }

    /**
     * Short label for one window *as the vendor names it*.
     *
     * Two vocabularies meet here. OpenCode Go reports fixed buckets
     * (`rolling`/`weekly`/`monthly`) that the plugin translates; WorkBuddy
     * reports buckets with their own Chinese names (`套餐积分`/`奖励积分`) and no
     * fixed key at all. A vendor-supplied `label` therefore wins — translating a
     * key this plugin has never seen would print `plan_base` at the user.
     */
    function windowName(window, t) {
      const label = window !== null && typeof window === 'object' ? window.label : undefined;
      if (typeof label === 'string' && label !== '') return label;
      return windowShort(window !== null && typeof window === 'object' ? window.key : undefined, t);
    }

    /**
     * Tone of one usage window: colour carries "which limit is about to bite",
     * so three bare numbers stay readable at a glance — 90%+ errors, 70%+ warns,
     * everything else stays a plain secondary label.
     */
    function windowTone(percent) {
      const value = safeCount(percent);
      if (value >= 90) return 'crit';
      if (value >= 70) return 'warn';
      return 'calm';
    }

    /**
     * Long window label used in tooltips and tiles; same precedence as
     * {@link windowName} — the vendor's own bucket name first, a known key second.
     */
    function windowLong(window, t) {
      const label = window !== null && typeof window === 'object' ? window.label : undefined;
      if (typeof label === 'string' && label !== '') return label;
      const key = window !== null && typeof window === 'object' ? window.key : window;
      if (key === 'rolling') return t('quotaWinRollingLong');
      if (key === 'weekly') return t('quotaWinWeeklyLong');
      if (key === 'monthly') return t('quotaWinMonthlyLong');
      return String(key);
    }

    /** Display name of one quota source. */
    function sourceName(source, t) {
      if (source === 'opencode-go') return t('quotaSourceOpencode');
      if (source === 'deepseek') return t('quotaSourceDeepseek');
      if (source === 'workbuddy') return t('quotaSourceWorkbuddy');
      if (source === 'minimax') return t('quotaSourceMinimax');
      return String(source || '');
    }

    /**
     * The subscription behind a window-based source, or `null`.
     *
     * WorkBuddy sends it because its credits are not a rolling window: the
     * countdown that matters is "when does this plan run out", and no credit
     * bucket answers that. DeepSeek/OpenCode Go never send it, and OpenCode Go's
     * countdown keeps coming from the monthly window's reset instead.
     */
    function planOf(raw) {
      if (raw === null || raw === undefined || typeof raw !== 'object') return null;
      const name = typeof raw.name === 'string' ? raw.name : '';
      const code = typeof raw.code === 'string' ? raw.code : '';
      const expiresAt = typeof raw.expiresAt === 'string' && raw.expiresAt !== '' ? raw.expiresAt : null;
      if (name === '' && code === '' && expiresAt === null) return null;
      return { name, code, paid: raw.paid === true, expiresAt };
    }

    /** The lump credit figure across every bucket, or `null`. */
    function totalsOf(raw) {
      if (raw === null || raw === undefined || typeof raw !== 'object') return null;
      const pick = (value) => {
        const amount = Number(value);
        return Number.isFinite(amount) && amount >= 0 ? amount : null;
      };
      const total = pick(raw.total);
      const remain = pick(raw.remain);
      if (total === null && remain === null) return null;
      return {
        total,
        remain,
        used: pick(raw.used),
        unit: typeof raw.unit === 'string' && raw.unit !== '' ? raw.unit : 'credits',
      };
    }

    /**
     * Normalize one Host route body. `unconfigured` (no provider key) and
     * `failed` stay distinct from a real zero balance, which would read as
     * "out of credit".
     */
    function quotaSnapshotOf(payload) {
      const base = {
        source: QUOTA_DEFAULT_SOURCE, kind: null, wallets: [], windows: [], available: true,
        // `plan` / `totals` are WorkBuddy-only extras: the subscription behind the
        // credits and one lump figure for "how much is left". Every other source
        // leaves them null, and null is what every formatter treats as absent.
        plan: null, totals: null,
      };
      if (payload === null || typeof payload !== 'object') {
        return { ...base, status: 'failed', at: 0 };
      }
      const source = typeof payload.source === 'string' && payload.source !== '' ? payload.source : QUOTA_DEFAULT_SOURCE;
      if (payload.status !== 'ready') {
        return {
          ...base,
          source,
          status: payload.status === 'unconfigured' ? 'unconfigured' : 'failed',
          at: safeCount(payload.at),
        };
      }
      if (payload.kind === 'windows') {
        const windows = [];
        for (const window of Array.isArray(payload.windows) ? payload.windows : []) {
          if (window === null || typeof window !== 'object') continue;
          const percent = Number(window.percent);
          if (!Number.isFinite(percent)) continue;
          const row = {
            key: String(window.key || ''),
            percent: Math.max(0, Math.min(100, percent)),
            status: typeof window.status === 'string' ? window.status : 'ok',
            resetsAt: typeof window.resetsAt === 'string' ? window.resetsAt : null,
          };
          // A vendor that names its own buckets (WorkBuddy's credit packages)
          // sends a label; the fixed rolling/weekly/monthly trio does not.
          if (typeof window.label === 'string' && window.label !== '') row.label = window.label;
          for (const field of ['total', 'remain']) {
            const amount = Number(window[field]);
            if (Number.isFinite(amount) && amount >= 0) row[field] = amount;
          }
          windows.push(row);
        }
        return {
          ...base,
          source,
          status: 'ready',
          kind: 'windows',
          windows,
          plan: planOf(payload.plan),
          totals: totalsOf(payload.totals),
          at: safeCount(payload.at),
        };
      }
      const wallets = [];
      for (const wallet of Array.isArray(payload.wallets) ? payload.wallets : []) {
        if (wallet === null || typeof wallet !== 'object') continue;
        const total = Number(wallet.total);
        if (!Number.isFinite(total)) continue;
        wallets.push({
          currency: wallet.currency === 'USD' ? 'USD' : 'CNY',
          total,
          toppedUp: Number.isFinite(Number(wallet.toppedUp)) ? Number(wallet.toppedUp) : 0,
          granted: Number.isFinite(Number(wallet.granted)) ? Number(wallet.granted) : 0,
        });
      }
      return {
        ...base,
        source,
        status: 'ready',
        kind: 'balance',
        available: payload.available !== false,
        wallets,
        at: safeCount(payload.at),
      };
    }

    /** Compact figure for the sidebar foot. */
    function quotaFigure(snapshot, t) {
      if (snapshot.status === 'ready') {
        if (snapshot.kind === 'windows') {
          if (snapshot.windows.length === 0) return t('quotaEmpty');
          return snapshot.windows
            .map((window) => windowName(window, t) + ' ' + Math.round(window.percent) + '%')
            .join(' · ');
        }
        const total = moneyList(snapshot.wallets);
        return total === '' ? t('quotaEmpty') : total;
      }
      if (snapshot.status === 'loading') return t('quotaLoading');
      if (snapshot.status === 'nostore') return t('quotaNoSource');
      if (snapshot.status === 'unconfigured') return t('quotaUnconfigured');
      if (snapshot.status === 'failed') return t('quotaFailed');
      return '';
    }

    /**
     * KPI figure: the window closest to its cap, because a tile is narrower than
     * the foot card and "which limit is about to bite" is the question it
     * answers. The other windows stay in the foot gauges and the hover text.
     */
    function quotaTileValue(snapshot, t) {
      if (snapshot.status === 'ready' && snapshot.kind === 'windows') {
        if (snapshot.windows.length === 0) return t('quotaEmpty');
        let tightest = snapshot.windows[0];
        for (const window of snapshot.windows) if (window.percent > tightest.percent) tightest = window;
        return windowName(tightest, t) + ' ' + Math.round(tightest.percent) + '%';
      }
      return quotaFigure(snapshot, t) || '—';
    }

    /**
     * Hover text: the source, how long the subscription has left, every window or
     * wallet, and the read time. The countdown is the answer to "when does my paid
     * time end", which no single window label states.
     */
    function quotaDetail(snapshot, t, now) {
      const lines = [t('quotaTitle') + (snapshot.status === 'ready' ? '（' + sourceName(snapshot.source, t) + '）' : '')];
      if (snapshot.status === 'ready' && snapshot.kind === 'windows') {
        // Which plan is paying — only sources that name it (WorkBuddy) show this.
        const plan = snapshot.plan;
        if (plan !== null && plan !== undefined && plan.name !== '') {
          lines.push(plan.code === '' ? plan.name : plan.name + '（' + plan.code + '）');
        }
        const cycle = quotaCycleOf(snapshot, now);
        if (cycle !== null) {
          lines.push(t('quotaCycleLine', {
            time: stampOfMs(cycle.at),
            left: remainText(cycle.ms, t),
          }));
          // The hint explains an inference. When the vendor states the expiry
          // outright there is nothing to explain, so it is not printed.
          if (cycle.kind === 'window') lines.push(t('quotaCycleHint'));
        }
        for (const window of snapshot.windows) lines.push(windowLineOf(window, t, now));
        const totals = snapshot.totals;
        if (totals !== null && totals !== undefined
          && Number.isFinite(totals.remain) && Number.isFinite(totals.total)) {
          lines.push(t('quotaCreditsLine', {
            remain: credits(totals.remain),
            total: credits(totals.total),
          }));
        }
        if (snapshot.at > 0) lines.push(t('quotaUpdated', { time: clock(snapshot.at) }));
        // A cached first paint and a failed retry both leave a real figure on
        // screen, so the hover text has to say which one it is looking at.
        if (snapshot.stale === true) lines.push(t('quotaStale'));
        lines.push(t('quotaRefresh'));
      } else if (snapshot.status === 'ready') {
        lines.push(t('quotaTotal', { amount: moneyList(snapshot.wallets) || t('quotaEmpty') }));
        for (const wallet of snapshot.wallets) {
          lines.push(t('quotaSplit', {
            toppedUp: money2(wallet.toppedUp, wallet.currency),
            granted: money2(wallet.granted, wallet.currency),
          }));
        }
        if (snapshot.available === false) lines.push(t('quotaUnavailable'));
        if (snapshot.at > 0) lines.push(t('quotaUpdated', { time: clock(snapshot.at) }));
        if (snapshot.stale === true) lines.push(t('quotaStale'));
        lines.push(t('quotaRefresh'));
      } else if (snapshot.status === 'nostore') {
        // Say what is true: this provider bills per upstream key, so no single
        // allowance exists to display. A countdown here would be a lie.
        lines.push(t('quotaNoSource'));
        lines.push(t('quotaNoSourceHint'));
      } else if (snapshot.status === 'unconfigured') {
        lines.push(t('quotaUnconfigured'));
      } else if (snapshot.status === 'failed') {
        lines.push(t('quotaFailed'));
      }
      return lines.join('\n');
    }

    /**
     * KPI sub-line for the dashboard: the countdown, then the read time. The tile
     * value already names the tightest window and the hover text lists them all,
     * so repeating three percentages here only pushed the countdown onto a second
     * line.
     */
    function quotaSubOf(snapshot, t, now) {
      if (snapshot.status !== 'ready') return null;
      const parts = [];
      if (snapshot.kind === 'windows') {
        const cycle = quotaCycleOf(snapshot, now);
        if (cycle !== null) parts.push(remainText(cycle.ms, t));
      } else {
        for (const wallet of snapshot.wallets) {
          parts.push(t('quotaSplit', {
            toppedUp: money2(wallet.toppedUp, wallet.currency),
            granted: money2(wallet.granted, wallet.currency),
          }));
        }
      }
      // A source with no countdown (MiniMax exposes no billing-period end) still
      // has a read time to show.
      parts.push(t('quotaUpdated', { time: clock(snapshot.at) }));
      // The dashboard tile is a readout with no refresh gesture of its own, so it
      // says outright when the number is the last load's instead of a live read.
      if (snapshot.cached === true || snapshot.stale === true) parts.push(t('quotaCached'));
      return parts.join(' · ');
    }

    /**
     * Provider id → the quota source that can actually answer for it.
     *
     * Provider ids are the authoritative signal: a model id says nothing about
     * whose account pays. The same `deepseek-v4.1-flash` is served by the
     * DeepSeek platform, by OpenCode, and by a self-hosted gateway, and only the
     * provider says which one.
     *
     * A provider that is *absent* here has no quota to display — that is a
     * deliberate outcome, not a gap to fill:
     *
     *   - `ai-router` is the user's own multi-backend gateway (`ai.lighthouses.net`
     *     style). It fans out to oc-go / oc-zen / openrouter / gemini / … and bills
     *     per *upstream key*, with `quota_requests`/`quota_tokens` null on the
     *     gateway key itself. Its `/health` describes *backends*, never the
     *     caller's allowance, so there is no honest number to show. Reading the
     *     OpenCode windows here would be wrong twice over: the gateway may route
     *     to any backend, and those windows belong to a different key.
     *   - `deepseek` / `opencode*` are the first-party platforms, where a wallet
     *     or consumption window really does describe what is left.
     *   - `workbuddy` is the WorkBuddy gateway (the user's shim in front of
     *     Tencent's copilot endpoint). Its allowance *is* readable — credits per
     *     package — but only the shim holds the account token, so the Host reads
     *     the shim's `/quota` instead of the vendor. That makes it a real source,
     *     not a `NO_SOURCE` gateway: the shim answers for exactly one account.
     */
    const SOURCE_OF_PROVIDER = {
      'opencode': 'opencode-go',
      'opencode-go': 'opencode-go',
      'opencode-go-v41': 'opencode-go',
      'deepseek': 'deepseek',
      'deepseek-account': 'deepseek',
      'deepseek-official': 'deepseek',
      'workbuddy': 'workbuddy',
      'workbuddy-shim': 'workbuddy',
      'minimax-cn': 'minimax',
    };

    /**
     * The route's provider has no quota to read. Distinct from "no route yet":
     * the first waits for information, this one has the information and it says
     * there is nothing to show. The foot renders no figure in both cases, but
     * only this one keeps the hover text explaining *why*.
     */
    const NO_SOURCE = 'none';

    /**
     * Classify one request route.
     * @param provider - provider id recorded on the request.
     * @param model - model id recorded on the request.
     * @param label - the model's display name, when the catalog has it.
     * @param known - the gateway's own answer for this route (`/v1/models` row
     *   `quota.source`): a source id, or `null` for "settled, no readable
     *   allowance". `undefined` means the gateway did not classify this route, so
     *   the provider id and the display name below decide instead.
     * @returns the quota source, `NO_SOURCE` when the provider is known to have
     *   no quota to read, or `null` when the route names no vendor at all.
     */
    function sourceOfRoute(provider, model, label, known) {
      // The gateway is the party that actually bills, so its structured answer
      // wins: it already resolved `backends` for this row, which is the only
      // place the real platform is stated as data rather than as a rendering.
      if (known === null) return NO_SOURCE;
      if (typeof known === 'string' && known !== '') return known;
      const id = String(provider || '').trim().toLowerCase();
      if (id !== '' && SOURCE_OF_PROVIDER[id] !== undefined) return SOURCE_OF_PROVIDER[id];
      // A gateway route still names which account pays — in the model's display
      // name, not in its provider id. `ai-router` fronts WorkBuddy, OpenCode Go,
      // OpenRouter and friends, and its rows are labelled
      // `<平台> · <计费> · <名字>` precisely so the picker says who serves them.
      // Reading that first segment is what makes a WorkBuddy-backed model on the
      // gateway show WorkBuddy's credits instead of「无额度可查」.
      const platform = platformOfLabel(label) ?? platformOfLabel(model);
      if (platform !== null) return platform;
      if (id !== '') return NO_SOURCE;
      // Without a provider only OpenCode's own product name can classify a
      // route; a bare model id names no plan, and neither does a gateway.
      const text = String(model || '');
      if (/opencode/i.test(text)) return 'opencode-go';
      return null;
    }

    /**
     * Provider labels a gateway puts in front of a model name, mapped to the
     * quota source that can answer for them.
     *
     * These are the same labels `host/model-sync/naming.js` emits, lowered so a
     * label lookup is case-insensitive. A label absent here has no readable
     * allowance (OpenRouter, SiliconFlow, Gemini, …), which makes the route
     * `NO_SOURCE` — the honest answer, not a guess.
     */
    const SOURCE_OF_PLATFORM_LABEL = {
      'workbuddy': 'workbuddy',
      'opencode go': 'opencode-go',
      'opencode zen': 'opencode-go',
    };

    /**
     * Quota source named by the platform segment of a model label, or `null`.
     *
     * The label is `<平台> · <计费> · <名字>[ · <窗口>]`, so only the first
     * segment is a provider; a model *named* "WorkBuddy" by some other backend
     * would not match, because that word would sit in the third segment.
     *
     * @param label - a model display name, or a bare model id.
     * @returns a source id, or `null` when the label names no readable plan.
     */
    function platformOfLabel(label) {
      if (typeof label !== 'string' || label === '') return null;
      const segments = label.split('·');
      // A single segment is a plain model name with no platform in front of it —
      // nothing to classify, so the caller keeps looking. Two or more means the
      // generator emitted `<平台> · …`, and an unlisted platform then *is* the
      // answer: that backend has no allowance this plugin can read.
      if (segments.length < 2) return null;
      const head = segments[0].trim().toLowerCase();
      if (head === '') return null;
      return SOURCE_OF_PLATFORM_LABEL[head] ?? NO_SOURCE;
    }

    /**
     * Route one session's timeline is *set to*.
     *
     * The timeline exposes `current` (written by a model switch before any
     * request runs, stamped with its own time) and `requests` (the routes that
     * actually billed). A switch must move the foot immediately — asking the user
     * to send a message before the quota catches up is the same bug in slower
     * form — but a stale switch must not outrank a newer request elsewhere, so
     * `current` carries a time and is compared like any other route.
     */
    function routeOfSession(projections, id) {
      const values = projections[id] === undefined ? undefined : projections[id].values;
      const timeline = values === undefined || values === null ? undefined : values.tcTimeline;
      if (timeline === undefined || timeline === null) return undefined;
      const list = timeline.requests;
      const last = Array.isArray(list) && list.length > 0 ? list[list.length - 1] : undefined;
      const current = timeline.current;
      if (current === null || typeof current !== 'object') return last;
      if (typeof current.model !== 'string' || current.model === '') return last;
      const currentTime = safeCount(current.time);
      if (last !== undefined && safeCount(last.time) >= currentTime) return last;
      return { time: currentTime, provider: current.provider, model: current.model };
    }

    /** One side of the `modelSelection` projection, or `undefined` when unnamed. */
    function selectionOf(value) {
      if (value === null || typeof value !== 'object') return undefined;
      if (typeof value.provider !== 'string' || value.provider === '') return undefined;
      if (typeof value.model !== 'string' || value.model === '') return undefined;
      const selection = { provider: value.provider, model: value.model };
      if (typeof value.label === 'string' && value.label !== '') selection.label = value.label;
      return selection;
    }

    /**
     * The route a session is *set to*: what its composer points at right now.
     *
     * `modelSelection.next` is exactly the composer's choice — a pending switch
     * in the durable selection fold, with `lastUsed` behind it once a request has
     * run. This is the answer for a session that is *not* working: the next turn
     * will bill the model named in the composer, so that model's plan is the one
     * to show. Falls back through the timeline for sessions whose selection
     * projection has not arrived yet.
     */
    function selectedRouteOfSession(projections, id) {
      const values = projections[id] === undefined ? undefined : projections[id].values;
      const selection = selectionOf(values === undefined || values === null ? undefined : values.modelSelection?.next);
      if (selection !== undefined) return selection;
      const lastUsed = selectionOf(values === undefined || values === null ? undefined : values.modelSelection?.lastUsed);
      if (lastUsed !== undefined) return lastUsed;
      const route = routeOfSession(projections, id);
      return route === undefined ? undefined : { provider: route.provider, model: route.model };
    }

    /**
     * The route a session is *actually working on* — the opposite question from
     * {@link selectedRouteOfSession}, and the reason a composer switch must not
     * move the figure mid-turn.
     *
     * `modelSelection.lastUsed` is the selection the latest recorded request ran
     * on; `pending` (exposed as `next`) is a switch that has not billed yet, so
     * it must *not* answer here: a turn still streaming on WorkBuddy would show
     * the OpenCode windows the user just picked for the *next* message. The
     * timeline's `current` is the request-header route and outranks it only when
     * the selection projection is absent.
     */
    function activeRouteOfSession(projections, id) {
      const values = projections[id] === undefined ? undefined : projections[id].values;
      const lastUsed = selectionOf(values === undefined || values === null ? undefined : values.modelSelection?.lastUsed);
      if (lastUsed !== undefined) return lastUsed;
      const route = routeOfSession(projections, id);
      if (route !== undefined) return { provider: route.provider, model: route.model };
      return selectedRouteOfSession(projections, id);
    }

    /**
     * The session the main view is showing, or `null`.
     *
     * Only `retainedBy.mainView` rows count: the sidebar footer belongs to the
     * whole app while the quota answers for one conversation, and the retained
     * row *is* that conversation. Everything else in the list — background
     * subagents, other workspaces, archived rows — is not what the user is
     * looking at, so it must not decide what the foot reports.
     */
    function currentSessionIdOf(sessions) {
      if (sessions === undefined || sessions === null) return null;
      const byId = sessions.byId;
      if (byId === undefined || byId === null) return null;
      for (const id of Array.isArray(sessions.ids) ? sessions.ids : Object.keys(byId)) {
        const row = byId[id];
        if (row === undefined || row === null) continue;
        if (safeCount(row.retainedBy?.mainView) > 0) return id;
      }
      return null;
    }

    /**
     * Whether one session is mid-work, read from the Session UI status map.
     *
     * A pending question counts as *still working*, on purpose: an agent that
     * stopped to ask something has not ended its turn, and answering it is not a
     * new conversation — the same route keeps paying, so the foot must keep
     * showing that route's plan instead of flipping to the composer's choice.
     */
    function runningOfSession(status, id) {
      if (status === undefined || status === null) return false;
      const entry = typeof status.get === 'function' ? status.get(id) : status[id];
      if (entry === undefined || entry === null) return false;
      if (entry.running === true) return true;
      const pending = entry.pendingInteraction;
      return pending !== undefined && pending !== null;
    }

    /**
     * Read the remembered vendor; `null` when absent, unreadable, or not a vendor.
     *
     * `NO_SOURCE` is never remembered. "This route has no allowance" is a fact
     * about one conversation's route, not a preference for the next session, and
     * seeding the foot from it made every blank conversation open on「此供应商
     * 无额度可查」even when its composer was set to a real, readable plan. A
     * value already in storage from an older build is dropped the same way.
     */
    function readStoredSource() {
      try {
        const stored = window.localStorage.getItem(QUOTA_SOURCE_KEY);
        if (typeof stored !== 'string' || stored === '' || stored === NO_SOURCE) return null;
        return stored;
      } catch { return null; }
    }

    /** Remember the vendor so a fresh blank session opens on the same plan. */
    function storeSource(source) {
      try {
        if (typeof source === 'string' && source !== '' && source !== NO_SOURCE) {
          window.localStorage.setItem(QUOTA_SOURCE_KEY, source);
        }
      } catch { /* storage disabled */ }
    }

    /**
     * Last good figure persisted for one source, or `null`.
     *
     * The point is the first paint after a reload: the store is rebuilt empty
     * every time the chunk loads, so without this the foot flashes「读取中…」
     * for a whole Host round-trip even though the number it had five seconds
     * ago is still the best answer available. A read older than
     * {@link QUOTA_CACHE_TTL_MS} is dropped — a stale percentage claims the plan
     * sits where it no longer does.
     *
     * @param source - the source id the surface is pointed at.
     * @param now - anchor for the age check; defaults to `Date.now()`.
     * @returns a `ready` snapshot flagged `cached: true`, or `null`.
     */
    function readCachedQuota(source, now) {
      if (typeof source !== 'string' || source === '' || source === NO_SOURCE) return null;
      let table;
      try {
        const raw = window.localStorage.getItem(QUOTA_CACHE_KEY);
        if (typeof raw !== 'string' || raw === '') return null;
        table = JSON.parse(raw);
      } catch { return null; }
      if (table === null || typeof table !== 'object' || Array.isArray(table)) return null;
      const entry = table[source];
      if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const snapshot = quotaSnapshotOf(entry.snapshot);
      if (snapshot.status !== 'ready' || snapshot.source !== source) return null;
      const at = safeCount(snapshot.at) > 0 ? safeCount(snapshot.at) : safeCount(entry.at);
      if (at <= 0) return null;
      const anchor = Number.isFinite(now) ? now : Date.now();
      const age = anchor - at;
      if (age > QUOTA_CACHE_TTL_MS) return null;
      // A window that already reset has its percentage replaced by the vendor,
      // not carried over: painting it would claim the new period is already at
      // the old period's usage.
      if (snapshot.kind === 'windows') {
        for (const window of snapshot.windows) {
          const reset = Date.parse(String(window.resetsAt || ''));
          if (Number.isFinite(reset) && reset <= anchor) return null;
        }
      }
      return { ...snapshot, at, cached: true };
    }

    /** Persist one ready figure per source; loading/failed/nostore are never cached. */
    function writeCachedQuota(snapshot) {
      if (snapshot === null || typeof snapshot !== 'object') return;
      if (snapshot.status !== 'ready') return;
      if (typeof snapshot.source !== 'string' || snapshot.source === '' || snapshot.source === NO_SOURCE) return;
      if (safeCount(snapshot.at) <= 0) return;
      let table = {};
      try {
        const raw = window.localStorage.getItem(QUOTA_CACHE_KEY);
        const parsed = typeof raw === 'string' && raw !== '' ? JSON.parse(raw) : null;
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) table = parsed;
      } catch { table = {}; }
      // `cached`/`stale` are view flags, not state to hand to the next load.
      const saved = { ...snapshot };
      delete saved.cached;
      delete saved.stale;
      table[snapshot.source] = { at: saved.at, snapshot: saved };
      try {
        window.localStorage.setItem(QUOTA_CACHE_KEY, JSON.stringify(table));
      } catch { /* storage disabled or full: the next read simply paints later */ }
    }

    /**
     * Per-service memo of {@link createComposerFace}, so a render does not build a
     * new face table every pass (the faces map outlives the component).
     *
     * @param directories - the `modelDirectories` service, or `undefined`.
     * @returns `(sessionId) => { read, subscribe }`.
     */
    const composerFaceCache = new WeakMap();
    function composerFaceOf(directories) {
      if (directories === undefined || directories === null) return createComposerFace(directories);
      let face = composerFaceCache.get(directories);
      if (face === undefined) {
        face = createComposerFace(directories);
        composerFaceCache.set(directories, face);
      }
      return face;
    }

    /** Display name of one selection in a model-directory snapshot. */
    function modelNameOf(state, selection) {
      const groups = Array.isArray(state?.groups) ? state.groups : [];
      for (const group of groups) {
        if (group.id !== selection.provider) continue;
        for (const model of Array.isArray(group.models) ? group.models : []) {
          if (model.id === selection.model) return String(model.name ?? '');
        }
      }
      return '';
    }

    /**
     * The composer's own model choice, read from the model-selection service.
     *
     * A blank session has no `modelSelection` projection yet — nothing has been
     * recorded, because nothing has run — so the projection cannot answer for a
     * fresh conversation. The composer seat does know: it renders
     * `modelDirectories.directoryFor(sessionId).store`, whose `current` is the
     * saved selection (and `pending` a switch still settling). That store is the
     * same one the picker in the input box writes to, which makes it the only
     * honest answer to "which model is this box set to".
     *
     * `useSyncExternalStore` needs a stable snapshot, so the face hands out one
     * flat `"provider\u0000model\u0000name"` key instead of a fresh object per
     * read; a session the service does not know yields `null`, which the caller
     * treats as "no opinion" and falls through to the projection.
     *
     * @param directories - the `modelDirectories` service, or `undefined`.
     * @returns `(sessionId) => { read, subscribe }` returning a selection key.
     */
    function createComposerFace(directories) {
      const empty = { read: () => null, subscribe: () => () => {} };
      const none = () => empty;
      if (directories === undefined || directories === null || typeof directories.directoryFor !== 'function') {
        return none;
      }
      const faces = new Map();
      return (sessionId) => {
        if (sessionId === null || sessionId === undefined) return empty;
        const cached = faces.get(sessionId);
        if (cached !== undefined) return cached;
        let store;
        try {
          store = directories.directoryFor(sessionId).store;
        } catch { return empty; }
        if (store === undefined || store === null || typeof store.getSnapshot !== 'function') return empty;
        const face = {
          read: () => {
            const state = store.getSnapshot();
            const selection = selectionOf(state?.pending) ?? selectionOf(state?.current);
            if (selection === undefined) return null;
            // Carry the display name as the third field: a gateway route puts
            // the real platform in it (`WorkBuddy · 付费 · …`), which the model
            // id alone cannot express.
            return selection.provider + '\u0000' + selection.model + '\u0000' + modelNameOf(state, selection);
          },
          subscribe: store.subscribe,
          /**
           * Display name of any route in this session's catalog.
           *
           * The same question as `read`, for a route the composer is *not* set
           * to: while a turn runs on a gateway, the paying plan is only named by
           * that model's display name, and the catalog is the only place it
           * exists. Empty when the catalog does not list the route.
           */
          describe: (provider, model) => modelNameOf(store.getSnapshot(), { provider, model }),
        };
        faces.set(sessionId, face);
        return face;
      };
    }

    /** Split a `createComposerFace` key back into a route, or `undefined`. */
    function routeOfComposerKey(key) {
      if (typeof key !== 'string' || key === '') return undefined;
      const parts = key.split('\u0000');
      if (parts.length < 2 || parts[0] === '' || parts[1] === '') return undefined;
      return { provider: parts[0], model: parts[1], label: parts[2] ?? '' };
    }

    /**
     * Pick the quota source to display, from the conversation in the main view.
     *
     * The question the foot answers is "what is left of the plan paying for what
     * I am looking at", so the answer depends on whether that conversation is
     * working right now:
     *
     *   - **Running** (or waiting on a question — an agent that stopped to ask
     *     has not ended its turn): the route the work *is* on, i.e.
     *     `modelSelection.lastUsed` / the billed timeline. A switch sitting in
     *     the composer is a promise about the next turn, and showing the new
     *     plan mid-turn is exactly the flash this function exists to prevent.
     *   - **Idle**: the route the composer is *set to*, because that is the plan
     *     the next message will bill.
     *
     * With no main-view session (a fresh app, the landing view, or nothing
     * retained yet) the remembered vendor stands in, and *only* it. Scanning
     * every other conversation for the newest route was the one thing this
     * function must not do: several sessions can run at once, on different
     * plans, so the "newest request anywhere" flips every few seconds — the foot
     * then alternates between one subscription's windows and「此供应商无额度可查」
     * (a gateway route read without its display name settles on `NO_SOURCE`).
     * The foot belongs to the app, but a *number* here always belongs to one
     * conversation; without one on screen there is no honest figure but the last
     * one the user actually saw.
     *
     * Two deliberate non-answers survive from before: `NO_SOURCE` for a provider
     * with no quota to read, and `null` while nothing has named a vendor — better
     * blank than another plan's numbers.
     *
     * @param sessions - the session list snapshot, or `undefined` before it arrives.
     * @param status - the Session UI status map (`running` / `pendingInteraction`).
     * @param composer - the composer's own selection for the main-view session
     *   (`{ provider, model }`), used when nothing has been recorded yet.
     * @param describe - `(provider, model) => display name` from the composer's
     *   catalog; the fallback way to name a gateway route's real platform.
     * @param quotaOf - `(provider, model) => source | null | undefined` from the
     *   gateway's own map (`quotaSourceIn`); preferred over the display name.
     * @returns a source id, `NO_SOURCE`, or `null` while nothing is known.
     */
    function sourceOfSessions(sessions, status, composer, describe, quotaOf) {
      const projections = sessions === undefined || sessions === null ? undefined : sessions.projectionsBySession;
      if (projections === undefined || projections === null) return readStoredSource();
      const current = currentSessionIdOf(sessions);
      // A retained conversation answers for itself. Without one, no number is
      // derived at all: other sessions' routes say nothing about what the user is
      // reading, and picking the newest of them is what made the foot oscillate
      // between plans (see the doc comment above).
      if (current !== null) {
        // Running work answers with what is actually billing; an idle session
        // answers with what its composer is set to. Recorded history outranks the
        // composer face, which only fills the gap a blank session leaves behind.
        const route = runningOfSession(status, current)
          ? activeRouteOfSession(projections, current)
          : (selectedRouteOfSession(projections, current) ?? selectionOf(composer));
        if (route !== undefined) {
          // The paying platform of a gateway route is named only by the model's
          // display name, which lives in the composer's catalog — for any route,
          // not just the selected one. The projection carries a bare provider id
          // and model id, which is not enough to tell WorkBuddy from OpenRouter
          // behind the same gateway.
          const label = route.label ?? describe?.(route.provider, route.model) ?? '';
          const stated = quotaOf?.(route.provider, route.model);
          const known = sourceOfRoute(route.provider, route.model, label, stated);
          if (known !== null) return known;
        }
      }
      return readStoredSource();
    }

    /**
     * Debounced view of {@link sourceOfSessions}.
     *
     * A candidate source must survive {@link QUOTA_SOURCE_DEBOUNCE_MS} before it
     * is committed, because the inputs behind it land in several passes — the
     * session list hydrating, the projections arriving, a turn closing, a status
     * frame landing — and each pass produces an intermediate answer. Reading a
     * source is not free of consequence: it paints a figure, and a figure that
     * lives for two frames is a flash. Holding the previous answer until the new
     * one settles removes the flicker without adding a perceptible delay.
     *
     * `settle(0)` commits immediately (a press, or a first paint that has nothing
     * to keep); the ordinary path is `settle(QUOTA_SOURCE_DEBOUNCE_MS)`.
     *
     * @param resolve - computes the current candidate on demand.
     * @param options.timer - `setTimeout` substitute, for tests.
     * @param options.materialize - decides whether a raw candidate is showable.
     * @param options.initial - a source already known before the first schedule
     *   (the remembered vendor), so the first paint has something real to show.
     * @returns `{ read, schedule, cancel, subscribe }` over the committed source.
     */
    function createSourceSettler(resolve, options = {}) {
      const timer = options.timer ?? ((fn, ms) => (ms > 0 ? setTimeout(fn, ms) : (fn(), 0)));
      const clear = options.clearTimer ?? ((handle) => { if (handle !== 0) clearTimeout(handle); });
      const isShowable = options.materialize ?? (() => true);
      const listeners = new Set();
      /**
       * Seed the committed value from the *remembered* source only.
       *
       * Seeding from this render's candidate would be the very flash the settler
       * exists to stop: on the first render after a reload the session list is
       * still arriving, so the candidate is a halfway state. The remembered
       * vendor is normally the same plan anyway, and when it is not, the real
       * answer replaces it once it has settled — one quiet swap beats a figure
       * that lives two frames.
       *
       * `read` is a `getSnapshot` for `useSyncExternalStore`, which requires a
       * stable reference until something really changed, so it never resolves on
       * demand: only `schedule` advances the committed value.
       */
      const seedStored = options.initial !== undefined && options.initial !== null ? options.initial : null;
      let committed = isShowable(seedStored) ? seedStored : null;
      let handle = 0;
      /** Publish one committed value to the React subscribers. */
      const commit = (next) => {
        if (next === committed) return;
        committed = next;
        for (const listener of [...listeners]) listener();
      };
      /** Drop a scheduled commit; the next `schedule` starts from scratch. */
      const cancel = () => { clear(handle); handle = 0; };
      /** The source the surface should act on right now. */
      const read = () => committed;
      /**
       * Ask for a re-evaluation. An unchanged candidate cancels a pending commit
       * (the intermediate answer did not survive); a source with nothing to show
       * commits at once, since there is no figure to keep on screen and
       * therefore no flash to avoid; everything else settles for `delayMs`.
       */
      const schedule = (delayMs = QUOTA_SOURCE_DEBOUNCE_MS) => {
        const raw = resolve();
        if (raw === committed) { cancel(); return committed; }
        cancel();
        if (delayMs <= 0 || !isShowable(raw)) {
          commit(raw);
          return committed;
        }
        handle = timer(() => {
          handle = 0;
          commit(resolve());
        }, delayMs);
        return committed;
      };
      const subscribe = (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      };
      return { read, schedule, cancel, subscribe };
    }

    /**
     * Quota store. `attach(reader)` installs a reader plus its poll;
     * `detach()` withdraws both while keeping the React subscribers, so a route
     * that disappears and comes back leaves the button in place. `setSource`
     * re-reads whenever the session starts running on another vendor.
     *
     * The store starts with **no** source and stays idle until one is named.
     * Polling a guessed vendor is what made an OpenCode subscription display the
     * DeepSeek wallet: the route parameter defaulted to `deepseek`, so the very
     * first read after a reload ran against the wrong vendor and painted its
     * number before the session's own route was known.
     *
     * `NO_SOURCE` is a settled answer, not a missing one: the route was read and
     * the provider has no quota. The store then reports `nostore` so the surface
     * can explain itself instead of leaving a silent blank.
     *
     * A figure the last load already had is painted from {@link QUOTA_CACHE_KEY}
     * *before* the first read and then replaced silently: `loading` is only ever
     * shown when there is nothing to paint, which is what the foot showed on
     * every chunk reload. A read that fails while a good figure is on screen
     * keeps the figure and flags it `stale` rather than blanking it to「额度不可用」.
     */
    function createQuotaStore(options = {}) {
      const pollMs = options.pollMs ?? QUOTA_POLL_MS;
      const now = options.now ?? (() => Date.now());
      const listeners = new Set();
      let snapshot = { status: 'idle', source: null, kind: null, wallets: [], windows: [], at: 0 };
      let reader = null;
      /** Source id → the read currently running for it. */
      const inflight = new Map();
      let timer = null;
      const publish = (next) => {
        snapshot = next;
        for (const listener of [...listeners]) listener();
      };
      /** Publish a read result and remember it for the next load. */
      const settle = (next) => {
        publish(next);
        writeCachedQuota(next);
      };
      const refresh = (force) => {
        if (reader === null) return Promise.resolve(false);
        // A provider without quota is settled: never ask, never guess another.
        if (snapshot.source === NO_SOURCE) return Promise.resolve(false);
        // Nothing named the vendor yet: reading would answer for a plan that may
        // not be the one paying, so wait for `setSource` instead.
        if (typeof snapshot.source !== 'string' || snapshot.source === '') return Promise.resolve(false);
        // Only a surface with nothing to show says so; a cached figure stays up
        // while the read runs in the background.
        if (snapshot.status === 'idle') publish({ ...snapshot, status: 'loading' });
        // Reads are keyed by the source they asked about, for two reasons: the same
        // vendor's concurrent refreshes coalesce into one request, and switching
        // the model mid-flight neither lets the old answer land on the new
        // vendor's card nor makes the new vendor wait out the old request.
        const asking = snapshot.source;
        const pending = inflight.get(asking);
        if (pending !== undefined) return pending;
        const run = Promise.resolve()
          .then(() => reader(asking, force === true))
          .then((payload) => {
            if (snapshot.source !== asking) return false;
            const next = quotaSnapshotOf(payload);
            // The Host answers `failed` with HTTP 200 when the vendor call breaks;
            // that is not news worth a blank card either, so a good figure stays
            // up until a read actually succeeds.
            if (next.status === 'failed' && snapshot.status === 'ready') {
              publish({ ...snapshot, stale: true });
              return false;
            }
            settle(next);
            return true;
          },
            () => {
              // A failed read must not throw away a good figure: keep it, mark it
              // stale, and let the next poll repair it.
              if (snapshot.source !== asking) return false;
              if (snapshot.status === 'ready') publish({ ...snapshot, stale: true });
              else publish({ status: 'failed', source: asking, kind: null, wallets: [], windows: [], at: 0 });
              return false;
            });
        const promise = run.finally(() => {
          if (inflight.get(asking) === promise) inflight.delete(asking);
        });
        inflight.set(asking, promise);
        return promise;
      };
      const detach = () => {
        if (timer !== null) clearInterval(timer);
        timer = null;
        reader = null;
        // Reads already in flight may still land, but a re-attached store must not
        // be blocked by them: a re-provisioned route starts from a clean slate.
        inflight.clear();
        if (snapshot.status === 'loading') publish({ ...snapshot, status: 'idle' });
      };
      return {
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        getSnapshot() { return snapshot; },
        attach(read) {
          reader = typeof read === 'function' ? read : null;
          if (reader === null) return;
          if (timer === null) timer = setInterval(() => { void refresh(false); }, pollMs);
          void refresh(false);
        },
        /**
         * Read again when the page comes back from a hidden tab or from a
         * suspended laptop, where no interval fired for hours. Cheap on the Host
         * side: a non-forced read reuses its own cache inside the freshness
         * window.
         */
        revalidate() {
          if (snapshot.source === null || snapshot.source === NO_SOURCE) return Promise.resolve(false);
          return refresh(false);
        },
        detach,
        refresh,
        /**
         * Point the store at one source. A change first paints that source's
         * remembered figure (if any), then reads in the background; without one
         * the surface shows `loading`. `null` = not known yet (idle), `NO_SOURCE`
         * = known to have no quota (`nostore`); neither issues a read for it.
         */
        setSource(source) {
          const next = typeof source === 'string' && source !== '' ? source : null;
          if (next === snapshot.source) return;
          if (next === NO_SOURCE) {
            publish({ status: 'nostore', source: next, kind: null, wallets: [], windows: [], at: 0 });
            return;
          }
          if (next === null) {
            publish({ status: 'idle', source: null, kind: null, wallets: [], windows: [], at: 0 });
            return;
          }
          const cached = readCachedQuota(next, now());
          publish(cached !== null
            ? { ...cached, source: next }
            : { status: 'idle', source: next, kind: null, wallets: [], windows: [], at: 0 });
          if (reader !== null) void refresh(false);
        },
        dispose() { detach(); listeners.clear(); },
      };
    }

    /** Subscribe one component to the quota store. */
    function useQuota(store) {
      return React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
    }

    /** Read the Host route; a non-2xx answer is a failure, never a zero balance. */
    async function readQuotaRoute(source, force, fetchImpl) {
      const params = new URLSearchParams({ source: String(source || QUOTA_DEFAULT_SOURCE) });
      if (force === true) params.set('force', '1');
      const response = await fetchImpl(QUOTA_URL + '?' + params.toString(), { headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error('quota route ' + String(response.status));
      return response.json();
    }


    function pct(part, whole) {
      if (!(whole > 0)) return 0;
      return Math.max(0, Math.min(100, part / whole * 100));
    }


    /** Beijing-time day key (`YYYY-MM-DD`) for a timestamp. */
    function beijingKey(ms) {
      return new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 10);
    }


    // ── §2.6 gateway model catalog (cache-first) ─────────────────────────────
    // Looking at models is a read, not a poll. Every surface that shows the
    // catalog paints what it already has — the Host's own stored list (the very
    // list the picker serves) plus this browser's last paint — and lets the Host
    // revalidate the gateway in the background. A refresh that brings new models
    // lands as a config write on the Host side; the next look here picks it up
    // silently. Nothing on this path makes the user wait for the gateway.

    /** Same-origin route registered by the Host half. */
    const MODELS_URL = '/dsh-session-insight/models';
    /** Last painted catalog, so a reload paints the list before the Host answers. */
    const MODELS_CACHE_KEY = 'dsh-session-insight:model-catalog';
    /** A persisted paint older than this is not worth showing; models move. */
    const MODELS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
    /** Follow-up look after a reply that reported a background refresh in flight. */
    const MODELS_FOLLOW_MS = 1500;
    /** Follow-ups stop here, so one stuck refresh cannot poll forever. */
    const MODELS_FOLLOW_TRIES = 8;

    // ── the sync cadence (the one writable field on this page) ───────────────
    // Until v1.x the interval was an environment variable only: changing it meant
    // editing the profile row and restarting `dsh web`. It is a preference, so it
    // now lives in the bundle's own Config (`models.syncIntervalSec`, volatile →
    // the Host swaps its `setInterval` on the live update, no restart).
    //
    // Two independent sources describe it, and the page must not confuse them:
    //   · the Host route's `intervalMs` is **what the loop is actually doing**
    //     (and `intervalSource: 'env'` says an operator pinned it, so the field
    //     is read-only);
    //   · the settings form is **what the config currently says**.
    // The form is the thing we write; the route is the thing we display.

    /** This bundle's profile entry id — also the namespace `configForms` files it under. */
    const MODEL_SYNC_SETTINGS_ENTRY = 'dsh-session-insight';
    /** Config section + key, as `configForms` paths them (nested ⇒ array ops). */
    const MODELS_SYNC_SECTION = 'models';
    const MODELS_SYNC_FIELD = 'syncIntervalSec';
    /**
     * Same bounds the Host clamps to (`host/model-sync/mount.js`). Duplicated on
     * purpose: the form has to reject a bad value *before* the write, and the Host
     * is a separate module the client cannot import (it is a browser chunk).
     */
    const MODELS_INTERVAL_LIMITS = Object.freeze({ min: 30, max: 86_400 });
    /** The default the PageOffers when nothing is stored. */
    const MODELS_INTERVAL_DEFAULT_SEC = 600;

    /**
     * Parse one interval input into seconds, or `undefined` when it is not one.
     *
     * `0` is legitimate (polling off) and survives; everything else is held to
     * the same closed range the Host enforces, so "accepted by the field" and
     * "accepted by the Host" cannot disagree.
     * @param text - the raw input value.
     * @returns seconds, or `undefined` for an unusable entry.
     */
    function parseIntervalSec(text) {
      const trimmed = String(text ?? '').trim();
      if (trimmed === '') return undefined;
      const value = Number(trimmed);
      if (!Number.isFinite(value) || Math.round(value) !== value) return undefined;
      if (value === 0) return 0;
      if (value < MODELS_INTERVAL_LIMITS.min || value > MODELS_INTERVAL_LIMITS.max) return undefined;
      return value;
    }

    /**
     * The cadence form over `configForms`, reduced to what one row needs.
     *
     * One live value rather than a draft / save / discard cycle: the field saves
     * on Enter or blur.
     *
     * @param form - a `ConfigForm` for the bundle's own settings entry.
     * @returns `{getSnapshot, subscribe, save, dispose}`.
     */
    function createIntervalSetting(form, options = {}) {
      const listeners = new Set();
      /** Invoked after a write the Host accepted (the loop's cadence just moved). */
      const onSaved = typeof options.onSaved === 'function' ? options.onSaved : null;
      let saving = false;
      let failures = 0;
      /** One projection of the Host's settings mirror into what the row renders. */
      const project = () => {
        let state = null;
        try { state = form?.getSnapshot?.() ?? null; } catch { state = null; }
        const object = (value) => value !== null && typeof value === 'object' ? value : undefined;
        const section = object(object(state?.value)?.[MODELS_SYNC_SECTION]);
        const stored = section === undefined ? undefined : section[MODELS_SYNC_FIELD];
        // Presence in the user layer — not equality with the default — is what
        // marks the field overridden, exactly as the Host's own forms decide it.
        const userSection = object(object(state?.user)?.[MODELS_SYNC_SECTION]);
        return {
          // `ready` + writable is the Host saying this namespace accepts writes.
          available: state?.status === 'ready',
          writable: state?.writable === true,
          // Effective value: what the loop will use once the Host reads it back.
          seconds: Number.isFinite(stored) ? stored : MODELS_INTERVAL_DEFAULT_SEC,
          overridden: userSection !== undefined
            && Object.prototype.hasOwnProperty.call(userSection, MODELS_SYNC_FIELD),
          saving,
          failed: failures > 0,
        };
      };
      let snapshot = project();
      const publish = () => {
        snapshot = project();
        for (const listener of [...listeners]) listener();
      };
      const unsubscribeForm = typeof form?.subscribe === 'function' ? form.subscribe(publish) : undefined;
      return {
        getSnapshot() { return snapshot; },
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
        /**
         * Write one cadence. Rejected locally when out of range, so a typo never
         * becomes a Host round trip; the Host clamp stays the authority for
         * anything that gets past this.
         * @param text - the input's value.
         * @returns true when the Host accepted it.
         */
        async save(text) {
          const seconds = parseIntervalSec(text);
          if (seconds === undefined || saving || typeof form?.mutate !== 'function') return false;
          if (seconds === snapshot.seconds && snapshot.overridden) return true;
          saving = true;
          failures = 0;
          publish();
          let ok = false;
          try {
            // Nested key ⇒ an array path. A single-segment string would miss the
            // schema and the settings write would be refused.
            ok = await form.mutate([{ op: 'set', path: [MODELS_SYNC_SECTION, MODELS_SYNC_FIELD], value: seconds }]);
          } catch {
            ok = false;
          }
          saving = false;
          if (ok !== true) failures += 1;
          publish();
          // The status line reports what the **loop** is doing (the Host route's
          // `intervalMs`), not what the config stores — so after an accepted write
          // the page has to read the route again or it keeps advertising the old
          // cadence next to a field showing the new one.
          if (ok === true && onSaved !== null) {
            try { await onSaved(seconds); } catch { /* the row already shows the new value */ }
          }
          return ok === true;
        },
        dispose() {
          listeners.clear();
          if (typeof unsubscribeForm === 'function') unsubscribeForm();
        },
      };
    }

    /** Snapshot shape every catalog surface renders, cached or live. */
    function emptyCatalog() {
      return {
        phase: 'idle', route: null, settingsNs: null, baseURL: null,
        models: [], count: 0, syncedAt: null, stale: true, refreshing: false,
        last: null, error: null, addedIds: [], paintedFromCache: false, at: 0,
        quotaSources: null, quotaSourcesAt: null,
        // What the loop is doing right now, straight from the Host route: the
        // settings row says what the config stores, these say whether it landed.
        intervalMs: null, intervalSource: null,
      };
    }

    /** The last paint this browser stored, or `null` when absent/expired/unusable. */
    function readCachedCatalog(now) {
      try {
        const raw = window.localStorage.getItem(MODELS_CACHE_KEY);
        if (raw === null) return null;
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.models)) return null;
        if (!(now - Number(parsed.at) < MODELS_CACHE_TTL_MS)) return null;
        return {
          ...emptyCatalog(),
          phase: 'cache', route: parsed.route ?? null, settingsNs: parsed.settingsNs ?? null,
          baseURL: parsed.baseURL ?? null, models: parsed.models, count: parsed.models.length,
          syncedAt: parsed.syncedAt ?? null, at: Number(parsed.at) || 0, paintedFromCache: true,
          quotaSources: parsed.quotaSources ?? null, quotaSourcesAt: parsed.quotaSourcesAt ?? null,
          intervalMs: Number.isFinite(parsed.intervalMs) ? parsed.intervalMs : null,
          intervalSource: typeof parsed.intervalSource === 'string' ? parsed.intervalSource : null,
        };
      } catch { return null; }
    }

    /** Persist one paint; a later reload starts from it instead of an empty list. */
    function writeCachedCatalog(snapshot) {
      if (!Array.isArray(snapshot.models) || snapshot.models.length === 0) return;
      try {
        window.localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify({
          route: snapshot.route, settingsNs: snapshot.settingsNs, baseURL: snapshot.baseURL,
          models: snapshot.models, syncedAt: snapshot.syncedAt, at: snapshot.at,
          quotaSources: snapshot.quotaSources ?? null, quotaSourcesAt: snapshot.quotaSourcesAt ?? null,
          intervalMs: Number.isFinite(snapshot.intervalMs) ? snapshot.intervalMs : null,
          intervalSource: typeof snapshot.intervalSource === 'string' ? snapshot.intervalSource : null,
        }));
      } catch { /* quota or privacy mode: the live read still works */ }
    }

    /**
     * Map one Host reply onto the snapshot, remembering which models this paint
     * had not shown yet — that is what marks a row「新增」after a silent refresh.
     */
    function catalogSnapshotOf(body, previous, at) {
      const models = Array.isArray(body?.models) ? body.models : [];
      const before = new Set((previous?.models ?? []).map(model => model?.id));
      const hadAny = before.size > 0;
      return {
        phase: 'live',
        route: typeof body?.route === 'string' ? body.route : null,
        settingsNs: typeof body?.settingsNs === 'string' ? body.settingsNs : null,
        baseURL: typeof body?.baseURL === 'string' ? body.baseURL : null,
        models,
        count: models.length,
        syncedAt: Number.isFinite(body?.syncedAt) ? body.syncedAt : null,
        stale: body?.stale === true,
        refreshing: body?.refreshing === true,
        last: body?.last ?? null,
        error: null,
        addedIds: hadAny ? models.map(model => model?.id).filter(id => id !== undefined && !before.has(id)) : [],
        paintedFromCache: false,
        // Model id → the billing source the gateway stated (`quota.source` on one
        // `/v1/models` row). Absent on an older Host; `null` values are settled
        // "no readable allowance", distinct from absent "nobody said".
        quotaSources: body?.quotaSources !== null && typeof body?.quotaSources === 'object' ? body.quotaSources : null,
        quotaSourcesAt: Number.isFinite(body?.quotaSourcesAt) ? body.quotaSourcesAt : null,
        intervalMs: Number.isFinite(body?.intervalMs) ? body.intervalMs : null,
        intervalSource: typeof body?.intervalSource === 'string' ? body.intervalSource : null,
        at,
      };
    }

    /** One same-origin read; `force` also asks the Host to check the gateway now. */
    function readModelsRoute(force, fetchImpl) {
      const url = force === true ? MODELS_URL + '?force=1' : MODELS_URL;
      return Promise.resolve(fetchImpl(url, { headers: { accept: 'application/json' }, cache: 'no-store' }))
        .then((response) => {
          if (!response || response.ok !== true) throw new Error('http-' + String(response && response.status));
          return response.json();
        });
    }

    // ── the gateway's own billing-source map ────────────────────────────────
    /**
     * Which plan pays for which model, as **stated by the gateway**.
     *
     * The Host syncs a self-hosted gateway's `/v1/models` into the profile, and
     * `ai-shim` puts `quota: {source, basis}` on every row (its
     * `router/quota_source.py` derives it from the row's `backends`). That is the
     * authoritative answer to "whose subscription is this model on" — far better
     * than the display name, which is a rendering (`<平台> · <计费> · <名字>`) that
     * says nothing when the catalog has not loaded or the model id is new.
     *
     * The map is per **provider route**: the same model id (`deepseek-v4.1-flash`)
     * is served by OpenCode and by the gateway on different plans, so a map from
     * one route must never be applied to another.
     */
    const QUOTA_SOURCE_CACHE_KEY = 'dsh-session-insight:quota-sources';
    /** Persisted paints older than this are not worth trusting for a route decision. */
    const QUOTA_SOURCE_TTL_MS = 24 * 60 * 60 * 1000;
    /** Within this window a page load reuses the stored map without asking again. */
    const QUOTA_SOURCE_FRESH_MS = 5 * 60 * 1000;

    /** The last stored map, or `null` when absent/expired/unusable. */
    function readCachedQuotaSources(now) {
      try {
        const raw = window.localStorage.getItem(QUOTA_SOURCE_CACHE_KEY);
        if (raw === null) return null;
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object') return null;
        if (typeof parsed.route !== 'string' || parsed.route === '') return null;
        if (parsed.sources === null || typeof parsed.sources !== 'object') return null;
        if (!(now - Number(parsed.at) < QUOTA_SOURCE_TTL_MS)) return null;
        return { route: parsed.route, sources: parsed.sources, at: Number(parsed.at) || 0 };
      } catch { return null; }
    }

    /** Persist one map so a reload decides with the gateway's answer, not a name. */
    function writeCachedQuotaSources(next) {
      try {
        window.localStorage.setItem(QUOTA_SOURCE_CACHE_KEY, JSON.stringify({
          route: next.route, sources: next.sources, at: next.at,
        }));
      } catch { /* storage disabled: the live read still answers */ }
    }

    /**
     * Read the gateway's source map, cache first.
     *
     * `readModelsRoute` is the Host's own route, answered from memory (the stored
     * catalog plus the last classified listing), so this is one cheap same-origin
     * GET per mount at worst — never a gateway round trip on the render path.
     *
     * @param fetchImpl - `fetch` seam.
     * @param now - clock seam.
     * @returns `{route, sources, at}`, or `null` when the Host has no map yet.
     */
    function loadQuotaSources(fetchImpl, now) {
      return readModelsRoute(false, fetchImpl).then((body) => {
        const route = typeof body?.route === 'string' ? body.route : null;
        const sources = body?.quotaSources !== null && typeof body?.quotaSources === 'object'
          ? body.quotaSources : null;
        if (route === null || sources === null) return null;
        const next = { route, sources, at: now() };
        writeCachedQuotaSources(next);
        return next;
      });
    }

    /**
     * The map as React state: a stored paint first (so the first frame already
     * decides with the gateway's answer), then one read when that paint is old.
     *
     * @param now - clock seam.
     * @returns `{route, sources, at} | null`.
     */
    function useQuotaSources(now = () => Date.now()) {
      const [state, setState] = React.useState(() => readCachedQuotaSources(now()));
      React.useEffect(() => {
        let live = true;
        const cached = readCachedQuotaSources(now());
        if (cached !== null) setState(cached);
        if (cached !== null && now() - cached.at < QUOTA_SOURCE_FRESH_MS) return () => { live = false; };
        loadQuotaSources((url, init) => fetch(url, init), now)
          .then((next) => { if (live && next !== null) setState(next); })
          .catch(() => { /* an unreachable Host leaves the stored map in place */ });
        return () => { live = false; };
      }, []);
      return state;
    }

    /**
     * Look up one route's billing source in the map.
     *
     * @param map - {@link useQuotaSources} result.
     * @param provider - the route's provider id.
     * @param model - the route's model id.
     * @returns a source id, `null` (the gateway settled "no readable allowance"),
     *   or `undefined` (this route is not the one the gateway classified — the
     *   caller keeps its own display-name fallback).
     */
    function quotaSourceIn(map, provider, model) {
      if (map === null || map === undefined) return undefined;
      if (map.route !== provider) return undefined;
      const sources = map.sources;
      if (sources === null || typeof sources !== 'object') return undefined;
      if (!Object.prototype.hasOwnProperty.call(sources, model)) return undefined;
      const value = sources[model];
      return typeof value === 'string' && value !== '' ? value : null;
    }

    /**
     * Cache-first catalog store shared by the settings header chip and the
     * catalog page: one read in flight, follow-ups only while the Host reports a
     * background revalidation, and a persisted paint for the next page load.
     */
    function createModelsStore(options = {}) {
      const now = options.now ?? (() => Date.now());
      const listeners = new Set();
      let snapshot = readCachedCatalog(now()) ?? emptyCatalog();
      let reader = null;
      let inflight = null;
      let timer = null;
      let tries = 0;
      const publish = (next) => {
        snapshot = next;
        for (const listener of [...listeners]) listener();
      };
      const settle = (next) => {
        publish(next);
        if (next.phase === 'live') writeCachedCatalog(next);
      };
      const clearFollow = () => {
        if (timer !== null) { clearTimeout(timer); timer = null; }
      };
      const read = (force) => {
        if (reader === null) return Promise.resolve(snapshot);
        if (inflight !== null) return inflight;
        // A forced read must say it is working *whatever* the current phase: the
        // click lands on a page that already painted a list, so a `loading` that
        // only replaces the first paint would leave the button looking dead.
        // `refreshing` is the flag every surface already renders as「同步中」.
        publish(force === true || snapshot.phase === 'idle' || snapshot.phase === 'cache'
          ? { ...snapshot, phase: 'loading', refreshing: true }
          : { ...snapshot, refreshing: true });
        inflight = Promise.resolve()
          .then(() => reader(force === true))
          .then((body) => {
            const next = catalogSnapshotOf(body, snapshot, now());
            settle(next);
            clearFollow();
            if (next.refreshing && tries < MODELS_FOLLOW_TRIES) {
              tries += 1;
              timer = setTimeout(() => { timer = null; void read(false); }, MODELS_FOLLOW_MS);
            } else if (!next.refreshing) {
              tries = 0;
            }
            return next;
          })
          .catch((error) => {
            // A failed read keeps the painted list: an unreachable Host is not a
            // reason to claim there are no models.
            publish({
              ...snapshot,
              phase: snapshot.models.length > 0 ? 'stale' : 'error',
              refreshing: false,
              error: String(error && error.message ? error.message : error),
            });
            return snapshot;
          })
          .finally(() => { inflight = null; });
        return inflight;
      };
      return {
        attach(nextReader) { reader = nextReader; },
        read,
        force() { return read(true); },
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
        getSnapshot() { return snapshot; },
        dispose() { clearFollow(); listeners.clear(); reader = null; },
      };
    }

    /** One model's declared capabilities, in the picker's own vocabulary. */
    function catalogCaps(model) {
      const input = Array.isArray(model?.input) ? model.input : [];
      const efforts = model?.reasoningEfforts;
      const levels = efforts !== null && typeof efforts === 'object' && !Array.isArray(efforts)
        ? Object.keys(efforts).filter(level => efforts[level] !== null)
        : [];
      return { image: input.includes('image'), text: input.length === 0 || input.includes('text'), levels };
    }

    /** Compact capacity: 1000000 → 1M, 960000 → 960K, absent → —. */
    function compactCapacity(value) {
      const n = safeCount(value);
      if (n <= 0) return '—';
      if (n >= 1e6) return (n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 1) + 'M';
      if (n >= 1e3) return Math.round(n / 1e3) + 'K';
      return String(n);
    }

    /** Relative age of the last successful sync, in the user's language. */
    function syncAgeLabel(t, syncedAt, at) {
      if (!Number.isFinite(syncedAt) || syncedAt <= 0) return t('modelsNeverSynced');
      const diff = Math.max(0, at - syncedAt);
      if (diff < 60_000) return t('modelsSyncedJustNow');
      const unit = diff < 3_600_000 ? 'modelsAgeMinutes' : diff < 86_400_000 ? 'modelsAgeHours' : 'modelsAgeDays';
      const n = Math.floor(diff / (unit === 'modelsAgeMinutes' ? 60_000 : unit === 'modelsAgeHours' ? 3_600_000 : 86_400_000));
      return t('modelsSyncedAgo').replace('{age}', t(unit).replace('{n}', String(n)));
    }

    // ── §3 primitives ────────────────────────────────────────────────────────
    function Card({ title, meta, children, className, bodyClass }) {
      // The fill flag has to sit on the card as well as on its body: the row's
      // stretch rule keys off the card, and only the cards that ask for it may
      // take the row height (see `.tc-overlay .tc-grid > .tc-card:not(.tc-fill)`).
      const fill = bodyClass === 'tc-fill' ? 'tc-fill' : null;
      return h('section', { className: ['tc-card', className, fill].filter(Boolean).join(' ') },
        h('div', { className: 'tc-card-head' },
          h('h3', null, title),
          meta === undefined || meta === null ? null : h('span', { className: 'tc-card-meta' }, meta)),
        h('div', { className: ['tc-card-body', bodyClass].filter(Boolean).join(' ') }, ...children));
    }

    function Empty({ text, icon, k }) {
      // `k` keeps list children keyed: this helper is used inside children arrays.
      return h('p', { className: 'tc-empty', key: k ?? 'empty' },
        icon === undefined ? null : h('span', { 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: icon } }),
        text);
    }

    /** One KPI tile: an icon + label line, the figure, and an optional sub line. */
    function Tile({ label, value, sub, tone, icon, hint }) {
      return h('div', { className: 'tc-tile', 'data-tone': tone || 'plain', title: hint },
        h('div', { className: 'tc-tile-top' },
          typeof icon === 'string' ? h('span', { 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: icon } }) : icon,
          h('span', null, label)),
        h('b', null, value),
        sub === undefined || sub === null ? null : h('div', { className: 'tc-tile-sub' }, sub));
    }

    const ICON = {
      turns: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h7"/></svg>',
      steps: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M3 13V8m5 5V3m5 10V6"/></svg>',
      requests: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2 8h3l2-4 2 8 2-4h3"/></svg>',
      tokens: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><ellipse cx="8" cy="4" rx="4.6" ry="1.9"/><path d="M3.4 4v8c0 1 2 1.9 4.6 1.9s4.6-.9 4.6-1.9V4"/></svg>',
      cost: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M8 1.5v13M11.2 4.4H6.1a2 2 0 0 0 0 4h3.8a2 2 0 0 1 0 4H4.6"/></svg>',
      cache: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M8 1.6 14 5v6L8 14.4 2 11V5l6-3.4ZM2 5l6 3.4L14 5M8 8.4V14.4"/></svg>',
      sessions: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><rect x="2" y="3" width="12" height="10" rx="2"/><path d="M5 6.5h6M5 9.5h4"/></svg>',
      wallet: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2.4 5.1A1.6 1.6 0 0 1 4 3.5h8a1.6 1.6 0 0 1 1.6 1.6v6.6A1.6 1.6 0 0 1 12 13.3H4a1.6 1.6 0 0 1-1.6-1.6V5.1Z"/><path d="M2.4 6.4h11.2"/><circle cx="10.9" cy="9.8" r=".75" fill="currentColor" stroke="none"/></svg>',
    };


    /** A labelled row with its own proportional mini bar and a right-hand value. */
    function MeterRow({ label, color, value, max, right, hint }) {
      return h('div', { className: 'tc-row2', title: hint },
        h('span', null,
          color === undefined ? null : h('i', { className: 'tc-dot', style: { background: color } }),
          label),
        h('span', { className: 'tc-mini', 'aria-hidden': 'true' },
          h('i', { style: { width: pct(safeCount(value), safeCount(max) || 1).toFixed(1) + '%', background: color || 'var(--dsw-alias-state-business-primary)' } })),
        h('span', null, right));
    }






    // ── §4 cards ─────────────────────────────────────────────────────────────













    /**
     * The cost preferences the entry chunk's badge/pill read, mounted inside this
     * plugin's own `settings.section` page. Writes go straight to the shared
     * persisted store, so every surface updates on the next render.
     */
    function SettingsRow({ t, pricing }) {
      const preference = usePrefsOf(pricing);
      const { prefs } = pricing;
      const text = (title, description) => h('div', { className: 'tc-pref-text' },
        h('div', { className: 'tc-pref-title' }, title),
        description === undefined ? null : h('div', { className: 'tc-pref-desc' }, description));
      const row = (key, title, description, control) => h('div', { className: 'tc-pref-row', key },
        text(title, description), h('div', { className: 'tc-control' }, control));

      const toggle = (name, label) => h('button', {
        type: 'button', role: 'switch', className: 'tc-switch',
        'aria-checked': preference[name] === true ? 'true' : 'false', 'aria-label': label,
        onClick: () => prefs.set({ [name]: preference[name] !== true }),
      }, h('i', null));

      const tiers = [['auto', 'prefTierAuto'], ['peak', 'prefTierPeak'], ['offPeak', 'prefTierOffPeak']];
      const currencies = [['CNY', 'prefCurrencyCny'], ['USD', 'prefCurrencyUsd']];
      const segmented = (name, label, items) => h('div', { className: 'tc-seg', role: 'group', 'aria-label': t(label) },
        ...items.map(([value, caption]) => h('button', {
          key: value, type: 'button', className: 'tc-btn',
          'aria-pressed': preference[name] === value ? 'true' : 'false',
          onClick: () => prefs.set({ [name]: value }),
        }, t(caption))));

      const symbol = pricing.CURRENCY_SYMBOL[preference.currency];
      const budget = h('div', { className: 'tc-budget' },
        h('span', { 'aria-hidden': 'true' }, symbol),
        h('input', {
          type: 'number', min: '0', step: '0.5', value: preference.budget > 0 ? String(preference.budget) : '',
          placeholder: '0', 'aria-label': t('prefBudget'),
          onChange: (event) => prefs.set({ budget: pricing.normalizeBudget(event.currentTarget.value) }),
        }),
        h('button', {
          type: 'button', className: 'tc-btn', onClick: () => prefs.set({ budget: 0 }),
          disabled: preference.budget <= 0,
        }, t('prefBudgetClear')));

      return h('div', { className: 'tc-pref' },
        h('h4', { className: 'tc-group-title' }, t('groupDisplay')),
        row('badge', t('prefBadge'), t('prefBadgeDesc'), toggle('badge', t('prefBadge'))),
        row('pill', t('prefPill'), t('prefPillDesc'), toggle('pill', t('prefPill'))),
        h('h4', { className: 'tc-group-title' }, t('groupPricing')),
        row('currency', t('prefCurrency'), t('prefCurrencyDesc'), segmented('currency', 'prefCurrency', currencies)),
        row('tier', t('prefTier'), t('prefTierDesc'), segmented('tier', 'prefTier', tiers)),
        h('h4', { className: 'tc-group-title' }, t('groupBudget')),
        row('budget', t('prefBudget'), t('prefBudgetDesc'), budget),
        row('reset', t('prefResetTitle'), t('prefResetDesc'),
          h('button', { type: 'button', className: 'tc-btn', onClick: () => prefs.reset() }, t('prefReset'))));
    }

    /**
     * `settings.section`: the plugin's one settings page. Both halves live here —
     * the cost preferences (badge / pill / currency / tier / budget) and the
     * gateway catalog — because the plugin's whole story is「这个会话花了多少钱、
     * 用的是哪个模型」, and a second nav entry made the reader open two pages to
     * answer one question. The catalog block keeps its own component so it still
     * renders (and is still executed) on its own.
     */
    function SettingsSection({ t, pricing, catalog, interval }) {
      return h('section', { className: 'tc-settings' },
        h('h2', { className: 'tc-settings-title' }, t('nav')),
        h('p', { className: 'tc-settings-intro' }, t('sectionIntro')),
        h(SettingsRow, { t, pricing }),
        h(ModelsSection, { t, catalog, interval }));
    }

    /** Nav glyph for the settings section: a ¥ coin, matching the plugin icon. */
    function sectionIcon(size) {
      const px = Number.isFinite(size) && size > 0 ? size : 16;
      const path = (d, key) => h('path', { key, d, fill: 'none', stroke: 'currentColor', strokeWidth: 1, strokeLinecap: 'round' });
      return h('svg', { width: px, height: px, viewBox: '0 0 16 16', 'aria-hidden': 'true' },
        path('M8 14.4a6.4 6.4 0 1 0 0-12.8 6.4 6.4 0 0 0 0 12.8Z', 'ring'),
        path('M5.4 5.2 8 8.2l2.6-3', 'y'),
        path('M8 8.2v4.4', 'stem'),
        path('M5.9 9.7h4.2', 'bar1'),
        path('M5.9 11.4h4.2', 'bar2'));
    }

    /**
     * Settings header chip. It is mounted for as long as the settings panel is
     * open, so its first render is the lazy trigger: opening settings — on any
     * page, including the native model editor — asks the Host for the catalog
     * (answered from the stored list, never from the gateway) and lets it
     * revalidate upstream behind the panel. A click re-checks the gateway now.
     */
    function ModelsChip({ t, catalog }) {
      const state = React.useSyncExternalStore(catalog.subscribe, catalog.getSnapshot, catalog.getSnapshot);
      React.useEffect(() => { void catalog.read(false); }, [catalog]);
      if (state.phase === 'idle' && state.route === null) return null;
      // An older Host has no catalog route at all; leave the header alone instead
      // of advertising a feature this deployment does not serve.
      if (state.error !== null && state.error.includes('http-404')) return null;
      const busy = state.refreshing || state.phase === 'loading';
      const label = busy
        ? t('modelsChipBusy')
        : state.error !== null
          ? t('modelsChipFailed')
          : t('modelsChip')
            .replace('{n}', String(state.count))
            .replace('{age}', syncAgeLabel(t, state.syncedAt, Date.now()));
      return h('button', {
        type: 'button',
        className: 'tc-chip',
        title: t('modelsChipTitle'),
        'data-busy': busy ? 'true' : 'false',
        'aria-live': 'polite',
        onClick: () => { void catalog.force(); },
      },
        h('span', { className: 'tc-chip-dot', 'aria-hidden': 'true' }),
        h('span', null, label));
    }

    /** One catalog row: display name, id, and what the model accepts. */
    function modelRow(t, model, isNew) {
      const caps = catalogCaps(model);
      return h('li', { className: 'tc-model-row', key: model.id },
        h('div', { className: 'tc-model-main' },
          h('span', { className: 'tc-model-name' }, String(model.name ?? model.id)),
          isNew ? h('span', { className: 'tc-model-tag' }, t('modelsAdded')) : null),
        h('span', { className: 'tc-model-id' }, model.id),
        h('span', { className: 'tc-model-caps' },
          caps.image ? h('span', { className: 'tc-model-cap' }, t('modelsCapImage')) : null,
          caps.levels.length > 0
            ? h('span', { className: 'tc-model-cap' }, t('modelsReasoning') + ' ' + caps.levels.join('/'))
            : null,
          h('span', { className: 'tc-model-cap' },
            t('modelsWindow') + ' ' + compactCapacity(model.contextWindow)
            + ' · ' + t('modelsOutput') + ' ' + compactCapacity(model.maxTokens))));
    }

    /**
     * The one writable row on this page: the background check's cadence.
     *
     * Two inputs decide the number and the row has to say which one won:
     *   · an operator's `DSH_SESSION_INSIGHT_MODEL_SYNC_MS` — the field is
     *     read-only and the state line names the variable (a settings page must
     *     never pretend it can override a hard deployment instruction);
     *   · the Config value (this field) — the state line echoes it.
     *
     * The Host route's `intervalMs` is deliberately **not** used for the state
     * line. It is what the loop was measured doing at the time of the last read,
     * i.e. a lagging echo of a value this form already knows: after a save the
     * catalog store still holds the pre-save figure until its round trip lands,
     * and any later store publish (a background refresh, a focus read) paints
     * that stale number back over the fresh one — the row visibly counts
     * backwards (75 → 600). One authoritative source, no oscillation; what the
     * loop is doing is still observable on the route itself for diagnosis.
     *
     * The input commits on Enter or blur: an interval is one number, so a save
     * button next to it would be a second click for the same value.
     */
    function ModelsIntervalRow({ t, setting, host }) {
      const state = React.useSyncExternalStore(setting.subscribe, setting.getSnapshot, setting.getSnapshot);
      const [draft, setDraft] = React.useState(null);
      const text = draft ?? (state.available ? String(state.seconds) : '');
      const invalid = draft !== null && parseIntervalSec(draft) === undefined;
      // `intervalSource` is only ever set by an operator's env var: it is frozen
      // at Host start, so it cannot lag behind a save the way `intervalMs` can.
      const fromEnv = host?.intervalSource === 'env';
      const disabled = !state.available || !state.writable || fromEnv || state.saving;
      const commit = () => {
        const value = draft;
        if (value === null) return;
        const parsed = parseIntervalSec(value);
        if (parsed === undefined) return;
        setDraft(null);
        if (parsed === state.seconds && state.overridden) return;
        void setting.save(value);
      };
      const zero = String(0);
      const min = String(MODELS_INTERVAL_LIMITS.min);
      const max = String(MODELS_INTERVAL_LIMITS.max);
      // The env read-only case is the only one that needs the route: a pinned
      // cadence lives only there (the Config field is greyed out below it).
      const envSec = Number.isFinite(host?.intervalMs) ? Math.round(host.intervalMs / 1000) : null;
      const summary = fromEnv
        ? t('modelsIntervalEnv').replace('{value}', envSec === null ? '—' : envSec + t('modelsIntervalUnit'))
        : state.saving
          ? t('modelsIntervalSaved').replace('{value}', text + t('modelsIntervalUnit'))
          : !Number.isFinite(state.seconds)
            ? null
            : state.seconds === 0
              ? t('modelsIntervalOff')
              : t('modelsIntervalSaved').replace('{value}', state.seconds + t('modelsIntervalUnit'));
      return h('div', { className: 'tc-pref-row tc-models-interval' },
        h('div', { className: 'tc-pref-text' },
          h('div', { className: 'tc-pref-title' }, t('modelsIntervalTitle')),
          h('div', { className: 'tc-pref-desc' },
            t('modelsIntervalDesc')
              .replace('{zero}', zero).replace('{min}', min).replace('{max}', max)),
          h('div', {
            className: 'tc-pref-desc',
            'data-tone': invalid || state.failed ? 'error' : fromEnv ? 'muted' : undefined,
          }, invalid
            ? t('modelsIntervalInvalid').replace('{zero}', zero).replace('{min}', min).replace('{max}', max)
            : state.failed
              ? t('modelsFailed').replace('{reason}', 'settings-write')
              : summary ?? t('modelsIntervalHint'))),
        h('div', { className: 'tc-control' },
          h('div', { className: 'tc-budget' },
            h('input', {
              type: 'number', min: zero, max,
              step: '1', inputMode: 'numeric',
              value: text,
              disabled,
              'aria-label': t('modelsIntervalTitle'),
              'aria-invalid': invalid || state.failed ? 'true' : undefined,
              onChange: (event) => { setDraft(event.currentTarget.value); },
              onBlur: commit,
              onKeyDown: (event) => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                commit();
              },
            }),
            h('span', { 'aria-hidden': 'true' }, t('modelsIntervalUnit')))));
    }

    /**
     * The catalog block of the plugin's one settings page. It paints the last
     * list straight away (Host cache, then this browser's persisted paint) and
     * shows the background refresh as a line of text, not as an empty screen.
     * It renders as a subsection: the page title is the entry's, so this block
     * carries a group heading instead of a second `h2`.
     */
    function ModelsSection({ t, catalog, interval }) {
      const state = React.useSyncExternalStore(catalog.subscribe, catalog.getSnapshot, catalog.getSnapshot);
      React.useEffect(() => { void catalog.read(false); }, [catalog]);
      // A press has to leave a trace even when nothing changed: the button snaps
      // to「同步中」on the store's own `refreshing` flag, and the outcome — count
      // and how many rows are new — is echoed under the bar for a few seconds.
      // Without this the page is byte-identical before and after a check, which
      // reads as a dead button.
      const [press, setPress] = React.useState(null);
      const seq = React.useRef(0);
      const busy = state.refreshing || state.phase === 'loading';
      React.useEffect(() => {
        if (press === null || press.pending !== true) return undefined;
        const target = seq.current;
        if (busy) return undefined;
        const timer = setTimeout(() => {
          if (seq.current !== target) return;
          const failed = catalog.getSnapshot().error !== null;
          if (failed) {
            setPress({ pending: false, text: t('modelsToastFailed'), tone: 'error' });
          } else {
            const next = catalog.getSnapshot();
            const fresh = (next.addedIds ?? []).length;
            setPress({
              pending: false,
              text: (fresh > 0 ? t('modelsToastAdded') : t('modelsToastSynced'))
                .replace('{n}', String(next.count))
                .replace('{added}', String(fresh)),
              tone: 'ok',
            });
          }
        }, 0);
        return () => { clearTimeout(timer); };
      }, [busy, press, catalog, t]);
      React.useEffect(() => {
        if (press === null || press.pending === true) return undefined;
        const timer = setTimeout(() => { setPress(null); }, 5_000);
        return () => { clearTimeout(timer); };
      }, [press]);
      const check = () => {
        seq.current += 1;
        setPress({ pending: true, text: t('modelsSyncBusy'), tone: 'busy' });
        void catalog.force();
      };
      const added = new Set(state.addedIds ?? []);
      const status = state.error !== null
        ? t('modelsFailed').replace('{reason}', state.error)
        : busy
          ? t('modelsRefreshing')
          : state.route === null
            ? t('modelsNoRoute')
            : syncAgeLabel(t, state.syncedAt, Date.now());
      return h('div', { className: 'tc-models' },
        h('h3', { className: 'tc-models-title' }, t('modelsTitle')),
        h('p', { className: 'tc-models-intro' }, t('modelsIntro')),
        interval === undefined || interval === null
          ? null
          : h(ModelsIntervalRow, { t, setting: interval, host: state }),
        h('div', { className: 'tc-models-bar' },
          h('div', { className: 'tc-models-meta' },
            h('span', { className: 'tc-models-status', 'data-busy': busy ? 'true' : 'false' }, status),
            state.route === null ? null : h('span', { className: 'tc-models-route' },
              state.route + (state.baseURL ? ' · ' + state.baseURL : '')),
            state.count > 0
              ? h('span', { className: 'tc-models-count' }, t('modelsCount').replace('{n}', String(state.count)))
              : null,
            press === null
              ? null
              : h('span', {
                className: 'tc-models-toast',
                role: 'status',
                'aria-live': 'polite',
                'data-tone': press.tone,
              }, press.text)),
          h('button', {
            type: 'button',
            className: 'tc-btn',
            disabled: busy,
            onClick: check,
          }, busy ? t('modelsSyncBusy') : t('modelsSyncNow'))),
        state.models.length === 0
          ? h('p', { className: 'tc-note' }, t('modelsEmpty'))
          : h('ul', { className: 'tc-model-list' },
            state.models.map(model => modelRow(t, model, added.has(model.id)))),
        h('p', { className: 'tc-note' }, t('modelsHint')));
    }

    // The nav carries one glyph for the merged page (`sectionIcon`, the ¥ coin):
    // a second icon registration would address an id that no longer exists, and
    // the settings shell never renders an unmatched icon.

    // ── §5 views ─────────────────────────────────────────────────────────────


    /**
     * Bars of one measure over the selected range.
     *
     * The plot is a grid row, not a fixed height: both series share the card's
     * spare height (1.5fr / 1fr) so the card is filled to its bottom edge instead
     * of stacking two short plots on top of a block of empty card. Heights stay
     * percentages of the row, so a card alone in its row and a card sharing one
     * draw the same chart.
     */
    function WeekBars({ t, pricing, days, field, label, currency }) {
      const max = Math.max(1, ...days.map(day => day[field]));
      // Beyond ten bars a per-bar figure has nowhere to go: the column is a few
      // pixels wide, so the reading moves to the tooltip and the axis.
      const many = days.length > 10;
      return h('div', {
        className: 'tc-chart',
        'data-dense': many ? 'true' : 'false',
        role: 'img',
        'aria-label': label,
      }, ...days.map(day => {
        const value = day[field];
        const title = day.key + ' · ' + fmtInt(day.tokens) + ' tok · ' + money(pricing, day.cost, currency);
        return h('div', { className: 'col', key: day.key, title },
          // A day that billed nothing keeps a stub on the baseline: seven slots
          // with one lonely bar reads as a broken chart, seven slots with one
          // tall bar reads as a quiet week.
          h('i', {
            'data-empty': value > 0 ? undefined : 'true',
            style: value > 0 ? { height: Math.max(2, Math.round(value / max * 100)) + '%' } : undefined,
          }),
          value > 0 ? h('strong', null, field === 'tokens' ? fmtShort(value) : fmtMoneyShort(value, currency)) : null);
      }));
    }

    /**
     * Which axis slots carry a printed label: the first, the last, and every
     * `step` between them — never the last two if they would touch. A 30-day
     * strip whose stride lands on slot 28 would otherwise print「11-26」and
     *「11-27」in the same 12px, and the reader cannot tell where one ends.
     */
    function axisMarks(length, step) {
      const marks = new Set([0]);
      const last = length - 1;
      for (let index = step; index < last; index += step) marks.add(index);
      // Few enough slots that every one of them has room for its own label: name
      // them all, ends included (a 7-day strip prints all seven dates).
      if (length <= 10) {
        for (let index = 1; index <= last; index += 1) marks.add(index);
        return marks;
      }
      // The final slot is named only when the previous label is far enough away
      // that the two do not collide.
      let previous = 0;
      for (const index of marks) previous = Math.max(previous, index);
      if (last - previous >= Math.max(2, Math.ceil(step / 2))) marks.add(last);
      return marks;
    }

    /**
     * Axis under the bars. Every slot when they fit, the ends plus every `step`
     * when dense, so a 30-day strip does not try to print thirty dates in 400px
     * and the「今天」strip names its clock hours instead.
     */
    function WeekAxis({ slots, step, labelOf }) {
      const dense = slots.length > 10;
      const marks = axisMarks(slots.length, step ?? (dense ? Math.max(1, Math.round((slots.length - 1) / 3)) : 1));
      return h('div', { className: 'tc-chart-axis', 'data-dense': dense ? 'true' : 'false' },
        ...slots.map((slot, index) => h('span', {
          key: 'a' + slot.key,
          className: marks.has(index) ? undefined : 'off',
        }, marks.has(index) ? labelOf(slot) : '')));
    }

    /**
     * The trend card: tokens on the tall series and, for the day ranges, cost on
     * the short one. It follows the same window and unit as the heat strip beside
     * it —「今天」gives both cards 24 hourly slots — because two cards describing
     * one range at two granularities is the mismatch that made this row read as
     * unrelated widgets. Hourly cost has no source (the Host folds money per
     * day), so「今天」draws the token series alone instead of inventing a second
     * shape for it.
     */
    function WeekChartCard({ t, pricing, slots, currency, label, unit }) {
      const rangeTokens = slots.reduce((sum, slot) => sum + slot.tokens, 0);
      const rangeCost = slots.reduce((sum, slot) => sum + slot.cost, 0);
      const hourly = unit === 'hour';
      return Card({
        title: t('activityTitle'),
        meta: label + ' · ' + (hourly ? t('heatPerHour') : t('heatPerDay')),
        className: 'tc-col-6',
        bodyClass: 'tc-fill',
        children: [
          h('div', { className: 'tc-trend', 'data-single': hourly ? 'true' : undefined },
            h('div', { className: 'tc-series tc-series-lg' },
              h('div', { className: 'tc-block-head' },
                h('span', null, t('kpiTokens')),
                h('b', null, fmtInt(rangeTokens))),
              h(WeekBars, { t, pricing, days: slots, field: 'tokens', currency, label: t('kpiTokens') })),
            hourly ? null : h('div', { className: 'tc-series' },
              h('div', { className: 'tc-block-head' },
                h('span', null, t('kpiCost')),
                h('b', null, money(pricing, rangeCost, currency))),
              h(WeekBars, { t, pricing, days: slots, field: 'cost', currency, label: t('kpiCost') })),
            h(WeekAxis, {
              slots,
              step: hourly ? 6 : undefined,
              labelOf: slot => (hourly ? slot.key : slot.key.slice(5)),
            })),
        ],
      });
    }

    /**
     * Request-density heat strip. Window and cell unit follow the dashboard
     * range — 今天 is 24 hourly cells, 近 7 天 seven day cells, 近 30 天 thirty
     * day cells — so the card never answers a question the KPI row above did not
     * ask, and it reads a different quantity than the trend card beside it:
     * **how many requests** landed in each slot, not how many tokens. Two cards
     * drawing the same number in two shapes is one card drawn twice.
     *
     * One row of stretch columns that fills the card, whatever the range: the
     * cells are the card's width divided by the number of slots, so 今天 is 24
     * thin bars, 近 7 天 is seven wide blocks and 近 30 天 thirty thin ones. The
     * old constant 14px squares stayed 14px in a 400px card and left four
     * fifths of it as background; a 7-row calendar packed into the same box
     * turned every cell into a 76×15 flap, which reads as a colour smear.
     */
    const HEAT_OPACITIES = [0.2, 0.45, 0.7, 1];

    function HeatLegend({ t }) {
      return h('div', { className: 'tc-legend tc-heat-legend' },
        h('span', null, t('heatLess')),
        ...HEAT_OPACITIES.map(opacity => h('i', {
          key: 'l' + opacity, className: 'tc-dot',
          style: { background: 'var(--dsw-alias-state-business-primary)', opacity: String(opacity) },
        })),
        h('span', null, t('heatMore')));
    }

    /** One row of cells; the grid owns the track size, never the cell. */
    function HeatGrid({ rows, max, unit }) {
      return h('div', { className: 'tc-heat', 'data-unit': unit, 'data-span': String(rows.length) },
        ...rows.map(row => h('i', {
          key: row.key,
          title: row.title,
          'data-empty': row.value > 0 ? undefined : 'true',
          style: row.value === 0 ? undefined : {
            background: 'var(--dsw-alias-state-business-primary)',
            opacity: (0.2 + row.value / max * 0.8).toFixed(2),
          },
        })));
    }

    /**
     * Every `n`-th label is printed and the others keep their column, so a
     * 30-day strip names its ends and a 24-hour strip names 0 / 6 / 12 / 18 / 23
     * instead of thirty dates in twelve pixels of space.
     */
    function HeatAxis({ labels, step }) {
      const shown = axisMarks(labels.length, step);
      return h('div', { className: 'tc-heat-axis', 'data-span': String(labels.length) },
        ...labels.map((label, index) => h('span', {
          key: 'a' + index, className: shown.has(index) ? undefined : 'off',
        }, shown.has(index) ? label : '')));
    }

    /** The busiest slot: the one reading a strip of blocks cannot say by eye. */
    function heatPeakOf(rows) {
      let best = null;
      for (const row of rows) {
        if (row.value === 0) continue;
        if (best === null || row.value > best.value) best = row;
      }
      return best;
    }

    function HeatCard({ t, unit, keys, hourRequests, requestsByDay, pending, label }) {
      const pad2 = value => String(value).padStart(2, '0');
      const cardOf = list => {
        const max = Math.max(1, ...list.map(row => row.value));
        const peak = heatPeakOf(list);
        return Card({
          title: t('heatTitle'),
          meta: label + ' · ' + t('heatRequests') + ' · ' + (unit === 'hour' ? t('heatPerHour') : t('heatPerDay')),
          className: 'tc-col-6',
          bodyClass: 'tc-fill',
          children: [h('div', { className: 'tc-heat-body' },
            HeatGrid({ rows: list, max, unit }),
            HeatAxis({
              labels: unit === 'hour' ? list.map(row => row.short.slice(0, 2)) : list.map(row => row.short),
              step: unit === 'hour' ? 6 : (list.length > 10 ? 7 : 1),
            }),
            h('div', { className: 'tc-heat-foot' },
              h('span', { className: 'tc-heat-peak' },
                peak === null
                  ? t('heatQuiet')
                  : t('heatPeak', { day: peak.short, value: fmtInt(peak.value) + ' ' + t('requests') })),
              HeatLegend({ t })))],
        });
      };

      if (unit === 'hour') {
        // A Host generation that predates the hourly fold cannot answer this
        // range: say so instead of drawing 24 dead cells.
        if (pending === true) {
          return Card({
            title: t('heatTitle'),
            meta: label + ' · ' + t('heatPerHour'),
            className: 'tc-col-6',
            children: [Empty({ text: t('heatPending') })],
          });
        }
        const list = [];
        for (let hour = 0; hour < 24; hour += 1) {
          const value = safeCount(hourRequests[hour]);
          list.push({
            key: 'h' + hour, short: pad2(hour) + ':00', value,
            title: pad2(hour) + ':00 · ' + fmtInt(value) + ' ' + t('requests'),
          });
        }
        return cardOf(list);
      }

      return cardOf(keys.map(key => {
        const value = safeCount(requestsByDay.get(key));
        return {
          key, short: key.slice(5), value,
          title: key + ' · ' + fmtInt(value) + ' ' + t('requests'),
        };
      }));
    }

    /** Cross-session model leaderboard: where the money actually goes. */
    function BoardCard({ t, pricing, modelRows, currency }) {
      return Card({
        title: t('boardTitle'),
        meta: modelRows.length === 0 ? null : String(modelRows.length),
        className: 'tc-col-6',
        children: modelRows.length === 0
          ? [Empty({ text: t('boardEmpty') })]
          : [h('div', { className: 'tc-rows' }, ...modelRows.map(row => MeterRow({
            key: row.model,
            label: row.model,
            color: 'var(--dsw-alias-state-business-primary)',
            value: row.cost,
            max: modelRows[0].cost || 1,
            right: money(pricing, row.cost, currency) + ' · ' + fmtInt(row.tokens) + ' tok',
            hint: row.model + ' · ' + row.requests + ' ' + t('modelRequests'),
          })))],
      });
    }

    /** Searchable, sortable session cards; clicking one opens that session. */
    function SessionListCard(props) {
      const { t, pricing, rows, sessionRows, currency, openSession, onClose, query, setQuery, sort, setSort } = props;
      const limitState = React.useState(PAGE_SIZE);
      const limit = limitState[0];
      const setLimit = limitState[1];
      React.useEffect(() => { setLimit(PAGE_SIZE); }, [query, sort]);
      const shown = sessionRows.slice(0, limit);
      const remaining = Math.max(0, sessionRows.length - shown.length);
      const segment = (value, label) => h('button', {
        key: value, type: 'button', className: 'tc-btn',
        'aria-pressed': sort === value ? 'true' : 'false',
        onClick: () => setSort(value),
      }, label);
      const open = (id) => {
        try { openSession?.(id); } catch { /* best effort */ }
        onClose();
      };
      return Card({
        title: t('sessionsTitle'),
        meta: t('browserShown', { shown: shown.length, total: rows.length }),
        className: 'tc-col-6',
        children: [
          h('div', { className: 'tc-toolbar' },
            h('input', {
              className: 'tc-input', type: 'search', value: query,
              placeholder: t('sessionSearch'), 'aria-label': t('sessionSearch'),
              onChange: event => setQuery(event.currentTarget.value),
            }),
            h('div', { className: 'tc-seg', role: 'group', 'aria-label': t('sessionsTitle') },
              segment('cost', t('sessionSortCost')),
              segment('tokens', t('sessionSortTokens')),
              segment('recent', t('sessionSortRecent')))),
          sessionRows.length === 0
            ? Empty({ text: t('noSessions') })
            : h('div', { className: 'tc-session-grid' }, ...shown.map(row => h('div', {
              className: 'tc-session', key: row.id, role: 'button', tabIndex: 0, title: row.title,
              onClick: () => open(row.id),
              onKeyDown: (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                open(row.id);
              },
            },
              h('b', null, row.title),
              h('div', { className: 'tc-session-meta' },
                h('span', null, fmtInt(row.sessionTokens) + ' tok'),
                h('span', null, money(pricing, row.sessionCost, currency)))))),
          remaining === 0 ? null : h('button', {
            className: 'tc-btn tc-more', type: 'button',
            onClick: () => setLimit(limit + PAGE_SIZE),
          }, t('browserMore', { remaining: fmtInt(remaining) })),
        ],
      });
    }

    /** One ranking card: `{[name]: count}` → bars, for the dashboard tallies. */
    function TallyCard({ t, title, rows, empty, pending }) {
      return Card({
        title,
        meta: rows.length === 0 ? null : String(rows.length),
        className: 'tc-col-4',
        children: rows.length === 0
          ? [Empty({ text: pending ? t('tallyPending') : (empty ?? t('tallyEmpty')) })]
          : [h('div', { className: 'tc-rows' }, ...rows.map(([name, count]) => MeterRow({
            key: name, label: name, value: count, max: rows[0][1] || 1,
            right: fmtInt(count), hint: name + ' · ' + fmtInt(count),
          })))],
      });
    }

    /** Range presets for the cross-session KPIs, chart, tallies and session list. */
    const RANGES = [
      { key: 'today', days: 1, label: 'rangeToday' },
      { key: '7d', days: 7, label: 'range7' },
      { key: '30d', days: 30, label: 'range30' },
    ];

    function OverviewPanel({ t, pricing, sessions, openSession, onClose, tier, currency, quota }) {
      const balance = useQuota(quota);
      const queryState = React.useState('');
      const query = queryState[0];
      const setQuery = queryState[1];
      const sortState = React.useState('cost');
      const sort = sortState[0];
      const setSort = sortState[1];
      const rangeState = React.useState('7d');
      const range = rangeState[0];
      const setRange = rangeState[1];

      const ids = sessions?.ids ?? [];
      // Day buckets only change at midnight, so the memo survives the dashboard
      // being left open across a session.
      const today = beijingKey(Date.now());

      // 800+ sessions × every day row: without this memo each keystroke in the
      // search box re-priced the entire history (and each tier / currency change
      // rightly does).
      const agg = React.useMemo(() => {
        const byId = sessions?.byId ?? {};
        const projections = sessions?.projectionsBySession ?? {};
        const days = new Map();          // day -> { tokens, cost, requests, cacheRead, cacheTotal, hours, tools, programs, skills }
        const models = new Map();        // model -> { cost, tokens, requests, byDay: Map }
        const rows = [];                 // per-session summary with a per-day map
        let tokens = 0, cost = 0, cacheRead = 0, cacheTotal = 0;
        const now = Date.now();

        for (const id of ids) {
          const activity = projections[id]?.values?.tcActivity;
          if (activity === undefined || activity === null) continue;
          let sessionTokens = 0, sessionCost = 0, lastDay = '';
          const sessionDays = new Map();
          for (const [day, dayRow] of Object.entries(activity.days ?? {})) {
            const entry = days.get(day) ?? {
              tokens: 0, cost: 0, requests: 0, cacheRead: 0, cacheTotal: 0,
              hours: {}, hourRequests: {}, hasHourRequests: false,
              tools: new Map(), programs: new Map(), skills: new Map(),
            };
            const dayTokens = safeCount(dayRow.tokens);
            entry.tokens += dayTokens;
            entry.requests += safeCount(dayRow.requests);
            sessionTokens += dayTokens;
            if (day > lastDay) lastDay = day;
            const buckets = dayRow.buckets ?? {};
            const dayCacheRead = safeCount(buckets.cacheRead);
            const dayCacheTotal = safeCount(buckets.input) + dayCacheRead
              + safeCount(buckets.cacheWrite) + safeCount(buckets.output);
            entry.cacheRead += dayCacheRead;
            entry.cacheTotal += dayCacheTotal;
            cacheRead += dayCacheRead;
            cacheTotal += dayCacheTotal;
            // Hour-of-day cells are folded per session on the Host, so two
            // sessions billing in the same hour are summed here: tokens feed the
            // 今天 trend card, request counts feed the heat strip.
            for (const [hour, value] of Object.entries(dayRow.hours ?? {})) {
              entry.hours[hour] = safeCount(entry.hours[hour]) + safeCount(value);
            }
            if (dayRow.hourRequests !== undefined && dayRow.hourRequests !== null) entry.hasHourRequests = true;
            for (const [hour, value] of Object.entries(dayRow.hourRequests ?? {})) {
              entry.hourRequests[hour] = safeCount(entry.hourRequests[hour]) + safeCount(value);
            }
            // Cross-session tallies: names only, already bounded by the Host.
            for (const [name, count] of Object.entries(dayRow.tools ?? {})) {
              entry.tools.set(name, (entry.tools.get(name) ?? 0) + safeCount(count));
            }
            for (const [name, count] of Object.entries(dayRow.programs ?? {})) {
              entry.programs.set(name, (entry.programs.get(name) ?? 0) + safeCount(count));
            }
            for (const [name, count] of Object.entries(dayRow.skills ?? {})) {
              entry.skills.set(name, (entry.skills.get(name) ?? 0) + safeCount(count));
            }
            let dayCost = 0;
            for (const [model, slot] of Object.entries(dayRow.byModel ?? {})) {
              // Prices the slot at the tier the Host folded in (peak / off-peak),
              // so a historical DeepSeek day is not re-priced at today's tier.
              const amount = priceModelSlot(pricing, slot, model, tier, currency, now);
              if (amount === null) continue;
              entry.cost += amount;
              sessionCost += amount;
              dayCost += amount;
              cost += amount;
              const modelRow = models.get(model) ?? { model, cost: 0, tokens: 0, requests: 0, byDay: new Map() };
              modelRow.cost += amount;
              modelRow.tokens += slotTokens(slot);
              modelRow.requests += 1;
              const modelDay = modelRow.byDay.get(day) ?? { cost: 0, tokens: 0 };
              modelRow.byDay.set(day, { cost: modelDay.cost + amount, tokens: modelDay.tokens + slotTokens(slot) });
              models.set(model, modelRow);
            }
            days.set(day, entry);
            sessionDays.set(day, { tokens: dayTokens, cost: dayCost });
            tokens += dayTokens;
          }
          rows.push({
            id, sessionTokens, sessionCost, lastDay, days: sessionDays,
            title: String(byId[id]?.displayTitle ?? byId[id]?.title ?? id),
          });
        }
        return { days, models, rows, tokens, cost, cacheRead, cacheTotal };
      }, [sessions, tier, currency, pricing, today, ids]);

      const { days, models, rows, tokens, cost, cacheRead, cacheTotal } = agg;
      const now = Date.now();
      const preset = RANGES.find(item => item.key === range) ?? RANGES[1];

      // Calendar window of the selected range, newest first for the session list
      // and oldest → newest for the chart.
      const rangeKeys = [];
      for (let offset = preset.days - 1; offset >= 0; offset -= 1) {
        rangeKeys.push(beijingKey(now - offset * 86400000));
      }
      const inRange = new Set(rangeKeys);

      // One grid of slots for both cards in the row, at one unit: the day ranges
      // draw the days of the window,「今天」draws the hours of the day.
      const heatUnit = preset.days <= 1 ? 'hour' : 'day';
      const week = rangeKeys.map(key => {
        const entry = days.get(key);
        return { key, tokens: safeCount(entry?.tokens), cost: safeCount(entry?.cost) };
      });
      // 「今天」reads the day's hour buckets; resolve them before building the
      // hourly trend slots (a `const` referenced earlier in the same scope
      // throws a TDZ ReferenceError and takes the whole dashboard down).
      const heatDay = rangeKeys[rangeKeys.length - 1];
      const heatEntry = days.get(heatDay);
      const heatHours = heatEntry?.hourRequests;
      const heatTokenHours = heatEntry?.hours;
      const trendSlots = heatUnit === 'hour'
        ? Array.from({ length: 24 }, (unused, hour) => {
          const pad2 = String(hour).padStart(2, '0');
          const tokens = safeCount(heatTokenHours?.[hour]);
          return { key: pad2 + ':00', tokens, cost: 0 };
        })
        : week;
      const rangeTokens = week.reduce((sum, day) => sum + day.tokens, 0);
      const rangeCost = week.reduce((sum, day) => sum + day.cost, 0);
      const rangeCacheRead = rangeKeys.reduce((sum, key) => sum + safeCount(days.get(key)?.cacheRead), 0);
      const rangeCacheTotal = rangeKeys.reduce((sum, key) => sum + safeCount(days.get(key)?.cacheTotal), 0);
      const rangeRequests = rangeKeys.reduce((sum, key) => sum + safeCount(days.get(key)?.requests), 0);

      const tallyOf = field => {
        const out = new Map();
        for (const key of rangeKeys) {
          for (const [name, count] of days.get(key)?.[field] ?? []) {
            out.set(name, (out.get(name) ?? 0) + safeCount(count));
          }
        }
        return [...out].sort((a, b) => b[1] - a[1]).slice(0, 8);
      };
      const toolRows = tallyOf('tools');
      const programRows = tallyOf('programs');
      const skillRows = tallyOf('skills');
      // A dashboard against a Host generation that predates the tallies would
      // otherwise look broken instead of uninformed.
      const tallyPending = toolRows.length === 0 && rangeRequests > 0;

      // The heat strip is the last card still describing the range: 今天 draws
      // hours, the wider ranges draw the days they already cover. It reads
      // request counts (the trend card beside it reads tokens), so both its
      // hourly and its daily reading come from the fold's own counters.
      const requestsByDay = React.useMemo(() => {
        const out = new Map();
        for (const key of rangeKeys) out.set(key, safeCount(days.get(key)?.requests));
        return out;
      }, [days, rangeKeys.join(',')]);
      // Only complain about missing hourly cells when the day really billed
      // something: a quiet day is zero either way, not a stale Host.
      const heatPending = heatUnit === 'hour' && heatEntry?.hasHourRequests !== true
        && safeCount(heatEntry?.requests) > 0;
      const cacheHit = rangeCacheTotal > 0 ? (rangeCacheRead / rangeCacheTotal * 100).toFixed(1) + '%' : '—';

      const modelRows = [...models.values()]
        .map(row => {
          let rangeTokensOfModel = 0, rangeCostOfModel = 0, requests = 0;
          for (const [day, entry] of row.byDay) {
            if (!inRange.has(day)) continue;
            rangeTokensOfModel += entry.tokens;
            rangeCostOfModel += entry.cost;
            requests += 1;
          }
          return { model: row.model, cost: rangeCostOfModel, tokens: rangeTokensOfModel, requests };
        })
        .filter(row => row.cost > 0 || row.tokens > 0)
        .sort((a, b) => b.cost - a.cost)
        .slice(0, 8);

      const needle = query.trim().toLowerCase();
      const sessionRows = rows
        .map(row => {
          let rangeTokensOfSession = 0, rangeCostOfSession = 0, lastDayInRange = '';
          for (const [day, entry] of row.days) {
            if (!inRange.has(day)) continue;
            rangeTokensOfSession += entry.tokens;
            rangeCostOfSession += entry.cost;
            if (day > lastDayInRange) lastDayInRange = day;
          }
          return {
            id: row.id, title: row.title, lastDay: lastDayInRange || row.lastDay,
            sessionTokens: rangeTokensOfSession, sessionCost: rangeCostOfSession,
          };
        })
        .filter(row => row.sessionTokens > 0 || row.sessionCost > 0)
        .filter(row => needle === '' || row.title.toLowerCase().includes(needle))
        .sort((a, b) => (sort === 'tokens'
          ? b.sessionTokens - a.sessionTokens
          : (sort === 'recent' ? (b.lastDay || '').localeCompare(a.lastDay || '') : b.sessionCost - a.sessionCost)));

      const segment = (item) => h('button', {
        key: item.key, type: 'button', className: 'tc-btn',
        'aria-pressed': range === item.key ? 'true' : 'false',
        onClick: () => setRange(item.key),
      }, t(item.label));

      return ReactDOM.createPortal(
        h('div', {
          className: 'tc-overlay-mask tc-surface',
          onMouseDown: (event) => { if (event.target === event.currentTarget) onClose(); },
        },
          h('div', { className: 'tc-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('dashboard') },
            h('div', { className: 'tc-head' },
              h('h2', null, t('dashboard')),
              h('div', { className: 'tc-seg', role: 'group', 'aria-label': t('dashboard') },
                ...RANGES.map(segment)),
              h('button', { className: 'tc-btn', type: 'button', onClick: onClose }, t('close'))),
            h('div', { className: 'tc-tiles' },
              h(Tile, {
                icon: ICON.wallet,
                label: t('quotaTileOf', { source: sourceName(balance.source, t) }),
                value: quotaTileValue(balance, t),
                sub: quotaSubOf(balance, t), tone: 'cost',
                hint: quotaDetail(balance, t),
              }),
              h(Tile, {
                icon: ICON.sessions, label: t('kpiSessions'), value: String(sessionRows.length),
                // Only sessions whose projections are hydrated carry activity, so
                // the tile counts what it actually priced and names the store size.
                sub: rows.length === ids.length ? null : t('kpiSessionsSub', { total: fmtInt(ids.length) }),
              }),
              h(Tile, { icon: ICON.tokens, label: t('kpiTokens'), value: fmtInt(rangeTokens) }),
              h(Tile, { icon: ICON.cost, label: t('kpiCost'), value: money(pricing, rangeCost, currency), tone: 'cost' }),
              h(Tile, { icon: ICON.cache, label: t('kpiCache'), value: cacheHit })),
            h('div', { className: 'tc-grid' },
              h(WeekChartCard, { t, pricing, slots: trendSlots, currency, label: t(preset.label), unit: heatUnit }),
              h(HeatCard, {
                t, unit: heatUnit, keys: rangeKeys,
                hourRequests: heatHours, requestsByDay,
                pending: heatPending, label: t(preset.label),
              }),
              h(BoardCard, { t, pricing, modelRows, currency }),
              h(SessionListCard, {
                t, pricing, rows: rows, sessionRows, currency, openSession, onClose,
                query, setQuery, sort, setSort,
              }),
              h(TallyCard, { t, title: t('tallyTools'), rows: toolRows, pending: tallyPending }),
              h(TallyCard, { t, title: t('tallyPrograms'), rows: programRows, pending: tallyPending }),
              h(TallyCard, { t, title: t('tallySkills'), rows: skillRows, pending: tallyPending })))),
        document.body);
    }

    /**
     * Sidebar-foot button that also owns the portaled dashboard. The button
     * carries the live subscription figure on its right edge, so the quota is
     * visible without opening anything; pressing it refreshes the read while
     * opening the dashboard.
     */
    function OverviewButton({ t, pricing, store, openSession, useSessions, useSessionStatus, modelDirectories, quota, wide }) {
      const open = React.useSyncExternalStore(store.subscribe, store.getSnapshot, () => false);
      const preference = usePrefsOf(pricing);
      const tier = preference.tier;
      const currency = preference.currency;
      const sessions = useOptional(useSessions, s => s);
      const status = useOptional(useSessionStatus, s => s);
      // The composer's own model picker. A blank session records no
      // `modelSelection` event, so the projection is silent exactly where the
      // input box is the only evidence of which plan the next message will bill;
      // this face reads that picker's store instead.
      const composerFace = composerFaceOf(modelDirectories);
      const mainSessionId = currentSessionIdOf(sessions);
      // The gateway's own model → plan map. Read before the route is resolved so
      // the first frame classifies a gateway row by data instead of by its
      // rendered name (which is empty until the catalog loads).
      const quotaSources = useQuotaSources();
      const quotaOf = React.useMemo(
        () => (provider, model) => quotaSourceIn(quotaSources, provider, model),
        [quotaSources],
      );
      const composerKey = React.useSyncExternalStore(
        React.useMemo(() => (mainSessionId === null ? () => () => {} : composerFace(mainSessionId).subscribe),
          [composerFace, mainSessionId]),
        React.useMemo(() => (mainSessionId === null ? () => null : composerFace(mainSessionId).read),
          [composerFace, mainSessionId]),
        () => null,
      );
      const composerRoute = routeOfComposerKey(composerKey);
      // The composer catalog names the platform behind every gateway route, not
      // just the selected one — the only way a running turn's plan is knowable.
      const composerDescribe = React.useMemo(
        () => (mainSessionId === null
          ? undefined
          : (provider, model) => composerFace(mainSessionId).describe?.(provider, model) ?? ''),
        [composerFace, mainSessionId],
      );
      const balance = useQuota(quota);
      const figure = quotaFigure(balance, t);
      // A figure the client remembers from the last load (or one whose refresh
      // just failed) is dimmed rather than hidden: the number is still the best
      // answer available, it is only not confirmed by this session's own read.
      const fresh = balance.cached === true || balance.stale === true ? 'stale' : balance.status;
      // Windows read as three mini gauges — label, percent and a fill that carries
      // the magnitude — so the foot answers "how much is left" at a glance instead
      // of running three numbers together into one string.
      const windows = balance.status === 'ready' && balance.kind === 'windows' && balance.windows.length > 0
        ? balance.windows
        : null;
      // The paid time ends at the declared expiry or, when the vendor exposes
      // none, at the monthly window's reset (never a shorter usage window). That
      // countdown is what "when does my subscription run out" means.
      const cycle = quotaCycleOf(balance);
      const remain = cycle === null ? '' : remainText(cycle.ms, t);
      // The quota answers for the conversation in the main view: while it is
      // working (or waiting on a question, which is not the end of a turn) the
      // route the work is on pays, and only once it is idle does the composer's
      // own choice become the plan the next message will bill. A switch made
      // mid-turn is a promise about the next turn, so it waits.
      //  `null` (nothing known) and `NO_SOURCE` (a gateway with no allowance) both
      // leave the foot without a figure — better blank than another vendor's
      // wallet — but only a real source is remembered, so a new blank session on
      // the same gateway does not fall back to somebody else's plan.
      //
      // The derived answer is settled before it is used: `sessions` and `status`
      // arrive in several passes (list hydration, projection frames, the turn
      // closing), and reading a halfway state paints a figure that lives two
      // frames — the OpenCode flash on a WorkBuddy session.
      // One settler per mount. The resolver reads through a ref so it always sees
      // the current render's snapshot while the committed value survives — that
      // is what makes the debounce work: intermediate snapshots are seen, but
      // only a source that outlives the settle window is ever read and painted.
      const resolveRef = React.useRef(() => sourceOfSessions(sessions, status, null, undefined));
      resolveRef.current = () => sourceOfSessions(sessions, status, composerRoute, composerDescribe, quotaOf);
      const settlerRef = React.useRef(null);
      if (settlerRef.current === null) {
        settlerRef.current = createSourceSettler(() => resolveRef.current(), {
          initial: readStoredSource(),
          materialize: (candidate) => candidate !== null,
        });
      }
      const settler = settlerRef.current;
      const source = React.useSyncExternalStore(settler.subscribe, settler.read, settler.read);

      React.useEffect(() => {
        settler.schedule();
        // A source that was already showable commits synchronously inside
        // `schedule` (notifying subscribers); a deferred one lands on the settle
        // timer and notifies from there, so no extra render is scheduled here.
      }, [settler, sessions, status, composerKey, composerDescribe, quotaOf]);
      React.useEffect(() => () => settler.cancel(), [settler]);
      React.useEffect(() => {
        quota.setSource(source);
        if (source !== null) storeSource(source);
      }, [source, quota]);
      React.useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => { if (event.key === 'Escape') store.set(false); };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
      }, [open, store]);
      const onClose = () => store.set(false);
      const head = h('span', { className: 'tc-entry-head' },
        h('span', { className: 'tc-entry-label' }, t('entry')),
        remain === '' ? null : h('span', {
          className: 'tc-entry-remain', 'data-tone': remainTone(cycle.ms),
          title: t('quotaCycleLine', { time: stampOfMs(cycle.at), left: remain }),
        }, remain));
      const body = figure === ''
        ? null
        : windows === null
          ? h('span', { className: 'tc-entry-quota', 'data-state': balance.status, 'data-fresh': fresh }, figure)
          : h('span', { className: 'tc-entry-gauges', 'data-fresh': fresh },
            windows.map((window) => {
              const percent = Math.round(safeCount(window.percent));
              return h('span', {
                key: window.key, className: 'tc-meter', 'data-tone': windowTone(window.percent),
                title: windowLineOf(window, t),
              },
                h('span', { className: 'tc-meter-head' },
                  h('i', { className: 'tc-meter-label' }, windowName(window, t)),
                  h('b', { className: 'tc-meter-value' }, percent + '%')),
                h('span', { className: 'tc-meter-track', 'aria-hidden': 'true' },
                  h('i', { className: 'tc-meter-fill', style: { width: percent + '%' } })));
            }));
      // The collapsed sidebar is a 36px rail: a two-row card cannot fit, so it
      // collapses to the tightest window plus the countdown, both still live.
      if (wide === false) {
        let tightest = null;
        for (const window of windows === null ? [] : windows) {
          if (tightest === null || window.percent > tightest.percent) tightest = window;
        }
        return h(React.Fragment, null,
          h('button', {
            className: 'tc-btn tc-entry-rail', type: 'button', 'aria-expanded': open ? 'true' : 'false',
            title: quotaDetail(balance, t),
            'aria-label': t('entry') + ' ' + figure,
            onClick: () => { void quota.refresh(true); store.set(!store.getSnapshot()); },
          },
            h('b', { 'data-tone': tightest === null ? 'calm' : windowTone(tightest.percent) },
              tightest === null ? (balance.status === 'ready' ? figure || '—' : '—') : Math.round(safeCount(tightest.percent)) + '%'),
            remain === '' ? null : h('i', { 'data-tone': remainTone(cycle.ms) }, remainCompact(cycle.ms, t))),
          open ? h(OverviewPanel, { t, pricing, sessions, openSession, onClose, tier, currency, quota }) : null);
      }
      return h(React.Fragment, null,
        h('button', {
          className: 'tc-btn tc-entry', type: 'button', 'aria-expanded': open ? 'true' : 'false',
          title: quotaDetail(balance, t),
          onClick: () => { void quota.refresh(true); store.set(!store.getSnapshot()); },
        },
          head,
          body),
        open ? h(OverviewPanel, { t, pricing, sessions, openSession, onClose, tier, currency, quota }) : null);
    }

    // ── §6 composition ───────────────────────────────────────────────────────
    function apply(ctx, pricing) {
      ctx.effect(() => {
        const style = document.createElement('style');
        style.textContent = STYLES;
        style.setAttribute('data-tc-context', '');
        document.head.appendChild(style);
        return () => { style.remove(); };
      }, 'tc-context: styles');
      ctx.effect(() => ctx.locale.register(NS, LOCALE), 'tc-context: dictionaries');
      const t = ctx.locale.bind(NS);
      const uiWorkspace = ctx.get && ctx.get('uiWorkspace');
      const openSession = (id) => {
        try { uiWorkspace?.openSession?.(id); } catch (error) { console.error('[tc-context] openSession failed:', error); }
      };

      const overviewStore = createFlagStore();

      // Subscription balance shown at the sidebar foot; §4b installs its reader.
      const quotaStore = createQuotaStore();
      ctx.effect(() => () => quotaStore.dispose(), 'tc-context: quota store');

      // Gateway model catalog: the settings header chip and the catalog page read
      // one store, so opening either costs one read and shares one paint. The store
      // asks the Host — which answers from the stored list — and follows the
      // background revalidation the Host starts on a stale read.
      const modelsStore = createModelsStore();
      modelsStore.attach((force) => readModelsRoute(force, (url, init) => fetch(url, init)));
      /** Set by the block below; the page reads it at render time, not at register time. */
      let syncIntervalSetting = null;
      ctx.effect(() => () => modelsStore.dispose(), 'tc-context: model catalog store');

      // The sync cadence: one volatile field of this bundle's own Config, reached
      // through `configForms` (the only writer that validates the value, fences it
      // by revision and lands it in the profile). Missing service or namespace →
      // `undefined`, and the page simply renders without that row: a read-only
      // deployment must not look like a broken one.
      //
      // Resolved **lazily, on the first render of the catalog page**, not here.
      // `ctx.inject(['configForms'])` never fired for this chunk: `client.context.js`
      // is loaded through `require.async`, and cordis only runs an `inject` pass for
      // a service that is provided *after* the declaration exists — a late chunk
      // declaring a dependency on a service that already exists just waits forever.
      // `ctx.get` on the root context does see it (it is a provided service, not a
      // per-fiber one), and doing it at render time also covers the ordering where
      // the settings stack finishes loading after we do.
      let syncIntervalResolved = false;
      const intervalSetting = () => {
        if (syncIntervalResolved) return syncIntervalSetting;
        syncIntervalResolved = true;
        const forms = ctx.get && ctx.get('configForms');
        const report = { service: forms === undefined ? 'missing' : typeof forms, namespace: null };
        // One-line self-report: a missing service here is the difference between
        // "this Host has no settings page" and "we looked in the wrong place", and
        // the two look identical on screen. Once per page load, never throws.
        if (forms && typeof forms.get === 'function') {
          try {
            report.namespace = forms.get(MODEL_SYNC_SETTINGS_ENTRY)?.getSnapshot?.()?.status ?? null;
          } catch (error) {
            report.namespace = String(error && error.message ? error.message : error);
          }
        }
        try { window.__DSH_MODELS_INTERVAL__ = report; } catch { /* diagnostics never break the page */ }
        if (!forms || typeof forms.get !== 'function') return null;
        try {
          syncIntervalSetting = createIntervalSetting(forms.get(MODEL_SYNC_SETTINGS_ENTRY), {
            // A saved cadence changes what the background loop does, so refresh the
            // status the row shows: one non-forced read (the Host answers from its
            // own state, no gateway call) is enough.
            onSaved: () => modelsStore.read(false),
          });
        } catch (error) {
          console.error('[tc-context] model sync interval unavailable:', error);
          syncIntervalSetting = null;
        }
        return syncIntervalSetting;
      };
      ctx.effect(() => () => {
        syncIntervalResolved = false;
        syncIntervalSetting?.dispose();
        syncIntervalSetting = null;
      }, 'tc-context: model sync interval setting');

      // 1. Sidebar-foot button; it portals the cross-session dashboard itself,
      //    so no dependency on a root `shell.overlay` declaration timing. The
      //    same button carries the live subscription balance.
      //    `modelDirectories` (the composer's model picker service) is optional:
      //    without it a blank session falls back to its recorded projection, and
      //    a missing service never breaks the foot.
      ctx.effect(() => ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action', id: 'tc-overview', order: 20, locale: NS,
      }, (props) => h(OverviewButton, {
        ...props, t, pricing, store: overviewStore, openSession, quota: quotaStore,
        modelDirectories: ctx.get && ctx.get('modelDirectories'),
      }))), 'tc-context: sidebar button');;

      // 1b. Subscription quota reader. The Host route owns the platform call and
      //     the provider key, so this is one same-origin fetch with no secret in
      //     the page. A missing route (an older Host, or a Host without the
      //     web-server route slot) leaves a plain button: the first read fails
      //     silently and the label stays empty.
      quotaStore.attach((source, force) => readQuotaRoute(source, force, (url, init) => fetch(url, init)));
      ctx.effect(() => () => quotaStore.detach(), 'tc-context: quota reader');
      // 1c. A tab that was hidden (or a laptop that was asleep) fired no interval
      //     for however long it was away, so the figure on screen is hours old by
      //     the time it is looked at again. Re-read on the return instead of
      //     waiting out the next tick; a non-forced read is served from the
      //     Host's own cache when that is still fresh.
      ctx.effect(() => {
        const onVisible = () => {
          if (document.visibilityState === 'visible') void quotaStore.revalidate();
        };
        const onOnline = () => { void quotaStore.revalidate(); };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('online', onOnline);
        return () => {
          document.removeEventListener('visibilitychange', onVisible);
          window.removeEventListener('online', onOnline);
        };
      }, 'tc-context: quota revalidate');

      // 2. Settings → the plugin's one page. Cost preferences (badge / pill /
      //    currency / tier / budget) and the gateway catalog share it: they
      //    answer one question —「这个会话花谁的钱、用的是哪个模型」— so the nav
      //    carries one entry (one id, one icon) instead of two neighbouring ones.
      //    Opening settings at all also mounts the header chip, which is the lazy
      //    trigger of the catalog read; the list paints from cache and the
      //    revalidation happens behind the panel.
      ctx.effect(() => ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section', id: 'turn-cost', order: 30, label: () => t('nav'), locale: NS,
      }, (props) => h(SettingsSection, {
        ...props, pricing, t, catalog: modelsStore, interval: intervalSetting(),
      }))), 'tc-context: settings section');

      ctx.effect(() => ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
        name: 'settings.section.icon', id: 'turn-cost', order: 30, label: () => t('nav'),
      }, (props) => sectionIcon(props === undefined || props === null ? 16 : props.size))), 'tc-context: settings section icon');

      ctx.effect(() => ctx.slots.inject('settings.action', () => ctx.slots.register({
        name: 'settings.action', id: 'tc-models-chip', order: 20, locale: NS,
      }, (props) => h(ModelsChip, { ...props, t, catalog: modelsStore }))), 'tc-context: model catalog chip');
    }

    // `models` exposes the catalog store for the Node-side behavioral test
    // (`test/model-catalog-client.test.js`); the web loader only reads `apply`.
    return {
      apply,
      models: {
        emptyCatalog, readCachedCatalog, writeCachedCatalog, catalogSnapshotOf, readModelsRoute,
        createModelsStore, catalogCaps, compactCapacity, syncAgeLabel,
        ModelsSection, ModelsChip, modelRow,
        // The one writable row on the catalog page: its parser, its store and the
        // bounds it shares with the Host. Exported so the behavior (reject a bad
        // value before the write, save a good one as a nested path op) is testable
        // without a browser.
        createIntervalSetting, parseIntervalSec, ModelsIntervalRow,
        MODELS_INTERVAL_LIMITS, MODELS_INTERVAL_DEFAULT_SEC, MODEL_SYNC_SETTINGS_ENTRY,
        // The gateway's billing-source map (its `/v1/models` rows carry
        // `quota.source`). Exported so the resolver's inputs can be tested without
        // a browser: the foot's source choice depends on it.
        readCachedQuotaSources, writeCachedQuotaSources, loadQuotaSources, quotaSourceIn,
        QUOTA_SOURCE_CACHE_KEY, QUOTA_SOURCE_TTL_MS, QUOTA_SOURCE_FRESH_MS,
      },
    };
  },
});
