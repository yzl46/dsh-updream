import { spawn } from 'node:child_process';

/**
 * 平台积分适配层。
 *
 * 设计目标：**接入哪个平台不该是改代码，而该是填一条配置**。
 * 所以 provider 是纯数据描述（kind + 取数方式 + 取值路径），
 * 插件只负责按 kind 分派。新增平台 = 在 cordis.patch.yml 的 config.providers 里加一项。
 *
 * 支持四种 kind：
 *   cli            跑一个命令，stdout 当 JSON，按 creditsPath 取余额（Updream 就走这条）
 *   command        cli 的别名，语义更清楚
 *   http           打一个 HTTP 接口，按 creditsPath 取余额（自建网关 / 官方余额 API）
 *   deepseekAccount 走 DSH 自己的账号服务 ctx.deepseekAccount.getBalance()
 */

export const DEFAULT_PROVIDERS = [
  {
    id: 'updream',
    label: 'Updream',
    kind: 'cli',
    command: ['updream', 'auth', 'status'],
    // 凭据引用：登录存进 credentials 服务后，这里解析并注入子进程 env（cli.json 作回退）
    apiKeyEnv: 'UPDREAM_API_KEY',
    creditsPath: 'data.credits.balance_credits',
    membershipPath: 'data.credits.membership',
    todayPath: 'data.credits.today_credits',
    unit: '积分',
    timeoutMs: 60000,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    kind: 'deepseekAccount',
    unit: '元',
    enabled: false,
  },
];

/** 按点号路径取嵌套值；取不到返回 undefined（不抛）。 */
export function readPath(value, path) {
  if (!path) return value;
  let cur = value;
  for (const key of String(path).split('.')) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[key];
  }
  return cur;
}

function num(value) {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * 凭据引用解析（照 dsh-omni 的契约，不自己发明）：
 *   - 大写带下划线、以 _API_KEY/_KEY/_TOKEN 结尾 → 是引用名，去 credentials 服务取；
 *   - 否则当作明文 key 本身。
 * 解析出的明文**绝不返回给浏览器、绝不写日志**。
 */
export function isCredentialRef(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw === '') return false;
  return /^[A-Z][A-Z0-9_]*$/.test(raw) && /_API_KEY$|_KEY$|_TOKEN$/.test(raw);
}

export async function resolveCredential(ctx, value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw === '') return '';
  if (!isCredentialRef(raw)) return raw; // 不是引用 → 本身就是 key
  const credentials = (() => { try { return ctx?.get?.('credentials'); } catch { return undefined; } })();
  if (credentials && typeof credentials.resolve === 'function') {
    try {
      const resolved = await credentials.resolve(raw);
      const secret = resolved?.value ?? resolved;
      if (typeof secret === 'string' && secret !== '') return secret;
    } catch { /* 落回环境 */ }
  }
  const fromEnv = process.env[raw];
  return typeof fromEnv === 'string' ? fromEnv : '';
}

/**
 * 把 headers 模板里的 {key} 换成解析后的凭据。
 * 模板形如 { Authorization: 'Bearer {key}' }；`$key` 是凭据引用/明文。
 */
export async function buildHeaders(ctx, template) {
  if (!template || typeof template !== 'object') return {};
  const secret = await resolveCredential(ctx, template.$key ?? '');
  const out = {};
  for (const [name, value] of Object.entries(template)) {
    if (name === '$key') continue;
    out[name] = String(value).replace(/\{key\}/g, secret);
  }
  return out;
}

/** 跑一条命令，收集 stdout/stderr；可写 stdin（登录传 Key 用）。 */
export function runCommand(command, { timeoutMs = 60000, stdin, env } = {}) {
  return new Promise((resolve) => {
    const [executable, ...args] = command;
    let child;
    try {
      child = spawn(executable, args, {
        windowsHide: true,
        env: env ?? process.env,
        stdio: [stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      resolve({ code: -1, stdout: '', stderr: String(error?.message ?? error) });
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* 已退出 */ }
      finish({ code: -1, stdout, stderr: `${stderr}\n[timeout ${timeoutMs}ms]`.trim() });
    }, timeoutMs);

    child.stdout?.on('data', (c) => { stdout += c.toString('utf8'); });
    child.stderr?.on('data', (c) => { stderr += c.toString('utf8'); });
    child.once('error', (error) => finish({ code: -1, stdout, stderr: String(error?.message ?? error) }));
    child.once('close', (code) => finish({ code: code ?? -1, stdout, stderr }));

    if (stdin !== undefined && child.stdin) {
      try { child.stdin.end(stdin); } catch { /* 已关闭 */ }
    }
  });
}

/** 从可能混有日志的 stdout 里取出第一个完整 JSON 对象。 */
export function parseJsonLoose(text) {
  const source = String(text ?? '');
  const at = source.indexOf('{');
  if (at < 0) return undefined;
  // 手动做括号配对：stderr 日志常混进 stdout，JSON.parse 整段不可靠
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = at; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try { return JSON.parse(source.slice(at, i + 1)); } catch { return undefined; }
      }
    }
  }
  return undefined;
}

/**
 * 读一个 provider 的当前积分。
 * 永远返回对象，不抛——一个平台挂掉不该让整个挂件变白屏。
 */
export async function readProvider(ctx, provider) {
  const base = {
    id: provider.id,
    label: provider.label ?? provider.id,
    kind: provider.kind,
    unit: provider.unit ?? '积分',
    at: Date.now(),
  };
  try {
    if (provider.kind === 'deepseekAccount') {
      const account = ctx.get?.('deepseekAccount') ?? ctx.deepseekAccount;
      if (!account?.getBalance) return { ...base, ok: false, error: 'deepseekAccount 服务不可用' };
      const balance = await account.getBalance({ app: 'dsh-updream-credits' });
      const credits = num(balance?.balance) ?? num(balance?.total) ?? num(balance?.amount);
      if (credits === undefined) {
        // 字段名随版本变化，兜底：取对象里第一个数字字段
        const first = balance && typeof balance === 'object'
          ? Object.values(balance).map(num).find((v) => v !== undefined)
          : undefined;
        if (first === undefined) return { ...base, ok: false, error: '余额字段无法识别', raw: balance };
        return { ...base, ok: true, credits: first, raw: balance };
      }
      return { ...base, ok: true, credits, raw: balance };
    }

    if (provider.kind === 'http') {
      // headers 可以是普通对象，也可以是带 {key} 占位的模板（$key 存引用名或明文）
      const headers = await buildHeaders(ctx, provider.headers ?? {});
      const response = await fetch(provider.url, {
        method: provider.method ?? 'GET',
        headers,
        body: provider.body === undefined ? undefined
          : (typeof provider.body === 'string' ? provider.body : JSON.stringify(provider.body)),
        signal: AbortSignal.timeout(provider.timeoutMs ?? 30000),
      });
      const text = await response.text();
      const json = parseJsonLoose(text) ?? text;
      const credits = num(readPath(json, provider.creditsPath));
      if (!response.ok) {
        return { ...base, ok: false, error: `HTTP ${response.status}`, raw: json };
      }
      if (credits === undefined) return { ...base, ok: false, error: '积分字段无法识别', raw: json };
      return { ...base, ok: true, credits, raw: json };
    }

    // cli / command
    const command = Array.isArray(provider.command) ? provider.command.map(String) : [];
    if (command.length === 0) return { ...base, ok: false, error: '未配置 command' };
    // 凭据注入：provider 有 apiKeyEnv（引用名或明文）时，解析后塞进子进程 env。
    // DSH 会剥离凭证型环境变量，所以不能指望全局 env——这里显式注入。
    const env = { ...process.env, ...(provider.env ?? {}) };
    if (provider.apiKeyEnv) {
      const secret = await resolveCredential(ctx, provider.apiKeyEnv);
      const envName = provider.apiKeyEnvName
        || (provider.id === 'updream' ? 'UPDREAM_API_KEY' : `${String(provider.id).toUpperCase()}_API_KEY`);
      if (secret) env[envName] = secret;
    }
    const result = await runCommand(command, {
      timeoutMs: provider.timeoutMs ?? 60000,
      env,
    });
    const json = parseJsonLoose(result.stdout);
    const credits = num(readPath(json, provider.creditsPath));
    if (credits === undefined) {
      const hint = result.code !== 0 ? `命令退出码 ${result.code}` : '积分字段无法识别';
      const detail = (result.stderr || result.stdout || '').trim().slice(-320);
      return { ...base, ok: false, error: hint, detail, raw: json };
    }
    const membership = readPath(json, provider.membershipPath);
    const today = num(readPath(json, provider.todayPath));
    return {
      ...base,
      ok: true,
      credits,
      ...(membership === undefined ? {} : { membership: String(membership) }),
      ...(today === undefined ? {} : { today }),
      raw: json,
    };
  } catch (error) {
    return { ...base, ok: false, error: String(error?.message ?? error) };
  }
}

/** 用 stdin 把 Key 交给 `updream auth login --api-key -`，避免进 shell 历史。 */
export async function loginUpdream(apiKey, { command = ['updream', 'auth', 'login', '--api-key', '-'], timeoutMs = 60000 } = {}) {
  const key = String(apiKey ?? '').trim();
  if (!key) return { ok: false, error: 'API Key 为空' };
  const result = await runCommand(command, { timeoutMs, stdin: `${key}\n` });
  const json = parseJsonLoose(result.stdout);
  if (result.code === 0 && (json === undefined || json.ok !== false)) {
    return { ok: true, raw: json, detail: (result.stdout || result.stderr || '').trim().slice(-320) };
  }
  const error = json?.error?.message ?? json?.message ?? `登录失败（退出码 ${result.code}）`;
  return { ok: false, error: String(error), detail: (result.stderr || result.stdout || '').trim().slice(-320) };
}

/** 规范化用户配置里的 providers，并补上默认项。 */
export function normalizeProviders(config) {
  const configured = Array.isArray(config?.providers) ? config.providers : [];
  const merged = new Map();
  for (const provider of DEFAULT_PROVIDERS) merged.set(provider.id, { ...provider });
  for (const provider of configured) {
    if (!provider || typeof provider !== 'object' || !provider.id) continue;
    const id = String(provider.id);
    const kind = String(provider.kind ?? 'cli');
    merged.set(id, {
      ...merged.get(id),
      ...provider,
      id,
      kind,
      enabled: provider.enabled !== false,
    });
  }
  return [...merged.values()];
}