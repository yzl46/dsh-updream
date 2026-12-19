import { spawn } from 'node:child_process';
import { readFileSync, existsSync, renameSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

import {
  normalizeProviders,
  readProvider,
  loginUpdream,
  parseJsonLoose,
} from './lib/providers.js';
import { cliStatus, installCli, officialUrl, defaultInstallDir } from './lib/cli.js';
import { loadSettings, saveSettings } from './lib/store.js';
import { estimate, checkLimit, parseGenerateArgs } from './lib/pricing.js';
import { parseResult } from './lib/results.js';
import { resolveTrack, popTrack, importTrack, resolveMv, resolveLyric } from './lib/sound.js';

export const name = 'dsh-updream';
export const inject = ['tools'];

const HERE = dirname(fileURLToPath(import.meta.url));
const ROUTE_PREFIX = '/dsh-updream';
const HISTORY_LIMIT = 40;
const SNAPSHOT_TTL_MS = 15_000;

/** 允许直接取用的静态资源（防目录穿越：只认白名单文件名）。 */
const ASSETS = {
  'musume.svg': 'image/svg+xml; charset=utf-8',
  'musume-avatar.svg': 'image/svg+xml; charset=utf-8',
  'musume-avatar.png': 'image/png',
  'musume.png': 'image/png',
  'icon.svg': 'image/svg+xml; charset=utf-8',
};

/**
 * Updream 全模态创作接入 + 多平台积分挂件（Host 半身）。
 *
 * 三件事：
 *  1. 把 `updream` 命令透传给模型（原有能力，不变）。
 *  2. 维护「各平台积分」快照 + 「每次生成消耗了多少」的记账，供右下角挂件显示。
 *  3. 暴露少量 HTTP 路由给浏览器半身：状态、刷新、面板内登录、登出。
 *
 * 不在插件里替模型决定生成什么——生成扣积分，数量与模型由调用方确认。
 */
export function apply(ctx, config = {}) {
  const executable = typeof config.executable === 'string' && config.executable.trim()
    ? config.executable.trim()
    : 'updream';
  // 安装成功后指向新落地的 exe，让「装完即用」不必等重启
  let activeExe = executable;
  const installPackage = typeof config.installPackage === 'string' && config.installPackage.trim()
    ? config.installPackage.trim()
    : undefined;
  const defaultTimeoutMs = Number.isFinite(config.defaultTimeoutMs)
    ? config.defaultTimeoutMs
    : 600000;
  const providers = normalizeProviders(config);

  const log = (message) => {
    try { ctx?.logger?.info?.(`[dsh-updream] ${message}`); } catch { /* 日志不能影响工具调用 */ }
  };
  const warn = (message) => {
    try { ctx?.logger?.warn?.(`[dsh-updream] ${message}`); } catch { /* 同上 */ }
  };

  const disposers = [];
  const register = (definition) => {
    try {
      disposers.push(ctx.tools.register(definition));
    } catch (error) {
      warn(`failed to register ${definition.name}: ${String(error?.message ?? error)}`);
    }
  };

  // ── 积分状态（内存缓存；会话日志不是真源，这里只是展示用的派生状态）──
  const state = {
    snapshots: new Map(),   // providerId -> { ok, credits, at, ... }
    history: [],            // [{ at, providerId, delta, label }]
    results: [],            // [{ at, kind, model, urls, credits }] 最近生成成果（桌宠提醒用）
    selected: typeof config.selected === 'string' ? config.selected : 'updream',
  };

  const providerById = (id) => providers.find((p) => p.id === id) ?? providers[0];

  async function snapshotOf(provider, { force = false } = {}) {
    const cached = state.snapshots.get(provider.id);
    if (!force && cached && Date.now() - cached.at < SNAPSHOT_TTL_MS) return cached;
    const next = await readProvider(ctx, provider);
    state.snapshots.set(provider.id, next);
    return next;
  }

  async function snapshotAll({ force = false } = {}) {
    const enabled = providers.filter((p) => p.enabled !== false);
    await Promise.all(enabled.map((p) => snapshotOf(p, { force })));
    return snapshotAllSync();
  }

  function snapshotAllSync() {
    return providers
      .filter((p) => p.enabled !== false)
      .map((p) => state.snapshots.get(p.id))
      .filter(Boolean);
  }

  function pushHistory(entry) {
    state.history.unshift(entry);
    if (state.history.length > HISTORY_LIMIT) state.history.length = HISTORY_LIMIT;
  }

  /** 生成的消耗是一次「前后快照之差」，所以要先有前值。 */
  async function creditsBefore(providerId = state.selected) {
    const provider = providerById(providerId);
    if (!provider || provider.enabled === false) return undefined;
    const snapshot = await snapshotOf(provider, { force: true });
    return snapshot?.ok ? snapshot.credits : undefined;
  }

  async function creditsAfter(providerId, before) {
    const provider = providerById(providerId);
    if (!provider || before === undefined) return;
    const snapshot = await snapshotOf(provider, { force: true });
    if (!snapshot?.ok) return;
    const delta = Math.round((before - snapshot.credits) * 100) / 100;
    if (delta !== 0) {
      pushHistory({
        at: Date.now(),
        providerId: provider.id,
        delta,
        unit: snapshot.unit ?? provider.unit ?? '积分',
        label: provider.label ?? provider.id,
      });
    }
  }

  // 凭据引用名：登录把 Key 存进 DSH credentials 服务，调用时解析后注入子进程 env。
  // 这样 Key 不落我们的文件；DSH 会剥离凭证型 env，所以必须显式注入，不能指望全局 env。
  // CLI 自身仍读 ~/.updream/cli.json 作回退（面板登录也会顺带写它，standalone 用得上）。
  const UPDREAM_CRED_REF = 'UPDREAM_API_KEY';
  async function cliEnv() {
    const env = { ...process.env };
    try {
      const credentials = (() => { try { return ctx.get?.('credentials'); } catch { return undefined; } })();
      if (credentials && typeof credentials.resolve === 'function') {
        const resolved = await credentials.resolve(UPDREAM_CRED_REF);
        const secret = resolved?.value ?? resolved;
        if (typeof secret === 'string' && secret) env.UPDREAM_API_KEY = secret;
      }
    } catch { /* 无凭据服务 → 回退 cli.json，不阻断 */ }
    return env;
  }

  /** 运行 `updream <args>`，返回 { code, stdout, stderr }。 */
  const run = async (args, timeoutMs, stdin) => {
    const env = await cliEnv();
    return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(activeExe, args, {
        windowsHide: true,
        env,
        stdio: [stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      reject(error);
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };

    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* 已退出 */ }
      finish(reject, new Error(
        `updream 超过 ${Math.round(timeoutMs / 1000)} 秒未返回。生成任务可能仍在服务端运行，`
        + '可用 updream task wait 继续等待，不要重复提交（会重复扣积分）。'));
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr?.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.once('error', (error) => finish(reject, error));
    child.once('close', (code) => finish(resolve, { code, stdout, stderr }));
    if (stdin !== undefined && child.stdin) {
      try { child.stdin.end(stdin); } catch { /* 已关闭 */ }
    }
    });
  };

  /** 统一输出：优先给 stdout 的 JSON，失败时把 stderr 一并带上。 */
  const format = ({ code, stdout, stderr }) => {
    const out = stdout.trim();
    const err = stderr.trim();
    const parts = [];
    if (out) parts.push(out);
    if (code !== 0) parts.push(`[退出码 ${code}]`);
    if (err) parts.push(`[stderr]\n${err}`);
    return parts.join('\n') || `updream 无输出（退出码 ${code}）`;
  };

  const renderText = (_args, value) => [{ type: 'text', text: String(value) }];

  /**
   * 从 generate 的 stdout 里取成果（桌宠「生成完成提醒」的数据源）。
   * 解析逻辑在 lib/results.js（可单测）；这里只负责存进 state。
   */
  function recordResult(args, stdout) {
    const entry = parseResult(stdout, args[1]);
    if (!entry) return null;
    state.results.unshift(entry);
    if (state.results.length > 12) state.results.length = 12;
    return entry;
  }

  register({
    name: 'updream',
    description: [
      '调用 Updream 全模态创作 CLI，输出稳定 JSON。',
      '',
      '命令通过 args 原样透传，常用：',
      '- ["auth","status"] 查登录状态、会员与积分余额',
      '- ["project","list","--human"] 列项目；["project","create","--name","X","--use"] 新建并设为当前',
      '- ["model","list","--type","image","--human"] 看可用模型与参数（type: image/video/text/audio/music）',
      '- ["canvas","inspect"] 汇总画布节点与连线',
      '- ["asset","upload","<本地路径>"] 上传素材，返回可用于生成的 url',
      '- ["generate","image","--new-node","--model","<key>","--prompt","...","--wait"] 生成图片',
      '- ["generate","video","--new-node","--model","<key>","--prompt","...","--param","duration=5","--wait"]',
      '- ["generate","music","--new-node","--model","music-2.6-free","--prompt","...","--wait"]',
      '- ["task","wait","<task_id>"] 等待任务（只读，不取消）',
      '',
      '规则：',
      '- 生成会消耗积分。批量生成前先确认模型与数量，不要凭猜测提交。',
      '- 带 --wait 时给足超时；若返回 TASK_TIMEOUT，任务仍在跑，用 task wait 继续，不要重新提交。',
      '- 网页画布不会实时刷新，生成后让用户刷新页面；project open 可拿到项目网址。',
      '- 输出里的 api_key 已脱敏，不要把完整密钥写进任何文件或回复。',
      '- 每次 generate 结束后插件会自动对比前后余额，把消耗显示在右下角挂件里，无需额外查询。',
    ].join('\n'),
    parameters: {
      type: 'object',
      properties: {
        args: {
          type: 'array',
          items: { type: 'string' },
          description: 'updream 子命令与参数，例如 ["generate","image","--new-node","--model","qwen-image-3.0","--prompt","一只橘猫","--wait"]',
        },
        timeoutMs: {
          type: 'number',
          description: '本次调用超时（毫秒）。视频/音乐生成建议 600000 以上。',
        },
      },
      required: ['args'],
    },
    output: { schema: { type: 'string' }, render: renderText },
    async execute(input) {
      const args = Array.isArray(input?.args) ? input.args.map(String) : [];
      if (args.length === 0) return 'updream: 需要至少一个参数，例如 ["auth","status"]';
      const timeoutMs = Number.isFinite(input?.timeoutMs) ? input.timeoutMs : defaultTimeoutMs;

      // ── 生成类命令：套用面板默认参数 → 估算积分 → 按上限拦截 ──
      let effective = args;
      const notes = [];
      if (args[0] === 'generate') {
        const parsed = parseGenerateArgs(args);
        if (parsed && parsed.kind !== 'text') {
          const settings = loadSettings();
          const dflt = settings.defaults?.[parsed.kind] ?? {};
          // 面板默认只在 agent **没显式传**时补：显式传的永远赢
          const have = new Set();
          for (let i = 2; i < args.length; i += 1) {
            if (String(args[i]) === '--model') { have.add('model'); i += 1; continue; }
            if (String(args[i]) === '--param' && args[i + 1]) {
              const eq = String(args[i + 1]).indexOf('=');
              if (eq > 0) have.add(String(args[i + 1]).slice(0, eq));
              i += 1;
            }
          }
          const extra = [];
          const applied = [];
          if (dflt.model && !have.has('model')) {
            extra.push('--model', String(dflt.model));
            applied.push(`model=${dflt.model}`);
            parsed.model = dflt.model;
          }
          for (const key of ['ratio', 'image_resolution', 'image_quality', 'resolution',
            'duration', 'aspect_ratio', 'bitrate_mode', 'output_format', 'mode', 'format']) {
            const v = dflt[key];
            if (v != null && v !== '' && !have.has(key)) {
              extra.push('--param', `${key}=${v}`);
              applied.push(`${key}=${v}`);
              let pv = v;
              if (typeof pv === 'string' && /^-?\d+(\.\d+)?$/.test(pv)) pv = Number(pv);
              parsed.params[key] = pv;
            }
          }
          if (extra.length) {
            effective = [args[0], args[1], ...extra, ...args.slice(2)];
            notes.push(`已套用面板默认：${applied.join('，')}`);
          }
          if (parsed.model) {
            const est = estimate(parsed.kind, parsed.model, parsed.params);
            const verdict = checkLimit(est, settings.creditLimit, settings.allowUnknownPrice);
            if (verdict.action === 'block') {
              return JSON.stringify({
                ok: false,
                blocked: true,
                reason: verdict.reason === 'over'
                  ? `估算消耗 ${verdict.credits} 积分，超过面板上限 ${verdict.limit}。未提交，不扣积分。`
                  : '该模型无官方价格表，且面板设置为「无价格表时拦截」。',
                model: parsed.model, kind: parsed.kind, estimate: est,
              }, null, 1);
            }
            if (est.ok) notes.push(`估算约 ${est.credits} 积分${est.notes?.length ? `（${est.notes.join('，')}）` : ''}`);
            else notes.push('该模型无官方价格表，未估算');
          }
        }
      }

      log(`run ${effective.slice(0, 4).join(' ')}`);

      // 只有生成类命令才记账：其它命令不扣积分，白测一次余额没意义还慢
      const isGenerate = args[0] === 'generate';
      let before;
      if (isGenerate) {
        try { before = await creditsBefore(); } catch { before = undefined; }
      }

      const result = await run(effective, timeoutMs);

      if (isGenerate && before !== undefined) {
        try {
          await creditsAfter(state.selected, before);
          const last = state.history[0];
          if (last) notes.push(`实际消耗 ${Math.abs(last.delta)} 积分`);
        } catch { /* 记账失败不影响返回 */ }
      }
      // 成果记录（桌宠提醒）：只有 --wait 且 completed 才有 result_urls
      if (isGenerate) {
        try { recordResult(effective, result.stdout); } catch { /* 提醒失败不影响生成返回 */ }
      }
      const out = format(result);
      return notes.length ? `${out}\n\n[积分] ${notes.join('；')}` : out;
    },
  });

  register({
    name: 'updream_status',
    description: '查 Updream 登录状态、会员等级与积分余额。生成前先看一眼余额。',
    parameters: {},
    output: { schema: { type: 'string' }, render: renderText },
    async execute() {
      const result = await run(['auth', 'status'], 60000);
      try {
        const json = parseJsonLoose(result.stdout);
        const credits = json?.data?.credits;
        if (credits) state.snapshots.set('updream', { ...state.snapshots.get('updream'), ok: true, credits: Number(credits.balance_credits), at: Date.now(), unit: '积分', id: 'updream', label: 'Updream', kind: 'cli', membership: credits.membership });
      } catch { /* 展示用，失败忽略 */ }
      return format(result);
    },
  });

  // ---- the skill ------------------------------------------------------
  try {
    const skills = ctx.get?.('skills');
    if (skills && typeof skills.register === 'function') {
      const content = readFileSync(join(HERE, 'skills', 'updream-cli', 'SKILL.md'), 'utf8');
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
      const body = frontmatter === null ? content : content.slice(frontmatter[0].length).trim();
      const description = frontmatter === null
        ? 'Updream CLI 操作'
        : (/\bdescription:\s*(.+)/.exec(frontmatter[1])?.[1] ?? 'Updream CLI 操作')
          .replace(/^["']|["']$/g, '');
      disposers.push(skills.register({
        name: 'updream-cli',
        description,
        content: body,
        invocation: 'auto',
      }));
      log('skill registered: updream-cli');
    }
    else {
      log('skills service unavailable; updream-cli skill not registered');
    }
  }
  catch (error) {
    warn(`skill registration failed: ${String(error?.message ?? error)}`);
  }

  // ── 浏览器半身的后端 ──────────────────────────────────────────────
  // 用 ctx.inject 而不是对象级 inject：没有 webServer 的 profile（纯 CLI）里
  // 工具照常可用，只是没有挂件。
  ctx.inject(['webServer'], (webCtx) => {
    const send = (res, status, body, type = 'application/json; charset=utf-8') => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      // Buffer / Uint8Array 原样发出；只有对象才 JSON.stringify。
      // 上一版对 Buffer 也 stringify，SVG 变成 {"type":"Buffer",…}，<img> 拿到的不是图片
      // ——这才是「桌宠显示异常」的根因（当时只验了 200+大小，没看 content-type，验证太弱）。
      if (body instanceof Uint8Array || Buffer.isBuffer?.(body)) res.end(body);
      else if (typeof body === 'string') res.end(body);
      else res.end(JSON.stringify(body));
    };

    /** 回环 + 同源校验：挂件能读写余额与 Key，不能对任意站点开放。 */
    const trusted = (req) => {
      try {
        const rejection = webCtx.get?.('connection')?.requestRejection?.(req);
        if (rejection) return false;
      } catch { /* 旧版没有这个方法，落到下面的轻校验 */ }
      const host = String(req.headers?.host ?? '');
      const hostname = host.replace(/^\[/, '').split(':')[0].split(']')[0];
      const loopback = ['127.0.0.1', 'localhost', '::1', ''].includes(hostname);
      const origin = req.headers?.origin;
      if (origin) {
        try {
          const originUrl = new URL(origin);
          if (originUrl.protocol === 'dsh-app:') return true;
          return loopback && originUrl.host === host;
        } catch { return false; }
      }
      return loopback;
    };

    const readBody = (req, limit = 64 * 1024) => new Promise((resolve) => {
      let raw = '';
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > limit) { req.destroy(); resolve(undefined); return; }
        raw += chunk.toString('utf8');
      });
      req.on('end', () => resolve(parseJsonLoose(raw) ?? {}));
      req.on('error', () => resolve(undefined));
    });

    const payload = () => ({
      ok: true,
      selected: state.selected,
      providers: providers.map((p) => ({ id: p.id, label: p.label ?? p.id, kind: p.kind, enabled: p.enabled !== false, unit: p.unit ?? '积分' })),
      snapshots: snapshotAllSync(),
      history: state.history,
      results: state.results,
      cli: state.cli ?? null,
      // 一键安装的官方来源（版本/直链）；本地包路径降为离线备选，来自 config
      install: {
        official: officialUrl({ baseUrl: config.installBaseUrl, version: config.installVersion }) ?? '',
        version: config.installVersion ?? '0.2.0',
        defaultPackage: installPackage ?? '',
      },
      settings: loadSettings(),
      asset: `${ROUTE_PREFIX}/assets/musume.svg`,
    });

    const refreshCli = async () => {
      try {
        state.cli = await cliStatus(executable);
      } catch (error) {
        state.cli = { installed: false, error: String(error?.message ?? error), path: executable, exeDir: defaultInstallDir() };
      }
      return state.cli;
    };
    refreshCli();

    const routes = [];
    const route = (path, handler) => {
      routes.push(webCtx.webServer.register({ path: `${ROUTE_PREFIX}${path}`, handler }));
    };

    route('/api/state', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const url = new URL(req.url, 'http://local');
      if (url.searchParams.get('refresh') === '1') {
        try { await snapshotAll({ force: true }); } catch { /* 保留旧快照 */ }
      }
      return send(res, 200, payload());
    });

    route('/api/refresh', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      try { await snapshotAll({ force: true }); } catch { /* 单平台失败已在 snapshot 里记录 */ }
      return send(res, 200, payload());
    });

    route('/api/select', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const body = await readBody(req);
      const id = String(body?.id ?? '');
      if (!providers.some((p) => p.id === id)) return send(res, 400, { ok: false, error: '未知 provider' });
      state.selected = id;
      return send(res, 200, payload());
    });

    // 面板内登录：Key 存进 DSH credentials 服务（主，不落我们的文件），
    // 顺带交给 CLI 写 cli.json 作 standalone 回退。Key 走 stdin 不进 shell 历史、不落日志。
    route('/api/login', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const body = await readBody(req);
      const apiKey = typeof body?.apiKey === 'string' ? body.apiKey : '';
      if (!apiKey.trim()) return send(res, 400, { ok: false, error: 'API Key 为空' });
      // 1) 存进 credentials（面板登录的正解；调用时 cliEnv 解析注入）
      let stored = false;
      try {
        const credentials = (() => { try { return ctx.get?.('credentials'); } catch { return undefined; } })();
        if (credentials && typeof credentials.set === 'function') {
          await credentials.set(UPDREAM_CRED_REF, apiKey.trim());
          stored = true;
        }
      } catch (error) {
        warn(`credentials.set failed: ${String(error?.message ?? error)}`);
      }
      // 2) 交给 CLI 写 cli.json（standalone 回退；失败不阻断，因为 credentials 已存）
      const result = await loginUpdream(apiKey, {
        command: [activeExe, 'auth', 'login', '--api-key', '-'],
      });
      if (!result.ok && !stored) return send(res, 400, { ok: false, error: result.error, detail: result.detail });
      const provider = providerById('updream');
      const snapshot = await snapshotOf(provider, { force: true });
      return send(res, 200, {
        ok: true,
        stored,
        detail: result.detail,
        snapshot,
        state: payload(),
      });
    });

    // 登出：credentials 服务（登录主存的就是它）与 cli.json 两边都要清，
    // 只清一边会留下「点了清除却仍显示已登录」的假状态。
    route('/api/logout', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const done = [];
      try {
        const credentials = (() => { try { return ctx.get?.('credentials'); } catch { return undefined; } })();
        if (credentials && typeof credentials.unset === 'function') {
          await credentials.unset(UPDREAM_CRED_REF);
          done.push('凭据服务已清除');
        }
      } catch (error) {
        warn(`credentials.unset failed: ${String(error?.message ?? error)}`);
      }
      try {
        const file = join(homedir(), '.updream', 'cli.json');
        if (existsSync(file)) {
          renameSync(file, `${file}.bak-${Date.now()}`);
          done.push('cli.json 已备份移除');
        }
      } catch (error) {
        return send(res, 500, { ok: false, error: String(error?.message ?? error) });
      }
      if (!done.length) return send(res, 404, { ok: false, error: '没有找到已保存的 Key' });
      state.snapshots.delete('updream');
      return send(res, 200, { ok: true, detail: done.join('；'), state: payload() });
    });

    route('/api/cli/status', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const cli = await refreshCli();
      return send(res, 200, { ok: true, cli });
    });

    // 一键安装：默认从官方 CDN 下载并做 SHA256 校验；本地包只是离线备选。
    // 这条路由会把 exe 放进 PATH 目录，所以必须过信任栅栏，且只接受白名单官方域 + 校验通过。
    route('/api/cli/install', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const body = await readBody(req);
      const source = {};
      if (typeof body?.path === 'string' && body.path.trim()) source.path = body.path.trim();
      else if (typeof body?.url === 'string' && body.url.trim()) source.url = body.url.trim();
      // 都为空 → installCli 走官方 CDN（默认路径，别人电脑上也用这条）
      log(`cli install requested (${source.path ? 'local package' : source.url ? 'custom url' : 'official default'})`);
      const result = await installCli(source, {
        baseUrl: config.installBaseUrl,
        version: config.installVersion,
        allowedHosts: config.installAllowedHosts,
      });
      await refreshCli();
      if (result.ok && result.path) {
        activeExe = result.path;   // 装完即用，不必等重启
      }
      return send(res, result.ok ? 200 : 400, { ...result, cli: state.cli });
    });

    const serveAsset = (filename) => (req, res) => {
      const type = ASSETS[filename];
      if (!type) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
      try {
        send(res, 200, readFileSync(join(HERE, 'assets', filename)), type);
      } catch {
        send(res, 404, 'not found', 'text/plain; charset=utf-8');
      }
    };

    // ── 桌宠点击音效 ──────────────────────────────────────────
    // 支持 HTTP Range：<audio>.currentTime 定位需要 206 分段响应，否则部分内核拒跳转。
    // range 按参数传入（不用共享变量——并发请求会串）。
    const serveAudio = (res, filePath, type, rangeHeader) => {
      let st;
      try { st = statSync(filePath); } catch { return send(res, 404, 'not found', 'text/plain; charset=utf-8'); }
      const total = st.size;
      const m = /bytes=(\d*)-(\d*)/.exec(String(rangeHeader || ''));
      if (m) {
        let start = m[1] ? Number(m[1]) : 0;
        let end = m[2] ? Number(m[2]) : total - 1;
        if (!Number.isFinite(start) || start < 0) start = 0;
        if (!Number.isFinite(end) || end >= total) end = total - 1;
        if (start > end) return send(res, 416, 'range not satisfiable', 'text/plain; charset=utf-8');
        res.writeHead(206, {
          'Content-Type': type,
          'Content-Length': String(end - start + 1),
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        });
        return res.end(readFileSync(filePath).subarray(start, end + 1));
      }
      res.writeHead(200, {
        'Content-Type': type, 'Content-Length': String(total),
        'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
      });
      return res.end(readFileSync(filePath));
    };
    route('/api/sound', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const track = resolveTrack(loadSettings(), join(HERE, 'assets', 'sound'));
      if (!track) return send(res, 404, { ok: false, error: '没有可用音轨' });
      return serveAudio(res, track.path, track.contentType, req.headers?.range);
    });
    route('/api/sound/pop', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const p = popTrack(join(HERE, 'assets', 'sound'));
      if (!p) return send(res, 404, { ok: false, error: '没有摸头音' });
      return serveAudio(res, p.path, p.contentType, req.headers?.range);
    });
    route('/api/sound/import', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method not allowed' });
      const body = await readBody(req);
      const result = await importTrack(body?.path);
      if (!result.ok) return send(res, 400, result);
      // 存到歌单：追加一项，索引指向它
      const settings = loadSettings();
      const playlist = [...(settings.sound?.playlist ?? [])];
      playlist.push({
        name: result.name,
        audio: result.audio,
        mv: result.mv ?? null,
        lyric: result.lyric ?? null,
        lyricSource: result.lyricSource ?? null,
      });
      const idx = playlist.length - 1;
      const saved = saveSettings({ sound: { playlist, playlistIndex: idx } });
      return send(res, 200, {
        ok: true, name: result.name, audio: result.audio,
        mv: result.mv ?? null, lyric: result.lyric ?? null, lyricSource: result.lyricSource ?? null,
        index: idx, settings: saved.settings,
      });
    });
    // 歌单：GET 读，POST 保存（增删改、切索引）
    route('/api/sound/playlist', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      if (req.method === 'POST') {
        const body = await readBody(req);
        const patch = { sound: {} };
        if (Array.isArray(body?.playlist)) patch.sound.playlist = body.playlist;
        if (Number.isFinite(body?.playlistIndex)) patch.sound.playlistIndex = body.playlistIndex;
        const saved = saveSettings(patch);
        return send(res, 200, { ok: true, settings: saved.settings });
      }
      const s = loadSettings();
      return send(res, 200, { ok: true, playlist: s.sound?.playlist ?? [], index: s.sound?.playlistIndex ?? 0, mode: s.sound?.mode });
    });
    // 当前曲目的 MV（视频文件，若有）
    route('/api/sound/mv', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const mv = resolveMv(loadSettings());
      if (!mv) return send(res, 404, { ok: false, error: '当前曲目无 MV' });
      return serveAudio(res, mv.path, mv.contentType, req.headers?.range);
    });
    // 当前曲目的歌词
    route('/api/sound/lyric', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const l = resolveLyric(loadSettings());
      return send(res, 200, { ok: true, lyric: l ?? null });
    });
    // 模型与参数选项（面板/选择器下拉框的数据源）。CLI 是唯一权威来源，
    // 缓存 10 分钟；拉不到就回退到随包发布的 lib/models.json 快照。
    // `updream model list`（不传 --type）一次返回全部五类，按类型分组。
    let modelsCache = null;
    let modelsAt = 0;
    const slimOf = (arr) => (arr ?? []).map((m) => ({
      value: m.value, label: m.label,
      resolutions: m.resolutions, qualities: m.qualities, durations: m.durations,
      aspect_ratios: m.aspect_ratios, bitrate_modes: m.bitrate_modes,
      output_formats: m.output_formats, modes: m.modes, audio_formats: m.audio_formats,
      default_resolution: m.default_resolution, default_ratio: m.default_ratio,
      default_duration: m.default_duration, default_format: m.default_format,
      min_tier: m.min_tier,
    }));
    const getModels = async () => {
      if (modelsCache && Date.now() - modelsAt < 600000) return modelsCache;
      const result = await run(['model', 'list'], 90000).catch(() => null);
      const json = result ? parseJsonLoose(result.stdout) : null;
      const dd = json?.data;
      if (dd && (dd.image?.models || dd.video?.models)) {
        modelsCache = {
          image: slimOf(dd.image?.models),
          video: slimOf(dd.video?.models),
          music: slimOf(dd.music?.models),
          audio: slimOf(dd.audio?.models),
          text: slimOf(dd.text?.models),
        };
        modelsAt = Date.now();
        return modelsCache;
      }
      try {
        modelsCache = JSON.parse(readFileSync(join(HERE, 'lib', 'models.json'), 'utf8'));
        modelsAt = Date.now();
      } catch { modelsCache = {}; }
      return modelsCache;
    };

    route('/api/models', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const url = new URL(req.url, 'http://local');
      const kind = url.searchParams.get('kind');
      const grouped = await getModels();
      if (kind) return send(res, 200, { ok: true, models: grouped[kind] ?? [] });
      return send(res, 200, { ok: true, models: grouped });
    });

    route('/api/settings', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      if (req.method === 'POST') {
        const body = await readBody(req);
        const result = saveSettings(body);
        if (!result.ok) return send(res, 500, { ok: false, error: result.error });
        return send(res, 200, { ok: true, settings: result.settings });
      }
      return send(res, 200, { ok: true, settings: loadSettings() });
    });

    // 试算：面板改参数时实时显示估算积分
    route('/api/estimate', async (req, res) => {
      if (!trusted(req)) return send(res, 403, { ok: false, error: 'forbidden' });
      const body = await readBody(req);
      const kind = String(body?.kind ?? '');
      const model = String(body?.model ?? '');
      if (!kind || !model) return send(res, 400, { ok: false, error: '需要 kind 与 model' });
      const est = estimate(kind, model, body?.params ?? {});
      const settings = loadSettings();
      return send(res, 200, { ok: true, estimate: est, verdict: checkLimit(est, settings.creditLimit, settings.allowUnknownPrice), limit: settings.creditLimit });
    });

    route('/assets/musume.svg', serveAsset('musume.svg'));
    route('/assets/musume-avatar.svg', serveAsset('musume-avatar.svg'));
    route('/assets/musume-avatar.png', serveAsset('musume-avatar.png'));

    // 启动时先抓一次，挂件打开就有数
    snapshotAll({ force: true }).catch(() => {});

    disposers.push(() => { for (const dispose of routes) { try { dispose?.(); } catch { /* 忽略 */ } } });
  });

  log(`using executable: ${executable}; providers: ${providers.map((p) => p.id).join(', ')}`);
  return () => {
    for (const dispose of disposers) {
      try { dispose?.(); } catch { /* 卸载失败不影响其他工具 */ }
    }
  };
}