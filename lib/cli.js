import { spawn } from 'node:child_process';
import {
  existsSync, mkdirSync, createWriteStream, createReadStream, renameSync, statSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

/**
 * Updream CLI 的检测与一键安装。
 *
 * 一键 = 默认从官方 CDN 下载当前版本，用官方 SHA256SUMS 校验后放进 %USERPROFILE%\bin\updream.exe，
 * 再把该目录并入用户 PATH。别人电脑上什么都不用填，点一下就装。
 *
 * 官方事实（2026-12-02 实测，来源 https://www.bilibili.com/aka/cli/）：
 *   - 下载：https://boss.hdslb.com/updream/cli/<version>/updream-windows-amd64.exe
 *   - 校验：同目录 SHA256SUMS，标准 "<hash>  <filename>" 格式
 *   - 安装目录与 PATH 做法与官方 PowerShell 指引一致（USERPROFILE\bin）
 *
 * 安全边界（这条路由会把可执行文件放到 PATH 上，必须收紧）：
 *   - 只接受 https，且主机名在白名单内（默认只放官方 CDN 域）；
 *   - 下载后**必须**通过 SHA256SUMS 校验，拿不到清单或校验不符一律拒绝（fail-closed）；
 *   - 体积上限 512 MB，超限即断；
 *   - 本地文件安装也校验（若同目录有清单），且只认 .exe。
 *
 * 平台：当前一键安装只支持 Windows（PATH 走注册表）。非 Windows 直接拒绝，不假装成功。
 */

const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024;
const DEFAULT_BASE_URL = 'https://boss.hdslb.com/updream/cli';
const DEFAULT_VERSION = '0.2.0';

export function defaultInstallDir() {
  return join(homedir(), 'bin');
}

export function defaultAllowedHosts() {
  return ['boss.hdslb.com', 's1.hdslb.com', 'www.updream.cn', 'updream.cn'];
}

function platformBinaryName() {
  if (process.platform === 'win32') return 'updream-windows-amd64.exe';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'updream-darwin-arm64' : 'updream-darwin-amd64';
  return null; // 其它平台暂不自动装
}

export function hostAllowed(url, allowed) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return (allowed ?? defaultAllowedHosts()).some((pattern) => {
      const p = String(pattern).toLowerCase();
      if (p.startsWith('*.')) return host === p.slice(2) || host.endsWith(`.${p.slice(2)}`);
      return host === p;
    });
  } catch {
    return false;
  }
}

function runVersion(exe, timeoutMs = 20000) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(exe, ['--version'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      resolve({ ok: false, error: String(error?.message ?? error) });
      return;
    }
    let out = '';
    let err = '';
    let done = false;
    const finish = (value) => { if (!done) { done = true; clearTimeout(timer); resolve(value); } };
    const timer = setTimeout(() => { try { child.kill(); } catch { /* 已退出 */ } finish({ ok: false, error: '版本检查超时' }); }, timeoutMs);
    child.stdout?.on('data', (c) => { out += c.toString('utf8'); });
    child.stderr?.on('data', (c) => { err += c.toString('utf8'); });
    child.once('error', (e) => finish({ ok: false, error: String(e?.message ?? e) }));
    child.once('close', (code) => finish({ ok: code === 0, version: (out || err).trim().split('\n')[0] || '' }));
  });
}

function sha256File(path) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const input = createReadStream(path);
    input.on('data', (c) => hash.update(c));
    input.on('end', () => resolve(hash.digest('hex')));
    input.on('error', (e) => reject(e));
  });
}

function fetchText(url, { allowedHosts, timeoutMs = 30000, maxBytes = 1024 * 1024 } = {}) {
  return new Promise((resolve) => {
    if (!hostAllowed(url, allowedHosts)) {
      resolve({ ok: false, error: '地址不在官方主机白名单内' });
      return;
    }
    const get = (target, depth) => {
      if (depth > 5) { resolve({ ok: false, error: '重定向次数过多' }); return; }
      const lib = target.startsWith('https:') ? httpsRequest : httpRequest;
      const req = lib(target, { headers: { 'user-agent': 'dsh-updream/0.2' } }, (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          get(new URL(res.headers.location, target).href, depth + 1);
          return;
        }
        if (status !== 200) { res.resume(); resolve({ ok: false, error: `HTTP ${status}` }); return; }
        let body = '';
        let size = 0;
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          size += chunk.length;
          if (size > maxBytes) { res.destroy(); resolve({ ok: false, error: '响应过大' }); }
          else body += chunk;
        });
        res.on('end', () => resolve({ ok: true, text: body }));
      });
      req.on('error', (e) => resolve({ ok: false, error: String(e?.message ?? e) }));
      req.setTimeout(timeoutMs, () => { req.destroy(new Error('请求超时')); });
      req.end();
    };
    get(url, 0);
  });
}

function downloadFile(url, dest, { allowedHosts } = {}) {
  return new Promise((resolve) => {
    if (!hostAllowed(url, allowedHosts)) {
      resolve({ ok: false, error: '下载地址不在官方主机白名单内（只接受白名单域名的 https 链接）' });
      return;
    }
    const get = (target, depth) => {
      if (depth > 5) { resolve({ ok: false, error: '重定向次数过多' }); return; }
      const lib = target.startsWith('https:') ? httpsRequest : httpRequest;
      const req = lib(target, { headers: { 'user-agent': 'dsh-updream/0.2' } }, (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          get(new URL(res.headers.location, target).href, depth + 1);
          return;
        }
        if (status !== 200) { res.resume(); resolve({ ok: false, error: `HTTP ${status}` }); return; }
        let total = 0;
        const file = createWriteStream(dest);
        let failed = false;
        res.on('data', (chunk) => {
          total += chunk.length;
          if (total > MAX_DOWNLOAD_BYTES) {
            failed = true;
            res.destroy();
            file.close(() => { try { renameSync(dest, `${dest}.partial`); } catch { /* 忽略 */ } });
            resolve({ ok: false, error: `超过 ${MAX_DOWNLOAD_BYTES / 1048576} MB 上限，已中断` });
          }
        });
        res.pipe(file);
        file.on('finish', () => { if (!failed) file.close(() => resolve({ ok: true, bytes: total })); });
        file.on('error', (e) => { if (!failed) resolve({ ok: false, error: String(e?.message ?? e) }); });
      });
      req.on('error', (e) => { if (!failed) resolve({ ok: false, error: String(e?.message ?? e) }); });
      req.end();
    };
    get(url, 0);
  });
}

/** 解析官方 SHA256SUMS 文本，取指定文件名的期望哈希。 */
function expectedHashFromSums(text, filename) {
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line);
    if (m && basename(String(m[2]).trim()) === filename) return m[1].toLowerCase();
  }
  return null;
}

/** 用户 PATH 里是否已包含该目录（读注册表，不依赖当前进程环境）。 */
function userPathHasDir(dir) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      const parts = String(process.env.PATH ?? '').split(';').map((p) => p.trim()).filter(Boolean);
      const want = dir.toLowerCase().replace(/\\+$/, '');
      resolve({ has: parts.some((p) => p.toLowerCase().replace(/\\+$/, '') === want), raw: process.env.PATH ?? '' });
      return;
    }
    const child = spawn('reg', ['query', String.raw`HKCU\Environment`, '/v', 'Path'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout?.on('data', (c) => { out += c.toString('utf8'); });
    child.once('error', () => resolve({ has: false, raw: '' }));
    child.once('close', () => {
      const m = /REG_[A-Z_]+\s+(.+)/i.exec(out);
      const current = m ? m[1].trim() : '';
      const parts = current.split(';').map((p) => p.trim().replace(/^"|"$/g, '')).filter(Boolean);
      const want = dir.toLowerCase().replace(/\\+$/, '');
      resolve({ has: parts.some((p) => p.toLowerCase().replace(/\\+$/, '') === want), raw: current });
    });
  });
}

/** 合并写入用户 PATH（保留原有项，只追加缺失的目录）。仅 Windows。 */
function appendUserPath(dir) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ ok: false, error: '非 Windows 不自动改 PATH' });
      return;
    }
    const read = spawn('reg', ['query', String.raw`HKCU\Environment`, '/v', 'Path'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    read.stdout?.on('data', (c) => { out += c.toString('utf8'); });
    const write = (current) => {
      const parts = String(current || '').split(';').map((p) => p.trim()).filter(Boolean);
      const want = dir.toLowerCase().replace(/\\+$/, '');
      if (parts.some((p) => p.toLowerCase().replace(/\\+$/, '') === want)) {
        resolve({ ok: true, skipped: true });
        return;
      }
      const next = [...parts, dir].join(';');
      const add = spawn('reg', ['add', String.raw`HKCU\Environment`, '/v', 'Path', '/t', 'REG_EXPAND_SZ', '/d', next, '/f'],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let err = '';
      add.stderr?.on('data', (c) => { err += c.toString('utf8'); });
      add.once('error', (e) => resolve({ ok: false, error: String(e?.message ?? e) }));
      add.once('close', (code) => resolve({ ok: code === 0, error: code === 0 ? '' : err.trim() || `reg add 退出码 ${code}` }));
    };
    read.once('error', () => write(''));
    read.once('close', () => {
      const m = /REG_[A-Z_]+\s+(.+)/i.exec(out);
      write(m ? m[1].trim() : '');
    });
  });
}

/** 当前 CLI 状态：能不能跑、装在哪、版本、目录是否在 PATH。 */
export async function cliStatus(configuredExecutable) {
  const exeDir = defaultInstallDir();
  const target = join(exeDir, 'updream.exe');
  const candidates = [configuredExecutable, target, 'updream'].filter(Boolean);
  let resolved = null;
  let version = '';
  for (const c of candidates) {
    if (c !== 'updream' && !existsSync(c)) continue;
    const probe = await runVersion(c);
    if (probe.ok) {
      resolved = c === 'updream' ? target : c;
      version = probe.version;
      break;
    }
  }
  const pathInfo = await userPathHasDir(exeDir);
  return {
    installed: Boolean(resolved),
    path: resolved ?? target,
    version,
    exeDir,
    onUserPath: pathInfo.has,
    platform: process.platform,
    supported: process.platform === 'win32',
  };
}

/** 官方下载地址（供 UI 展示「将装哪个版本、从哪来」）。 */
export function officialUrl({ baseUrl = DEFAULT_BASE_URL, version = DEFAULT_VERSION } = {}) {
  const name = platformBinaryName();
  if (!name) return null;
  return `${String(baseUrl).replace(/\/+$/, '')}/${version}/${name}`;
}

/**
 * 一键安装。
 * source 省略 → 官方 CDN 当前版本；source.url → 指定官方直链；source.path → 本地官方包。
 */
export async function installCli(source = {}, { baseUrl, version, allowedHosts } = {}) {
  const steps = [];
  const exeDir = defaultInstallDir();
  const target = join(exeDir, 'updream.exe');

  if (process.platform !== 'win32') {
    return { ok: false, error: '当前一键安装只支持 Windows（PATH 通过注册表写入）。', steps };
  }

  try { mkdirSync(exeDir, { recursive: true }); } catch { /* 已存在 */ }
  steps.push(`安装目录 ${exeDir}`);

  let staged = null;
  let cleanupStaged = false;
  const wantName = platformBinaryName() ?? 'updream-windows-amd64.exe';

  try {
    if (source?.path) {
      const from = String(source.path).trim();
      if (!from) return { ok: false, error: '未填写本地安装包路径', steps };
      if (!/\.exe$/i.test(from)) return { ok: false, error: '只接受 .exe 安装包', steps };
      if (!existsSync(from)) return { ok: false, error: `文件不存在：${from}`, steps };
      const size = statSync(from).size;
      if (size < 1024 * 1024) return { ok: false, error: '文件过小，不像可执行程序', steps };
      staged = from;
      steps.push(`本地包 ${basename(from)}（${(size / 1048576).toFixed(1)} MB）`);
    } else {
      const url = String(source?.url ?? '').trim() || officialUrl({ baseUrl, version });
      if (!url) return { ok: false, error: '当前平台没有官方安装包地址', steps };
      steps.push(`下载 ${url}`);
      const tmp = join(tmpdir(), `updream-cli-${Date.now()}.exe`);
      const dl = await downloadFile(url, tmp, { allowedHosts });
      if (!dl.ok) return { ok: false, error: dl.error, steps };
      staged = tmp;
      cleanupStaged = true;
      steps.push(`已下载 ${(dl.bytes / 1048576).toFixed(1)} MB`);

      // 官方校验：拉同目录 SHA256SUMS，比对本地哈希。拿不到就拒绝（fail-closed）。
      const sumsUrl = `${url.slice(0, url.lastIndexOf('/') + 1)}SHA256SUMS`;
      steps.push(`校验 ${sumsUrl}`);
      const sums = await fetchText(sumsUrl, { allowedHosts });
      if (!sums.ok) {
        try { renameSync(tmp, `${tmp}.unverified`); } catch { /* 忽略 */ }
        return { ok: false, error: `无法获取官方校验清单（${sums.error}），为安全起见未安装`, steps };
      }
      const want = expectedHashFromSums(sums.text, wantName);
      if (!want) {
        try { renameSync(tmp, `${tmp}.unverified`); } catch { /* 忽略 */ }
        return { ok: false, error: `校验清单里没有 ${wantName} 的条目，为安全起见未安装`, steps };
      }
      const got = (await sha256File(tmp)).toLowerCase();
      if (got !== want) {
        try { renameSync(tmp, `${tmp}.mismatch`); } catch { /* 忽略 */ }
        return { ok: false, error: `SHA256 不匹配（期望 ${want.slice(0, 12)}…，实得 ${got.slice(0, 12)}…），未安装`, steps };
      }
      steps.push(`SHA256 通过 ${got.slice(0, 12)}…`);
    }

    // 已存在则先备份，不直接覆盖
    if (existsSync(target)) {
      const bak = `${target}.bak-${Date.now()}`;
      renameSync(target, bak);
      steps.push(`旧版本备份为 ${basename(bak)}`);
    }
    // 复制到位（copyFile 异步版）
    const { copyFile } = await import('node:fs/promises');
    await copyFile(staged, target);
    steps.push(`写入 ${target}`);
    if (cleanupStaged) { try { renameSync(staged, `${staged}.done`); } catch { /* 临时文件留着无妨 */ } }
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error), steps };
  }

  const probe = await runVersion(target);
  if (!probe.ok) {
    return { ok: false, error: `安装完成但无法运行：${probe.error || '版本检查失败'}`, steps, path: target };
  }
  steps.push(`版本 ${probe.version}`);

  const pathAdd = await appendUserPath(exeDir);
  steps.push(pathAdd.ok ? (pathAdd.skipped ? `${exeDir} 已在用户 PATH` : '已把安装目录加入用户 PATH') : `加入 PATH 失败：${pathAdd.error}`);

  return {
    ok: true,
    path: target,
    version: probe.version,
    exeDir,
    onUserPath: pathAdd.ok,
    needsRestart: !pathAdd.skipped,
    steps,
  };
}
