/**
 * model-sync × dsh-hmr 事务边界：定时器若在 HMR 事务内创建，写回会永久失败。
 *
 * 为什么单独一个文件：本用例要替换 `globalThis.fetch` 并长期挂两个轮询 loop，
 * 与 `model-sync.test.js` 里的其它用例放在同一进程会互相干扰（旧 loop 会在别人的
 * 断言窗口里继续写）。`node --test` 每个文件一个进程，隔离是免费的。
 *
 * 真实故障（2026-11-27 实测，生产 DSH 上持续 11 小时）：
 *   宿主写设置 → `dsh-hmr.runExclusive()` 事务内 reconcile → 把本插件重新挂起来 →
 *   `start()` 在**事务内**建定时器。`AsyncLocalStorage` 顺着异步资源传染，此后每轮
 *   `settings.update()` 都撞 `HMR transactions cannot be nested`；`syncedAt` 冻结、
 *   `stale` 永真，profile 里的模型清单从此不再跟随网关（而网关侧一切正常）。
 *
 * Run: node --test test/
 */
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import test from 'node:test';

import { MODELS_PATH, createModelsSurface, mountModelSync } from '../host/model-sync/mount.js';

/** 复刻 dsh-hmr 的事务：串行执行，并用 ALS 标记「正在事务内」。 */
function hmrTransaction() {
  const executing = new AsyncLocalStorage();
  let ops = Promise.resolve();
  return {
    executing,
    runExclusive(operation) {
      if (executing.getStore()) return Promise.reject(new Error('HMR transactions cannot be nested'));
      const task = ops.then(() => executing.run(true, operation));
      ops = task.catch(() => {});
      return task;
    },
  };
}

/** 一个够用的假 Host：settings（写即事务）、credentials、webServer。 */
function makeHost(hmr) {
  const routeProfile = {
    displayName: 'AI Router',
    api: 'anthropic-messages',
    baseURL: 'https://gw.example',
    apiKeyEnv: 'AI_ROUTER_API_KEY',
    models: [{ id: 'kimi-k3', name: 'Kimi-K3' }],
  };
  const descriptor = {
    ns: 'llm-pi-ai',
    user: { providers: { 'ai-router': routeProfile } },
    value: { providers: { 'ai-router': routeProfile } },
  };
  const writes = [];
  const routes = new Map();
  const scoped = {
    get: (name) => ({
      settings: {
        describe: () => [descriptor],
        // 真实实现里 settings.update 内部就是一次 HMR 事务（dsh-config-editor）。
        update: async (ns, patch) => {
          await hmr.runExclusive(async () => {
            const models = patch.providers['ai-router'].models;
            writes.push({ ns, ids: models.map((model) => model.id) });
            routeProfile.models = models;
          });
        },
      },
      credentials: { resolve: async () => ({ value: 'sk-live' }) },
      webServer: { register: (definition) => { routes.set(definition.path, definition); return () => {}; } },
    })[name],
    // effect 必须真的执行回调：路由就是在 scoped.effect 里注册的（`() => {}` 会让路由永远不存在）。
    effect: (callback) => { const dispose = callback(); return typeof dispose === 'function' ? dispose : () => {}; },
    logger: { info: () => {}, warn: () => {} },
  };
  return { scoped, writes, routes };
}

const OPTIONS = {
  enabled: true,
  settingsNs: 'llm-pi-ai',
  routes: ['ai-router'],
  intervalMs: 25,
  bootMs: 0,
  staleMs: 0,
  retryMs: 10,
  retryMaxMs: 10,
};

const SURFACE = () => ({ path: MODELS_PATH, attach() {}, get mounted() { return true; } });

test('a timer created inside an HMR transaction still writes the catalog back', async () => {
  const hmr = hmrTransaction();
  const { scoped, writes } = makeHost(hmr);

  // 网关清单可改：第一轮补上 hmodel；remount 前再加一条，保证第二轮**确实有差异要写**
  // （没有差异时 `unchanged` 本来就不写盘，测不出毒化）。
  const listing = {
    data: [
      { id: 'hmodel', name: 'HungerG', backends: ['qoder'], billing: 'free', context_window: 1_000_000 },
      { id: 'kimi-k3', name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 },
    ],
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(listing), {
    status: 200, headers: { 'content-type': 'application/json' },
  });

  let loop;
  let loop2;
  try {
    // 冷启动：事务外挂载（DSH 正常启动就是这样，锚点在这一刻建好）。
    loop = mountModelSync(scoped, { ...OPTIONS }, SURFACE());
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.ok(writes.length >= 1, '冷启动的正常写回发生了');

    // 只让**被 remount 的那个 loop** 承压：先停掉冷启动那一个，否则它自己的定时器会
    // 继续写盘，让「写回发生」这件事变得与第二个 loop 无关（假绿）。
    loop.stop();
    await new Promise((resolve) => setTimeout(resolve, 20));

    // 故障路径：网关多了一条，同时宿主在 HMR 事务内把插件重新挂起来。
    listing.data.push({ id: 'glm-5.4', name: 'GLM-5.4', backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 });
    const before = writes.length;
    await hmr.runExclusive(async () => { loop2 = mountModelSync(scoped, { ...OPTIONS }, SURFACE()); });

    await new Promise((resolve) => setTimeout(resolve, 150));

    assert.ok(writes.length > before,
      `事务内 remount 之后，定时器仍必须能把清单写回 profile（writes=${JSON.stringify(writes)} last=${JSON.stringify(loop2.sync.last)}）`);
    assert.notEqual(loop2.sync.last?.reason, 'write-failed',
      `写回不能被 HMR 事务上下文毒化，实际 last=${JSON.stringify(loop2.sync.last)}`);
    assert.equal(String(loop2.sync.last?.detail ?? '').includes('cannot be nested'), false,
      '不再出现 HMR transactions cannot be nested');
  } finally {
    loop?.stop();
    loop2?.stop();
    globalThis.fetch = originalFetch;
  }
});

test('an HMR remount with a fresh Cordis service proxy reuses the claimed route', async () => {
  // Cordis 4's ctx.get() returns a new traceable Proxy on every read, so comparing
  // webServer by === across two mounts always says "new server". The registry must
  // compare the underlying raw service: otherwise the remount re-registers the same
  // path (duplicate exact route), the new loop never attaches, and disposing the old
  // instance clears the handler's handle — leaving /models on settings-unavailable.
  const SURFACE_KEY = Symbol.for('dsh-session-insight.model-sync.surface');
  delete globalThis[SURFACE_KEY];

  const routeProfile = {
    displayName: 'AI Router',
    api: 'anthropic-messages',
    baseURL: 'https://gw.example',
    apiKeyEnv: 'AI_ROUTER_API_KEY',
    models: [{ id: 'kimi-k3', name: 'Kimi-K3' }],
  };
  const descriptor = {
    ns: 'llm-pi-ai',
    user: { providers: { 'ai-router': routeProfile } },
    value: { providers: { 'ai-router': routeProfile } },
  };
  const routes = new Map();
  let registrations = 0;
  const rawWebServer = {
    register(definition) {
      if (routes.has(definition.path)) throw new Error(`webserver: duplicate exact route "${definition.path}"`);
      registrations += 1;
      routes.set(definition.path, definition);
      return () => { routes.delete(definition.path); };
    },
  };
  const makeScope = () => {
    const disposers = [];
    const scoped = {
      get(name) {
        if (name === 'webServer') {
          // Cordis 4's traceable proxy exposes the raw service under this symbol.
          return new Proxy(rawWebServer, {
            get: (target, prop, receiver) => (prop === Symbol.for('cordis.original')
              ? target : Reflect.get(target, prop, receiver)),
          });
        }
        if (name === 'settings') {
          return { describe: () => [descriptor], update: async () => {} };
        }
        if (name === 'credentials') return { resolve: async () => ({ value: 'sk-live' }) };
        return undefined;
      },
      effect(callback) { const dispose = callback(); if (typeof dispose === 'function') disposers.push(dispose); },
      logger: { info: () => {}, warn: () => {} },
    };
    return { scoped, dispose() { while (disposers.length > 0) disposers.pop()(); } };
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [
    { id: 'kimi-k3', name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 },
  ] }), { status: 200, headers: { 'content-type': 'application/json' } });

  const first = makeScope();
  const second = makeScope();
  let loop1;
  let loop2;
  try {
    loop1 = mountModelSync(first.scoped, { ...OPTIONS, intervalMs: 0 });
    assert.equal(registrations, 1, 'first mount claims the path once');
    assert.equal(routes.has(MODELS_PATH), true);

    // DSH HMR order: the new module attaches first, the old instance disposes after.
    loop2 = mountModelSync(second.scoped, { ...OPTIONS, intervalMs: 0 });
    assert.equal(registrations, 1, 'remount reuses the claimed route instead of registering a duplicate');
    first.dispose();

    const response = await routes.get(MODELS_PATH).resource(new Request(`http://127.0.0.1${MODELS_PATH}`));
    const body = await response.json();
    assert.equal(body.syncUnavailable, undefined, 'the route stays mounted after the old instance disposes');
    assert.equal(body.route, 'ai-router');
    assert.equal(body.count, 1);
    assert.equal(body.intervalMs, 0, 'the handler answers with the new mount options');
  } finally {
    loop1?.stop();
    loop2?.stop();
    globalThis.fetch = originalFetch;
    delete globalThis[SURFACE_KEY];
  }
});

test('the clean scope survives a remount instead of being rebuilt inside the transaction', async () => {
  // 直接钉住那条不变量本身：锚点必须跨 remount 复用同一个实例。
  // 若哪天有人把它改成模块级常量（HMR 换模块后就换实例）或在挂载时新建，这里会红。
  const hmr = hmrTransaction();
  const { scoped } = makeHost(hmr);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [
    { id: 'kimi-k3', name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 },
  ] }), { status: 200, headers: { 'content-type': 'application/json' } });

  const key = Symbol.for('dsh-session-insight.model-sync.clean-scope');
  let a;
  let b;
  try {
    a = mountModelSync(scoped, { ...OPTIONS, intervalMs: 0 }, SURFACE());
    const first = globalThis[key];
    assert.notEqual(first, undefined, '锚点挂在 globalThis 上（跨 HMR 换模块存活）');

    await hmr.runExclusive(async () => {
      b = mountModelSync(scoped, { ...OPTIONS, intervalMs: 0 }, SURFACE());
    });
    assert.equal(globalThis[key], first, '事务内 remount 复用同一个锚点实例，不新建');
  } finally {
    a?.stop();
    b?.stop();
    globalThis.fetch = originalFetch;
  }
});

test('a poisoned anchor heals itself once a clean caller arrives', async () => {
  // 边界情况：插件**第一次**挂载就发生在 HMR 事务内（进程里跑着旧代码，随后 HMR 换模块，
  // 新模块首次 mount 落在事务里）。那时建出来的锚点自带脏 store，且 AsyncResource 无法就地
  // 洗白。要求是：撞到 `cannot be nested` 就当轮丢弃锚点，下一次从干净上下文（HTTP 读请求
  // 的 handler 天然干净）进来时重建，写回恢复 —— 而不是永久坏掉。
  //
  // 注意必须走 `cycleInCleanScope()` 那条真实路径（即路由的 force=1），直接用 `sync.run()`
  // 会绕过 cleanScope，测不出任何东西（这条断言曾被这样写成假绿）。
  const hmr = hmrTransaction();
  const { scoped, writes, routes } = makeHost(hmr);

  // 每次读都带一条新模型 → 每一轮都真有差异要写（否则 unchanged 会掩盖毒化）。
  let generation = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    generation += 1;
    return new Response(JSON.stringify({ data: [
      { id: 'kimi-k3', name: 'Kimi-K3', backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 },
      { id: `gen-${generation}`, name: `Gen ${generation}`, backends: ['workbuddy'], billing: 'paid', context_window: 1_000_000 },
    ] }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  const key = Symbol.for('dsh-session-insight.model-sync.clean-scope');
  // 走 `mountModelSync` 自己注册的那条路由：只有它带 `force=1`（真的跑一轮 cycle）。
  // `createModelsSurface` 的 handler 只读缓存、不触发 cycle，用它测不出毒化。
  const read = (port) => routes.get(MODELS_PATH).resource(
    new Request(`http://127.0.0.1:${port}${MODELS_PATH}?force=1`),
  );

  let loop;
  try {
    delete globalThis[key];
    // 事务内首次挂载：不传 surface → mountModelSync 自己注册带 force=1 的路由；
    // intervalMs > 0 才会走 start() → cleanTimer() → 建锚点。
    await hmr.runExclusive(async () => {
      loop = mountModelSync(scoped, { ...OPTIONS, intervalMs: 1000 });
      assert.notEqual(globalThis[key], undefined, '前提：事务内挂载确实缓存了一个锚点');
      // 在事务内读一次（脏上下文）→ 这一轮的写被挡下，自愈应丢弃锚点。
      await read(0);
    });
    assert.equal(loop.sync.last?.detail?.includes?.('cannot be nested') ?? false, true,
      `前提成立：脏锚点这一轮写不进去（last=${JSON.stringify(loop.sync.last)}）`);
    assert.equal(globalThis[key], undefined,
      '自愈必须把被毒化的锚点丢掉，否则链路永久坏');

    // 干净上下文再读一次：锚点重建，写回恢复。
    const before = writes.length;
    await read(0);
    assert.ok(writes.length > before, '自愈后的干净读能把清单写回');
    assert.notEqual(loop.sync.last?.reason, 'write-failed', `last=${JSON.stringify(loop.sync.last)}`);
  } finally {
    loop?.stop();
    globalThis.fetch = originalFetch;
  }
});
