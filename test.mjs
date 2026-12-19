// 隔离验证本轮新增逻辑，不碰真实 PATH / 安装目录。
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';

import { officialUrl, defaultAllowedHosts, hostAllowed } from './lib/cli.js';
import { isCredentialRef, resolveCredential, buildHeaders } from './lib/providers.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${extra ? ' — ' + extra : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
};

// 1) 官方地址（win 平台）
const url = officialUrl();
ok('officialUrl 是官方 CDN exe', typeof url === 'string' && url === 'https://boss.hdslb.com/updream/cli/0.2.0/updream-windows-amd64.exe', url);

// 2) 主机白名单：官方 https 域放行；陌生域 / 明文 http 一律拒绝（测真实函数）
const hosts = defaultAllowedHosts();
ok('白名单含 boss.hdslb.com', hosts.includes('boss.hdslb.com'));
ok('官方 https 放行', hostAllowed('https://boss.hdslb.com/updream/cli/0.2.0/updream-windows-amd64.exe') === true);
ok('陌生域拒绝', hostAllowed('https://evil.com/updream.exe') === false);
ok('明文 http 拒绝', hostAllowed('http://boss.hdslb.com/updream.exe') === false);
ok('伪装的官方后缀域名拒绝', hostAllowed('https://boss.hdslb.com.evil.com/x.exe') === false);

// 3) SHA256SUMS 解析 + 与真实下载文件比对
const sums = `dea79bcefd31355c1f3b5a092feae9a315e13050b46ef6604aa82e30ef520832  updream-windows-amd64.exe
311ef1fced59b44006235c616939117539077cc81da96bf6cae90bf3199bbb53  updream-darwin-arm64`;
// 复刻 lib/cli.js 里的解析（它是私有的），验证格式假设成立
const wantName = 'updream-windows-amd64.exe';
let want = null;
for (const line of sums.split(/\r?\n/)) {
  const m = /^\s*([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line);
  if (m && m[2].trim().split(/[\\/]/).pop() === wantName) want = m[1].toLowerCase();
}
ok('SHA256SUMS 解析出期望哈希', want === 'dea79bcefd31355c1f3b5a092feae9a315e13050b46ef6604aa82e30ef520832', want);

// 真实下载文件的哈希（若本机存在上一轮 curl 到的官方 exe 才比对，否则跳过）
const exePath = process.env.UPDREAM_EXE || 'J:\\Temp\\cli.exe';
if (existsSync(exePath)) {
  const hash = await new Promise((resolve, reject) => {
    const h = createHash('sha256');
    const s = createReadStream(exePath);
    s.on('data', (c) => h.update(c)); s.on('end', () => resolve(h.digest('hex'))); s.on('error', reject);
  });
  ok('真实 exe 哈希匹配官方清单', hash === want, hash.slice(0, 16) + '…');
} else {
  console.log(`  · 跳过真实 exe 比对（未找到 ${exePath}；设 UPDREAM_EXE 指定）`);
}

// 4) send() 的 Buffer 分支（复刻修复后的逻辑，喂一个假 res）
const fakeRes = () => {
  const r = { headers: null, body: null };
  r.writeHead = (s, h) => { r.status = s; r.headers = h; };
  r.end = (b) => { r.body = b; };
  return r;
};
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  if (body instanceof Uint8Array || Buffer.isBuffer?.(body)) res.end(body);
  else if (typeof body === 'string') res.end(body);
  else res.end(JSON.stringify(body));
};
const buf = Buffer.from('<svg>hi</svg>');
const r1 = fakeRes(); send(r1, 200, buf, 'image/svg+xml');
ok('Buffer 原样发出（不再被 stringify）', Buffer.isBuffer(r1.body) && r1.body.toString() === '<svg>hi</svg>' && r1.headers['Content-Type'] === 'image/svg+xml');
const r2 = fakeRes(); send(r2, 200, { ok: true });
ok('对象仍走 JSON', r2.body === '{"ok":true}');

// 5) 凭据契约（照 omni）：引用名判定 + 解析 + headers 模板
ok('引用名判定', isCredentialRef('UPDREAM_API_KEY') === true && isCredentialRef('sk-abc123') === false && isCredentialRef('') === false);
ok('明文当 key 本身', await resolveCredential({}, 'sk-abc123') === 'sk-abc123');
const credStore = new Map([['UPDREAM_API_KEY', 'sk-from-store']]);
const fakeCtx = { get: () => ({ resolve: async (ref) => ({ value: credStore.get(ref) }), set: async (ref, v) => { credStore.set(ref, v); } }) };

// 6) 积分估算（价格表来自官方计费页，2026-12-03 抓取）
{
  const { estimate, checkLimit, parseGenerateArgs } = await import('./lib/pricing.js');
  const e1 = estimate('image', 'seedream-5.5', { image_resolution: '2k' });
  ok('seedream-5.5 2k = 40/张', e1.ok && e1.credits === 40);
  const e2 = estimate('image', 'seedream-5.5', { image_resolution: '2k', num_images: 2 });
  ok('2 张 = 80', e2.credits === 80);
  // sed2 1080p 官方有 300/380 两档 → 保守取高 380×10=3800（拦截宁可高估）
  const e3 = estimate('video', 'sed2', { resolution: '1080p', duration: 10 });
  ok('sed2 1080p 10 秒保守取高价档 = 3800', e3.credits === 3800);
  const e4 = estimate('video', 'sed2', { resolution: '1080p' });
  ok('时长未知按 5 秒估 = 1900', e4.credits === 1900 && e4.notes.some((n) => n.includes('5 秒')));
  const e5 = estimate('image', 'flux2.0pro', {});
  ok('不在价格表的模型 → noPrice（不编数）', e5.ok === false && e5.reason === 'noPrice');
  ok('超上限拦截', checkLimit(e3, 1000, true).action === 'block');
  ok('上限内放行', checkLimit(e1, 100, true).action === 'allow');
  ok('无价格+允许未知 → 放行', checkLimit(e5, 100, true).action === 'allow');
  ok('无价格+禁未知 → 拦截', checkLimit(e5, 100, false).action === 'block');
  ok('未设上限 → 不拦', checkLimit(e3, 0, true).reason === 'noLimit');
  const p = parseGenerateArgs(['generate', 'image', '--model', 'seedream-5.5', '--param', 'ratio=16:9', '--wait']);
  ok('解析生成参数', p.kind === 'image' && p.model === 'seedream-5.5' && p.params.ratio === '16:9');
}

// 7) 成果解析（桌宠「生成完成提醒」）—— 用真实 stdout 样本
{
  const { parseResult } = await import('./lib/results.js');
  const real = '{"schema":"v1","ok":true,"data":{"kind":"image","status":"completed","frozen_credits":15.0,'
    + '"task":{"status":"completed","result_urls":["https://i0.hdslb.com/bfs/aitool/aniforge/generated_abc.png"],'
    + '"result":{"model_name":"qwen-image-3.0"}}}}';
  const r = parseResult(real, 'image');
  ok('解析成果 URL / 积分 / 模型',
    r && r.urls.length === 1 && r.credits === 15 && r.model === 'qwen-image-3.0' && r.kind === 'image',
    r ? `${r.urls[0].slice(0, 40)} · ${r.credits}` : 'null');
  ok('未完成（未加 --wait）→ null', parseResult('{"ok":true,"data":{"status":"running","task_id":"abc"}}', 'image') === null);
  ok('无结果 URL → null', parseResult('{"ok":true,"data":{"status":"completed","task":{}}}', 'image') === null);
  ok('错误输出 → null 不抛', parseResult('Error: INSUFFICIENT_CREDIT', 'image') === null);
}
ok('引用名从 credentials 解析', await resolveCredential(fakeCtx, 'UPDREAM_API_KEY') === 'sk-from-store');
const hdr = await buildHeaders(fakeCtx, { Authorization: 'Bearer {key}', 'X-Ver': '1', $key: 'UPDREAM_API_KEY' });
ok('headers 模板替换 {key}', hdr.Authorization === 'Bearer sk-from-store' && hdr['X-Ver'] === '1' && hdr.$key === undefined);

console.log(`\n通过 ${pass} / 失败 ${fail}`);
process.exit(fail ? 1 : 0);
