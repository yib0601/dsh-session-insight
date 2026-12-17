# 会话洞察 —— 实现细节（费用 · 额度 · 模型目录）

## 界面入口概览

| 入口 | 在哪 | 内容 |
|---|---|---|
| 逐轮徽章 | 每条回复的**动作行**（复制 / 点赞 / `用量 … tok` / 时间之后） | 本轮金额，如 `¥0.0182` |
| 会话累计药丸 | 输入框下方状态栏（`1 轮 109 步` / `21.3M tok` 那一行） | 本会话累计金额；设了预算时是 `花费 / 预算` |
| 用量总览 | 侧栏脚「用量总览」（跨会话仪表盘 + 侧栏脚额度卡） | KPI 磁贴 + 卡片 |
| 设置 | 设置 → 费用与模型 | 上半页偏好、下半页网关清单 |

三个金额入口同源同口径：都优先读本插件 Host 侧的 `tcTimeline` 请求日志，**逐请求**按「该请求实际用的模型 + 它发生时刻的高峰/空闲档」计价。

## 逐轮徽章

徽章与用量、时间同排，只显示金额本身；悬浮 `title` 写「本轮消耗」，点击展开明细浮层（沿用 DSH 统计卡的皮肤）：

- 标题行：图标 + 「本轮消耗」+ 金额
- 明细：模型 / 缓存命中率 / 四个 token 桶的**数量 × 官方单价 = 该桶金额** / 计费时段
- 尾注：计价口径（按会话日志逐请求）、官方价目表链接、估算声明

按 **Esc** 或点击外部收起；带键盘焦点环与 `aria-expanded` / `aria-controls`。模型没产出最终回复、因而没有动作行的轮次，徽章回退成该轮末尾独立一行。

## 会话累计药丸

- 只有金额（`¥0.0549`），`title`/`aria-label` 给出轮次与用量。
- 明细浮层：缓存命中率、已计价轮次、总用量、预算与剩余额度（设了预算时）、计价口径。
- **会话预算**（设置 → 费用与模型 → 预算）设成非 0 后：药丸变成 `¥0.72 / ¥1.00` 并带一条细进度条；超支后金额与进度条转红（`--dsw-alias-state-error-primary`），明细里给出「已超出 ¥x」。

## 用量总览（跨会话）

侧栏脚「用量总览」按钮打开全屏总览：

- 标题栏**时间范围**：今天 / 近 7 天 / 近 30 天，作用于 KPI、柱图、热力图、模型榜、排行与会话卡——窗口一律取自所选范围，没有哪张卡自己另开一个时间尺度
- KPI 磁贴：会话数 / 计费 tokens / 估算费用 / 缓存命中。「会话」数的是**所选范围内有用量**的会话，第二行小字给出工作区里的会话总数（只有读进投影的会话才有日志可算，两者可以不等）
- **用量趋势**：Tokens 柱图（高）+ 费用柱图（矮），共用一条轴；「今天」只画 Tokens 一条——Host 按天折钱，没有小时级费用，硬排第二条只会是条假曲线。两张卡与右卡**同一窗口、同一粒度**：近 7 天 / 近 30 天按天，「今天」按小时（24 格，0/6/12/18/23 刻度），所以并排的两张卡说的是同一个区间。卡体吃掉整卡高度（`tc-fill`，两套序列按 1.4 : 1 分掉），柱高是绘图区高度的百分比，切范围只改柱子不改卡片高度。>10 根柱子（近 30 天）时数值标签缩到 8px、列宽不足 150px 时隐藏，读数转到 tooltip 与轴上的首/步进/末刻度；≤10 根时每根柱子都有标签（`52M` / `¥1.52`）。没出量的日子留一条基线残桩（`[data-empty]`），一周只有一天有量时读起来仍是"一周"，而不是一根孤柱
- **活跃热力图**：读的是**请求密度**（每秒/每格落了多少请求），与左边那张读 tokens 的趋势图刻意不同——两张卡画同一个数字是同一张卡画两遍。窗口与粒度跟趋势卡完全对齐：今天按小时（24 格 + 时钟刻度），近 7 天 7 格按天，近 30 天 30 格按天。格子是**撑满卡宽的等分轨道**（`grid-auto-columns:minmax(0,1fr)` + 单行 `1fr`），所以三种范围只有格数不同、整条带子永远填满卡片：7 格是 7 块宽色块，30 格是 30 条细色块。卡底一行写**峰值格**（日期/小时 + 请求数）与图例 少→多。小时格来自 Host 的 `tcActivity.days[day].hourRequests`，只保留最新两天的 24 格；Host 是旧模块世代时这张卡写明"逐小时数据要等 DSH 重启后由 Host 折叠出来"
- **跨会话模型花费**：所有会话按模型聚合的花费榜
- **会话**：可搜索（标题）、按费用 / Tokens / 最近排序的会话卡片，点开直达该会话；同样每页 60 个 +「显示更多」
- **排行**：工具调用排行 / 命令程序排行 / 技能加载，按所选范围聚合各会话日志里的名称计数（Host 侧按天折叠并封顶，Client 只做排序）。Host 是旧模块世代时这三张卡会写明「统计字段要等 DSH 重启后由 Host 折叠出来」，而不是假装没有数据

仪表盘的历史金额**按每笔请求当时的计费时段**计价（Host 在折叠时就按请求时间分成 `peak` / `offPeak` 两个桶），不会因为「打开仪表盘时是高峰」而把整段历史按高峰价重算——DeepSeek 两档差一倍，这个差别在仪表盘上就是成倍的。把偏好里的计费时段定成高峰 / 空闲时，全表统一按该档算（与徽章、药丸一致）。

## 订阅额度（侧栏脚）

侧栏脚「用量总览」是一条两行卡片，直接显示**当前正在用的那个订阅**还剩多少、还够用多少天；点按按钮同时强刷额度并打开总览：

- **跟随供应商，只看 provider**：判定源用请求里记录的 **provider id**（`tcTimeline` 的 `current` / `requests[*]`），不看模型名——同一个 `deepseek-v4.1-flash` 既可能由 DeepSeek 官方平台服务，也可能由 OpenCode 服务，还可能由自建网关转发，只有 provider 能说明**是谁的订阅在扣**。映射：`opencode` / `opencode-go` / `opencode-go-v41` → OpenCode Go；`deepseek` / `deepseek-account` / `deepseek-official` → DeepSeek；`workbuddy` / `workbuddy-shim` → WorkBuddy。provider 完全缺失时只认模型名里的 `OpenCode` 字样。
- **WorkBuddy 是「有额度」的网关，不是 `NO_SOURCE`**：它确实是网关（本机 shim → `copilot.tencent.com`），但那条链只服务**一个账号**，额度是账号级的真事实（积分分包 + 订阅周期）。差别在于令牌只在 shim 手里，所以 Host 读的是 shim 的 `/quota`（`WorkBuddy 额度` 页面承认的正是它），不是腾讯的计费接口。工作端点取 `DSH_SESSION_INSIGHT_WORKBUDDY_QUOTA_URL`，缺省 `http://127.0.0.1:8898/quota`；生产 shim 只在 Vultr 的回环上，本机用一条常驻 SSH 转发（`workbuddy-shim-tunnel.service`）把它搬到 `127.0.0.1:8898`。凭据 ref `WORKBUDDY_SHIM_TOKEN`（即 shim 的 `WORKBUDDY_SHIM_TOKEN`，不是供应商密钥）。
- **WorkBuddy 的窗口与别人不同**：它没有 rolling/weekly/monthly 三档，而是按**积分包分组**（`套餐积分` / `赠送积分` / `加量包` / `奖励积分`），每档给 `percent`、余量与**重置时刻**。所以窗口标签优先用上游 `label`（供应商自己命名的桶），没有 `label` 才回落到内置词表；`plan`（套餐名 + 到期时刻）是唯一诚实倒计时来源，有它就**不再**「取月度窗口的重置」推周期，也不打印那句推断说明；`totals` 给一个跨桶总量（`积分剩 9226 / 12700`）。空分组（没买过加量包：容量 0、包数 0）不画成 0%，直接不列。
- **计费源优先读网关的结构化字段，显示名只是兜底**：`ai-shim` 的 `/v1/models` 每行带 `quota: {source, basis, backends}`（它按该行的 `backends` 判定「哪份订阅在扣」，见 `router/quota_source.py`）。Host 在同一次清单同步里把它收起来（模型条目本身装不下：`llm-pi-ai` 的 schema 不是我们的），随 `GET /dsh-session-insight/models` 的 `quotaSources` 发给页面，页面按 **provider 路由**隔离缓存（同名 `deepseek-v4.1-flash` 在 OpenCode 与网关上是两份不同的订阅，串了就是错账）。判定顺序因此变成：网关的 `quota.source` → provider id 映射表 → 显示名首段。`quota.source` 为 `null` 是「已判定读不到」（`mixed` 多订阅行 / 后端没有额度接口），直接 `NO_SOURCE`，不再去名字里找证据——目录没加载、模型 id 刚出现时名字本来是空的，那时按名字判定就会误报「无额度可查」。
- **一次失败的循环会在 60 秒后自己再看一眼，且永远不会把循环卡死**：`sync.run` 是单飞的——一个永远不 settle 的承诺（凭据服务还没水化时 `credentials.resolve` 就可能这样）会变成之后**每一次**读的答案，清单与 `quotaSources` 一起冻在启动时那次失败上，直到进程重启。所以每轮都有 `CYCLE_TIMEOUT_MS`（90s）截止，超时按 `timeout` 记进 `last` 并清掉在飞的承诺；不健康的轮次再按 60s→120s→240s 封顶 5 分钟退避重试，成功即重置阶梯。启动竞态（凭据未就绪 → 匿名 401）因此一分钟内自愈，而不是等下一个十分钟周期。
- **`/dsh-session-insight/models` 在 `webServer` 一到就登记，不等 `settings`**：这条路由只从 `inject(['settings'])` 里注册时，那一趟没跑就等于路径不存在——GET 走 SPA fallback 回 404，而同一插件的其它路由照常工作，页面只能把它报成错误（DSH 的 web 层对非 GET/HEAD 在匹配前统一回 405，所以「POST 有反应」不代表路由登记成功）。现在由 `createModelsSurface` 先占住路径，未挂载时回 200 + `syncUnavailable: true / reason: 'settings-unavailable'`（可诊断的空白，而不是 404），`settings` 到达后 `mountModelSync` 把同步循环接上去，`quotaSources` 从此有来源。
- **MiniMax Coding Plan（`minimax-cn`）**：Host 直连 `GET https://api.minimaxi.com/v1/api/openplatform/coding_plan/remains`（Bearer 用 `MINIMAX_CN_API_KEY`，与 profile 里 `minimax-cn` provider 的 `apiKeyEnv` 同一把钥匙）。取 `model_remains` 的 `general` 行，`current_interval_remaining_percent` / `current_weekly_remaining_percent` 是**剩余**百分比，Host 换算成已用百分比后落成 `rolling`（5 小时）/ `weekly`（周）两窗，重置时刻取 `end_time` / `weekly_end_time`（epoch ms）。同一 payload 里 `current_*_total_count` / `current_*_usage_count` 实测是 0 而 remaining=100，语义不是已用量，故不采用；`base_resp.status_code` 非 0 按读失败处理。该接口不返回订阅到期/下次续费日，订阅信息另读控制台「套餐管理」同源的 `GET https://api.minimaxi.com/v1/api/openplatform/charge/combo/cycle_audio_resource_package?biz_line=2&cycle_type=1&resource_package_type=7`（同一把 M Plan API Key）。取 `current_subscribe`：套餐名 `current_subscribe_title`；日期按控制台的「下次续费日」口径——有下一周期（`nxt_subscribe_combo_id` 非空且非试用 `combo_type=28`）取 `renewal_trigger_time_ts`，否则取 `current_subscribe_end_time_ts`。该请求失败不影响额度窗口读数，只是没有到期倒计时。
- **额度也可以由网关代读**：配了 `DSH_SESSION_INSIGHT_GATEWAY_URL` 时 Host 先读 `GET /v1/quota?backend=<id>`（Bearer 用 `AI_ROUTER_API_KEY`，与 `ai-router` provider 同一把钥匙），把网关的每后端快照归一成同一 envelope（`via: 'gateway'`）；读不到（网关没这个后端、`supported:false`、HTTP 失败、无密钥）就**逐源回落**到原来的直连端点（`DEEPSEEK_API_KEY` / `OPENCODE_GO_API_KEY` / WorkBuddy shim 的 `/quota`）。这么做的理由是网关本来就持有 WorkBuddy 账号令牌、也本来就是这台机器唯一在说话的对端：本机不必再维护那条 shim 隧道，也不必为每种订阅各配一把供应商密钥；而回落保证网关抖动时卡片不会变白（只会退回旧行为）。
- **网关路由看模型显示名里的平台段**：`ai-router` 这类自建网关是多后端转发层，但它的每一行模型都**锁定单一后端**，而 `host/model-sync/naming.js` 正是把后端写进显示名首段——`<平台> · <计费> · <名字>[ · <窗口>]`。所以 `WorkBuddy · 付费 · DeepSeek-V4.1-Flash · 1M` 这一行确实由 WorkBuddy 账号付费，读 shim 的 `/quota` 是诚实的。判定顺序：provider id 命中映射表 → 显示名首段命中 `workbuddy` / `OpenCode Go` / `OpenCode Zen` → 有 provider 但都不命中则 `NO_SOURCE`。显示名从**输入框模型目录**（`modelDirectories` 服务的 `directoryFor(sessionId).store`，`models[].name`）取，对任意路由都查得到，不限于当前选中项。`platformOfLabel` 只把**首段**当平台：模型名里出现 "WorkBuddy" 字样的第三方模型不会被误判。
- **没有可读额度就不显示**：`OpenRouter` / `SiliconFlow` / `Gemini` / `NVIDIA NIM` 这类后端本插件读不到余量，落到 `NO_SOURCE`：不显示金额、不显示百分比、不算倒计时、**一次额度请求都不发**，只写一行「此供应商无额度可查」，悬浮补一句为什么。绝不借用 OpenCode 的窗口来顶替别人后端的花费。
- **`NO_SOURCE` 不进“记住的源”**：「这条路由没有可读额度」是某一段对话路由的事实，不是下一段对话的偏好。写进 `localStorage` 的只有真额度源；旧版本存下的 `none` 在读取时就被丢掉，否则每个空会话都会一开屏写「此供应商无额度可查」，哪怕输入框选的是可读的套餐。
- **只看主视图那一个会话**：额度回答的是「我正在看的这段对话在花哪份订阅」，所以只认 `retainedBy.mainView > 0` 的那一行，别的会话（后台子 agent、别的 workspace、已归档）再新也不能接管侧栏脚。
- **主视图没有会话就只认记住的源，绝不跨会话猜**：落地页 / 刚开新会话前 `currentSessionIdOf()` 返回 `null`，此时不推导任何源，直接写 `localStorage` 里记住的那个（首帧本来也按它着墨）。不这么做的代价实测过：多个会话并发（一份 `opencode-go`、一份 `ai-router` 上的 WorkBuddy）时「所有会话里时间戳最新的那条路由」每几秒换人，脚标就在 OpenCode 三条计量条和「此供应商无额度可查」之间反复跳——而且那条捷径没传模型显示名，网关路由一律被判成 `NO_SOURCE`。脚标属于整个 app，具体数字只属于一段对话；屏幕上没有对话，就没有比「上次看到的那个」更诚实的答案。
- **会话在跑时用正在跑的模型，跑完才用输入框选的模型**：判定来自 `modelSelection` 投影与 Session UI 状态（`useSessionStatus`）：
  - **运行中** → 取 `lastUsed`（上一笔真实请求用的路由），即 `activeRouteOfSession`。输入框里刚切成 OpenCode 只是**下一轮**的承诺，本轮还在 WorkBuddy 上烧积分，此时切源就会闪出 OpenCode 的窗口。
  - **等待你回答**（`pendingInteraction` 非空，含 DSH 的提问）→ **仍算运行中**。停下来提问不等于结束这一轮，也不是新一轮对话，同一路由继续在付费，所以继续显示正在跑的那份额度。
  - **空闲**（本轮结束、等下一轮或空会话）→ 取 `modelSelection.next ?? lastUsed`，即 `selectedRouteOfSession`：输入框选的那个模型，下一句话就要它付费。
  - 两条路径都回落到 `tcTimeline`（`current` / `requests` 末尾），用于投影还没到达的会话。
- **切源防抖 1.2 秒**：候选源在 `QUOTA_SOURCE_DEBOUNCE_MS`（1200ms）内被反复改写时不提交，只有活下来的那个才真正去读并落画。页面加载、重连、一轮结束这些时刻，会话列表、投影、状态帧是分几趟到达的，中间态都是「看起来像答案」的值——以前的 OpenCode 窗口闪现就是这个中间态被当成答案画了出来。硬约束：`read()` 是 `useSyncExternalStore` 的 `getSnapshot`，**必须引用稳定**，所以只在 `schedule()` 里推进提交值；`null`（无源）与首次落画都立即提交，因为此时没有数字要保、也就没有闪烁可防。首帧只按「记住的源」着墨，绝不采纳可能处于中间态的候选。
- **无源时留白**：拿不到 provider 也没有上次记忆时，卡片**不显示任何数字**（状态 `idle`，`refresh` 直接返回，不读任何源）。这是刻意的——以前路由参数默认 `deepseek`，刷新页面会在会话自己的路由还没到达前先画一次 DeepSeek 钱包，OpenCode 订阅的账户就看到了「DeepSeek 官方额度」。
- **两种「不显示」要分清**：`idle` = 还不知道（等会话路由），`nostore` = 已经知道，且该 provider 本来就没有额度。前者悬浮只有标题，后者给出原因；`NO_SOURCE` 也会被记忆，所以新开空会话仍然不会回落到别的套餐。
- **记住上次的源**：认出的源写进 `localStorage` 的 `dsh-session-insight:quota-source`，新开空会话或刷新时先按它显示，等会话自己的路由到达再覆盖。
- **第一行**：`用量总览` + 右侧倒计时徽标（`剩 12 天`）。倒计时只在供应商**声明了** `plan.expiresAt`，或给出了**月度**额度窗口（`monthly`）时显示：OpenCode Go 的月窗口重置即订阅周期结束，官方 `usage` 接口除这三个窗口的重置时间外不给到期字段，所以周期长度由此推出。短于一个月的窗口只是用量窗口，不能当订阅周期——MiniMax 的 `coding_plan/remains` 只回 5 小时 / 周两档重置时刻，周窗口每 7 天重置一次而月度订阅按续费日扣费，拿周窗口算「剩余天数」会少报二十多天，所以 MiniMax 的周期取订阅接口声明的到期时刻（见下），订阅接口不可用时两档窗口自己的重置倒计时照常显示。不满 1 天给小时、不满 1 小时给分钟，过点写「已到期」。≤7 天转黄、≤3 天转红。悬浮徽标给出确定的日期时刻（如「订阅周期 12-02 23:30 结束（剩 12 天）」）。
- **第二行（OpenCode Go）**：5 小时 / 周 / 月三条**微型计量条**——标签 + 百分比 + 3px 轨道，填充按百分比给长度，≥70% 转黄、≥90% 转红，一眼看出哪档先见底。整卡悬浮给三档全称、百分比、**北京时间重置时间与各档自己的倒计时**（如「本周：已用 37%，11-23 08:00 重置（剩 2 天）」）。侧栏折叠成 36px 导轨时整卡收成一枚小方块：最紧那档的百分比 + 紧凑倒计时（`54%` / `12天`）。
- **仪表盘磁贴**：标题写「OpenCode Go 额度」，主数字是最紧的那档（`月 54%`），副行给倒计时与读取时刻（`剩 12 天 · 23:21 更新`）；三档全量在悬浮明细里。
- **DeepSeek**：官方 `GET https://api.deepseek.com/user/balance`，取每币种 `total_balance` 并保留 `topped_up_balance` / `granted_balance` 拆项。第二行是 `¥19.75`（无周期可算，只有钱包）；悬浮给充值 / 赠送拆项；磁贴同源。
- **先画上次读数，再静默刷新**：每次读数成功都按源写进 `localStorage` 的 `dsh-session-insight:quota-cache`（`{source:{at,snapshot}}`），下次加载（刷新页面、chunk 重新加载、开新会话）先按它把上次的数字画上去，**不发「读取中…」**，同时在后台静默读一次；只有这个源**从来没有过读数**时才显示「读取中…」。缓存的有效期取 5 小时（最短的 5 小时窗口一个周期内必然已重置，更久的百分比描述的是已经结束的周期），并且**任一窗口的重置时刻已过就整条作废**——把上个周期的 47% 画到新周期上比转圈更误导。带过来／刷新失败的数字会降透明度并在悬浮里注明「显示的是上次成功读数，正在后台重试」，不再整卡变成「额度不可用」；`failed` / `loading` / `nostore` / 零余额一律不写缓存。
- **什么时候再读**：客户端每 5 分钟轮询一次；另外标签页从后台回到前台（`visibilitychange` → `visible`）和网络恢复（`online`）各补读一次，避免挂机几小时后看到的还是几小时前的数。这次补读不带 `force`，仍在 Host 的 5 分钟新鲜期内就直接用缓存，不打厂商接口。
- **数据流**：Client 只请求同源路由 `GET /dsh-session-insight/quota?source=<id>`（每 5 分钟一次，点按带 `force=1`）。Host 的 `host/quota.js` 才持有密钥（`credentials` 里的 `DEEPSEEK_API_KEY` / `OPENCODE_GO_API_KEY`，每次读取时解析，不缓存）、发官方请求（OpenCode 每次请求现造 `x-opencode-session` / `x-opencode-request`，12s 超时）、按源缓存 5 分钟。**密钥与官方原始 payload 都不进页面**。
- **异常分支**：读失败（网络、超时、非 2xx）→「额度不可用」；Host 未配置该源密钥 →「未配置密钥」；余额/窗口为 0 →「零余额」。三者都不伪装成 0 消耗。失败不写缓存，下一次轮询／点按会重试；缓存里的上一次成功值继续服务非强制读。
- **无源分支**：既没有会话路由也没有记忆 → 卡片只有标题与按钮，不显示金额、不显示百分比、不发请求。
- **失败是安全的**：Host 没有 `webServer` 或 `credentials` 时不会注册路由，按钮退回普通样式（首读失败即静默），费用与上下文功能完全不受影响。未知 `source` 参数由 Host 直接 400，不会悄悄给成默认源。

## 模型清单自动同步（自建网关）

DSH 只给 **pi-ai 内置目录里的** provider 路由准备运行时模型目录；`ai-router` 这类自建网关不在目录里，于是 profile 里 `models` 声明的那份清单**就是**模型选择器——网关上新了模型、下线了模型、改了上下文窗口，都不会自己出现。设置页的「获取可用模型」能拉一次，但它只把候选递进表单（`id / name / 上下文 / 输出上限`），模态与思考档位会丢，而且要手点保存。

本插件把这一步自动化：

- **查看即读，读即核对**：「设置 → 费用与模型」的模型目录块和设置面板头部的模型 chip 一出现，就先画上次的清单（Host 里已存的 profile 清单 + 本浏览器上次的快照），再让 Host 在后台核对一次网关；核对回来的新清单在下一帧静默换上，这一轮新出现的模型标「新增」。你永远不用等网关。
- 每次打开设置都会触发一次核对（chip 挂在面板头部，所以直接去 DSH 原生的模型页也算），但同一个 `staleMs`（默认 5 分钟）窗口内只核对一次；另有启动后 20 秒 + 兜底轮询。
- **兜底轮询的间隔是设置项，不是启动参数**：设置页模型目录块顶部那一格（`models.syncIntervalSec`，单位秒，默认 600，`0` = 关闭兜底轮询）写的是本 bundle 自己的 Config，`asVolatile` 之后改完由宿主发 `loader/volatile-update`，`mount.js` 的 `applyInterval` 就地换掉 `setInterval` —— 不重启进程。Host 把值夹在 30–86400 秒（一秒一轮就是自己打自己的网关；上限远离 `setInterval` 的 2³¹−1 毫秒溢出）。环境变量 `DSH_SESSION_INSIGHT_MODEL_SYNC_MS` 一旦显式设置就压过它：路由回 `intervalSource: 'env'`，页面把那一格置灰并点名这个变量，而不是让用户改一个不会生效的格子。**未设置**与「设成空串」必须区分开——`Number('')` 是 `0`，照直解析会把默认的十分钟静默读成「关闭轮询」。

两个客户端侧的坑（都实测踩过，改代码的人别重犯）：

- **`client.context.js` 里的 `ctx.inject(['configForms'], …)` 永远不回调**。这个 chunk 是 `require.async` 拉的 late chunk，而 cordis 的 `inject` 只在**服务在该声明之后被 provide**时才跑一次；对一个「已经存在」的服务声明依赖，等于永远等一个已经过去的时刻。表现是页面正常、分区正常、那一行就是不出现，且没有任何报错。正确做法是**渲染时用 `ctx.get('configForms')` 惰性解析一次**（它是 provided service，root ctx 读得到），并缓存在组件外，见 `intervalSetting()`。
- **改完必须重启 Host，`Client` chunk 才会换新**。chunk 按 `rev` 取，而 `rev` 由 Host 在启动时算好；就地改 `client.context.js` 后即使 `?ignoreCache=1` 刷新页面，拿到的仍是旧 bundle（实测旧 285834 字节 vs 新 289056 字节，`rev` 不变）。验证方法：`fetch('plugins/@local/dsh-session-insight/client.context.js?rev=' + 该条目.rev)` 然后检查新符号（如 `syncIntervalResolved`）在不在；不在就是没生效，别在旧 bundle 上抓 bug。
- **状态行取配置值，不取路由的 `intervalMs`**：`intervalMs` 要等下一次读才更新，保存后有一瞬和输入框里的新数字矛盾，看起来像「保存失败了」。
- 核对时逐行生成条目：显示名 `<平台> · <计费> · <名字> · <窗口>`（多供应商自动降级的行写成 `<名字> · <计费>自动降级`）、`input` 模态、`contextWindow` / `maxTokens`、`reasoningEfforts` 与 `effective` 所需的两个 compat 开关；条目上本模块不拥有的字段（例如手动加的请求级图片限额）原样保留。
- 与 profile 里已存的清单**逐条比较**，只有真的不一致才写回；写回走 DSH 的 `settings` 服务（校验条目 → 落盘 profile → 重建 provider 一个事务），所以不打补丁、不改 `node_modules`、不手写 `cordis.patch.yml`。
- 三种情况一个字都不写，保持旧清单：清单拉不到（超时 / 非 2xx / 不是 JSON / 超大）、清单为空、生成的显示名越界（含 router 历史标记 `· Trae` / `· 付费源待命`）。
- 行上没有声明的能力不补不猜：`input` 缺省仍是 `["text"]`，思考档位缺省就不写——把文本模型标成收图会在消息落盘后才被上游拒，比提前拦下更糟。
- 手改过的 `reasoningEfforts`（出现非 canonical 键、或 wire 值与档位不等）视为用户所有：整块保留，同步只刷新它自己生成的字段。

状态与手动触发（同一 Host；不带 `force=1` 时立即回缓存、只在后台核对）：

```bash
curl -s http://127.0.0.1:3080/dsh-session-insight/models | jq .last
curl -s 'http://127.0.0.1:3080/dsh-session-insight/models?force=1' | jq .last
```

关掉/改频率见 README 的环境变量表。**在设置页保存过模型卡之后**（它会把上游 `name` 回写、并按表单重建条目），下一轮同步会把显示名与能力补回来——这段时间里选择器可能短暂显示朴素名字。

## 记忆与笔记：不在本包

本包只做**费用 / 额度 / 模型目录**三块。记忆与笔记都由外部提供，插件不注册相关工具、不带相关界面、不维护相关配置：

- **项目记忆**：`dsh-prime-memory`（profile 里的独立插件行），记忆注入走消息侧，不占系统提示词预算。
- **笔记检索**：笔记仓库自己的 stdio MCP 服务器，工具名 `mcp__notes-search__search_notes`，由 profile patch 里 id `mcp-server-notes-search` 的静态行声明（与 chrome-devtools / codegraph / rea 同形态）。进程拉起、崩溃退避、调用超时、工具注册都归 `mcp-manager` / `mcp-client`；服务器本身是 `<repo>/.notes/mcp_server.py`，内核是同一目录的 `search_core.py`。

**为什么这条 MCP 服务器必须是静态行**：`mcpManager.register()` 只把条目放进 manager 运行时的 `registrations`，那不是 Loader entry，而「插件 → 连接器 → 自定义 MCP 服务器」的取数口径是 `configEditor.configuration().filter(row => row.entry.options.name === '@deepseek-ai/dsh-mcp-manager/server')`——只认静态行。靠动态注册接进来的服务器在界面上**永远不存在**：看不到命令、测不了连通性、关不掉。

## 偏好设置

`设置 → 费用与模型`（插件唯一自有页面，带 ¥ 图标）上半页分组呈现费用偏好：

- **显示**：逐轮费用徽章（开关）、底部会话累计（开关）
- **计价**：金额币种（人民币 / 美元分段控件）、DeepSeek 计费时段（自动按北京时间 / 按高峰 / 按空闲）
- **预算**：会话预算（0 = 不设上限，正数 = 显示 花费/预算 并在超支转红）
- 重置偏好

偏好存在浏览器 `localStorage`（键 `dsh-session-insight:prefs`），不写 Host 配置，也不影响其他客户端。切换币种立即作用于所有金额界面。

## 价格来自哪里

价格表写在 `client.js` 的 `OFFICIAL` 常量中，单位为 **USD / 1,000,000 tokens**，均于 **2026-11-15（GMT+8）** 从各家**官方**价目页核对：

- DeepSeek：<https://api-docs.deepseek.com/quick_start/pricing>（另有官方人民币价 <https://api-docs.deepseek.com/zh-cn/quick_start/pricing>）
- Anthropic：<https://docs.anthropic.com/en/docs/about-claude/pricing>
- OpenAI：<https://platform.openai.com/docs/pricing>
- Google Gemini：<https://ai.google.dev/gemini-api/docs/pricing>

详见 [PRICING.md](PRICING.md)。本插件**不使用** models.dev、pi-ai catalog 等第三方聚合价格。

人民币显示有两条来源，优先级固定：**厂商自己发布人民币刊例价的**（DeepSeek）直接用官方人民币价；**只发布美元价的**（Anthropic / OpenAI / Google）按 `client.js#USD_TO_CNY`（7.2）折算，并在明细里显式标注这是汇率折算、不是厂商人民币价。

## 计算口径

- 用量直接取 DSH 自带的 `deriveTurnTokenUsage()` 结果（`turn-tail` 节点的 `tokenUsage`），包含重试与失败 attempt，精确到 token；本插件不重算会话日志。
- 四个桶分别按各自的官方单价计价；每桶金额由 `桶数量 × 显示币种单价` 得出，徽章明细、Token 统计、费用构成三处用的是同一份数。
- **DeepSeek 高峰/空闲**：官方规定北京时间周一至周五 09:00–12:00、14:00–18:00 为高峰（不含中国法定节假日），空闲价为高峰价一半。会话内的每一笔请求按它自己的时间判档（徽章、药丸、费用卡、逐请求浏览器都如此）；仪表盘是跨会话的按天聚合、请求时间不再保留，所以 Host 在折叠时就把每笔请求分进 `peakBuckets` / `offPeakBuckets`，仪表盘按桶分别计价，历史金额不会被「现在几点」改写。`HOLIDAYS_UTC8`（Host 侧同名常量 `BEIJING_HOLIDAYS`）可按需补充，两处需同时改。
- 一輪若用了多个模型，聚合用量无法按模型拆分：按首个模型计价并用 `≈` 标记。
- 部分 attempt 未上报缓存桶时，未归属的提示词按缓存命中单价计（保守下界），同样用 `≈` 标记。
- 经由网关（`ai-router` / `opencode-go` 等）调用时，官方模型常以版本名出现（如 `deepseek-v4.1-flash`）。插件把官方文档明确认定为同一模型的别名映射到官方价格行；详情里会说明这是**按官方刊例价估算，非实际扣费**。
- 提供方明确标注免费的模型显示 `¥0 · 免费`；价格表未收录的模型显示「价格未知」，**不会**按 `0` 计。会话累计会注明有多少请求未计入。
- 币种只影响显示：`usd` / `cny` 两份金额始终同时保留。

## 视觉约定

所有界面只用宿主语义 token（`--dsw-alias-*` / `--dsw-font-*` / `--dsw-radius-*` / `--dsw-elevation-*`），不写死颜色，浅色与深色主题都成立。数据色用宿主的 `--dsw-alias-chart-system / chart-tools / chart-messages` 与 `state-*`。分段控件的选中态用 `--dsw-alias-button-primary-fill` + `--dsw-alias-label-primary-foreground` —— 不要用 `--dsw-alias-brand-primary`（深色主题里它是近白色 `#f9fafb`，会造成白底白字）。

## 不包含

- 子 Agent 会话的费用（只统计当前会话的轮次；仪表盘按会话聚合时也只读各会话自己的日志）。
- 联网搜索 / 文件解析 / OCR / TTS 等按次计费项。
- Batch / Flex / Priority 等非标准计费档；一律按 Standard 同步档。
- 网关/转售商（OpenRouter、Groq 等）的价格：没有单一第一方刊例价。
- **上下文明细**：会话「上下文」页签、`/context` 弹窗、右侧栏 Context 页签、逐条目估价（系统提示词分区、每个工具定义各自的 token 与正文）都已整体移除。DSH 自带的上下文用量读数照常可用，本包不再提供第二份。

## 价格过期怎么办

官方价目会变。更新 `client.js` 顶部 `OFFICIAL` 表中对应模型的数字，并同步修改 `docs/PRICING.md` 的核对日期与徽章明细里的 `date`（`client.js` 中 `t('source', { date: ... })`）。修改后刷新页面即可生效（无需重启 DSH）。

> 改了 `client.context.js` 记得 `touch client.js`：Host 只监听入口文件，静态包按 rev（mtime）作 URL，rev 不变浏览器会继续用 `immutable` 缓存的旧 chunk。
