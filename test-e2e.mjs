// 端到端验证 host 半身：用假 ctx 跑 apply()，捕获真实路由 handler 并调用。
// 目的：确认 Buffer 修复、cli/status、install.official 在真实代码路径里成立，
// 而不是只测复刻函数。不碰真实 PATH / 不真下载。
import { rmSync } from 'node:fs';

import { apply } from './index.js';

// 隔离：设置写临时目录，别污染真实 ~/.dsh；executable 用不存在的名字，
// 让任何真 spawn 快速失败 → models 走随包快照回退（测试确定、不碰网络）。
// 每次跑前清空：settings 是持久化的，上一轮的 POST 会残留污染本轮的 GET 断言。
const tmpStore = new URL('./.tmp-store/', import.meta.url);
process.env.DSH_UPDREAM_STORE_DIR = tmpStore.pathname.replace(/^\//, '');
try { rmSync(process.env.DSH_UPDREAM_STORE_DIR, { recursive: true, force: true }); } catch { /* 首次跑没有目录 */ }

const routes = new Map();
const registeredTools = [];
const registeredToolDefs = [];
let injectCb = null;

const fakeRes = () => {
  const r = { headers: null, body: null, status: 0 };
  r.writeHead = (s, h) => { r.status = s; r.headers = h; };
  r.end = (b) => { r.body = b; };
  return r;
};

const webServer = {
  register: ({ path, handler }) => { routes.set(path, handler); return () => routes.delete(path); },
};

const ctx = {
  tools: { register: (d) => { registeredTools.push(d.name); registeredToolDefs.push(d); return () => {}; } },
  logger: { info: () => {}, warn: () => {} },
  effect: (fn) => { if (typeof fn === 'function') { try { fn(); } catch { /* cleanup */ } } return () => {}; },
  on: () => () => {},
  get: (name) => (name === 'webServer' ? webServer : undefined),
  inject: (deps, cb) => { if (deps.includes('webServer')) injectCb = cb; },
};

// apply 是同步的；inject 回调里注册路由
// executable 用不存在的名字：任何真 spawn 立即 ENOENT → models 走随包快照回退（确定、不碰网络）
apply(ctx, { executable: 'updream-test-nonexistent', installVersion: '0.2.0' });

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${extra ? ' — ' + extra : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
};

ok('工具已注册', registeredTools.includes('updream') && registeredTools.includes('updream_status'), registeredTools.join(','));
ok('inject 捕获到 webServer 回调', typeof injectCb === 'function');

// 触发注入，注册路由
injectCtx();
function injectCtx() {
  // index.js 里 ctx.inject(['webServer'], (webCtx)=>...) 的 webCtx 需要有 get('connection')
  const webCtx = {
    webServer,
    get: (name) => (name === 'connection' ? undefined : undefined),
  };
  injectCb(webCtx);
}

const trustReq = { headers: { host: '127.0.0.1:57189', origin: 'http://127.0.0.1:57189' } };
const badReq = { headers: { host: 'evil.com', origin: 'https://evil.com' } };

// 1) 资源路由：Buffer 修复必须在真实路径里生效
const svgHandler = routes.get('/dsh-updream/assets/musume-avatar.svg');
ok('存在头像资源路由', typeof svgHandler === 'function');
const r1 = fakeRes();
svgHandler({ url: 'http://x/dsh-updream/assets/musume-avatar.svg', headers: {} }, r1);
ok('头像 SVG 以 Buffer 原样返回（非 JSON）',
  (Buffer.isBuffer(r1.body) || r1.body instanceof Uint8Array)
  && String(r1.body).trimStart().startsWith('<svg')
  && r1.headers['Content-Type'] === 'image/svg+xml; charset=utf-8',
  `len=${r1.body?.length} ct=${r1.headers?.['Content-Type']}`);

// 1b) PNG 桌宠头像（本轮新增）也必须以真字节返回
const pngHandler = routes.get('/dsh-updream/assets/musume-avatar.png');
ok('存在 PNG 头像路由', typeof pngHandler === 'function');
if (pngHandler) {
  const rp = fakeRes();
  pngHandler({ url: 'http://x/dsh-updream/assets/musume-avatar.png', headers: {} }, rp);
  const isPng = (Buffer.isBuffer(rp.body) || rp.body instanceof Uint8Array)
    && rp.body[0] === 0x89 && rp.body[1] === 0x50 && rp.body[2] === 0x4e && rp.body[3] === 0x47
    && rp.headers['Content-Type'] === 'image/png';
  ok('PNG 头像以真字节返回（非 JSON）', isPng, `len=${rp.body?.length} ct=${rp.headers?.['Content-Type']}`);
}

// 2) cli/status：信任通过时返回结构
const statusHandler = routes.get('/dsh-updream/api/cli/status');
ok('存在 cli/status 路由', typeof statusHandler === 'function');
const r2 = fakeRes();
await statusHandler({ url: 'http://x/dsh-updream/api/cli/status', headers: trustReq.headers }, r2);
const statusBody = JSON.parse(r2.body);
ok('cli/status 200 且含 cli 对象', r2.status === 200 && statusBody.ok === true && typeof statusBody.cli === 'object',
  `status=${r2.status} installed=${statusBody.cli?.installed} supported=${statusBody.cli?.supported}`);

// 3) 信任栅栏：非回环请求被拒
const r3 = fakeRes();
await statusHandler({ url: 'http://x/dsh-updream/api/cli/status', headers: badReq.headers }, r3);
ok('跨站请求 403', r3.status === 403, `status=${r3.status}`);

// 4) state 含官方安装地址
const stateHandler = routes.get('/dsh-updream/api/state');
const r4 = fakeRes();
await stateHandler({ url: 'http://x/dsh-updream/api/state', headers: trustReq.headers }, r4);
const stateBody = JSON.parse(r4.body);
ok('state.install.official 是官方 CDN',
  stateBody.install?.official === 'https://boss.hdslb.com/updream/cli/0.2.0/updream-windows-amd64.exe',
  stateBody.install?.official);

// 5) 本轮新增：models / settings / estimate 路由
//    executable 是不存在的名字 → run 失败 → models 回退到随包的 lib/models.json 快照（确定，不碰网络）
const modelsHandler = routes.get('/dsh-updream/api/models');
ok('存在 models 路由', typeof modelsHandler === 'function');
const r5 = fakeRes();
await modelsHandler({ url: 'http://x/dsh-updream/api/models', headers: trustReq.headers }, r5);
const modelsBody = JSON.parse(r5.body);
ok('models 回退快照含 image/video/music/audio',
  r5.status === 200 && Array.isArray(modelsBody.models?.image) && modelsBody.models.image.length > 0
  && modelsBody.models.video && modelsBody.models.music && modelsBody.models.audio,
  `image=${modelsBody.models?.image?.length} video=${modelsBody.models?.video?.length}`);
const r5b = fakeRes();
await modelsHandler({ url: 'http://x/dsh-updream/api/models?kind=video', headers: trustReq.headers }, r5b);
const onlyVideo = JSON.parse(r5b.body);
ok('models?kind=video 只回该类型', Array.isArray(onlyVideo.models) && onlyVideo.models.some((m) => m.value === 'sed2'));

const settingsHandler = routes.get('/dsh-updream/api/settings');
ok('存在 settings 路由', typeof settingsHandler === 'function');
const r6 = fakeRes();
await settingsHandler({ url: 'http://x/dsh-updream/api/settings', method: 'GET', headers: trustReq.headers }, r6);
const settingsBody = JSON.parse(r6.body);
ok('settings GET 返回默认结构', settingsBody.settings?.creditLimit === 0 && settingsBody.settings?.defaults?.image !== undefined);

// POST 保存（写进临时目录，不污染真实设置）
const postReq = (obj) => {
  let end;
  const req = {
    method: 'POST', headers: trustReq.headers,
    on: (ev, cb) => { if (ev === 'end') end = cb; if (ev === 'data') cb(Buffer.from(JSON.stringify(obj))); },
  };
  queueMicrotask(() => end?.());
  return req;
};
const r7 = fakeRes();
await settingsHandler(postReq({ defaults: { image: { model: 'seedream-5.5', image_resolution: '2k' } }, creditLimit: 100 }), r7);
const saved = JSON.parse(r7.body);
ok('settings POST 保存生效', saved.ok === true && saved.settings.defaults.image.model === 'seedream-5.5' && saved.settings.creditLimit === 100);

const estHandler = routes.get('/dsh-updream/api/estimate');
const r8 = fakeRes();
await estHandler(postReq({ kind: 'image', model: 'seedream-5.5', params: { image_resolution: '2k' } }), r8);
const estBody = JSON.parse(r8.body);
ok('estimate 路由返回估算(40)与判定', estBody.estimate?.credits === 40 && estBody.verdict?.action === 'allow');

// 5.5) 音效路由：200 / Range 206 / 导入校验
const soundHandler = routes.get('/dsh-updream/api/sound');
ok('存在 sound 路由', typeof soundHandler === 'function');
const rs = fakeRes();
await soundHandler({ url: 'http://x/dsh-updream/api/sound', headers: trustReq.headers }, rs);
ok('sound 返回音频字节且支持分段',
  rs.status === 200 && String(rs.headers?.['Content-Type']).startsWith('audio/')
  && rs.headers?.['Accept-Ranges'] === 'bytes' && rs.body?.length > 1000,
  `status=${rs.status} type=${rs.headers?.['Content-Type']} bytes=${rs.body?.length ?? 0}`);

// Range：206 + Content-Range（<audio>.currentTime 定位依赖它）
const rs2 = fakeRes();
await soundHandler({ url: 'http://x/dsh-updream/api/sound', headers: { ...trustReq.headers, range: 'bytes=0-99' } }, rs2);
ok('Range 请求返回 206 与正确区间',
  rs2.status === 206 && /^bytes 0-99\//.test(String(rs2.headers?.['Content-Range'])) && rs2.body?.length === 100,
  `status=${rs2.status} range=${rs2.headers?.['Content-Range']} len=${rs2.body?.length}`);

const popHandler = routes.get('/dsh-updream/api/sound/pop');
const rp = fakeRes();
await popHandler({ url: 'http://x/dsh-updream/api/sound/pop', headers: trustReq.headers }, rp);
ok('摸头音 pop 可用', rp.status === 200 && rp.body?.length > 200, `bytes=${rp.body?.length ?? 0}`);

const importHandler = routes.get('/dsh-updream/api/sound/import');
const ri = fakeRes();
await importHandler(postReq({ path: 'C:/definitely/not/here.mp3' }), ri);
ok('导入不存在文件 → 400 且给原因', ri.status === 400 && JSON.parse(ri.body).ok === false);

// 6) 工具层集成：上限拦截发生在 spawn 之前（不提交、不扣积分）
//    用捕获的工具 execute；先确保已存一个低上限
const toolDef = registeredToolDefs.find((d) => d.name === 'updream');
ok('捕获到 updream 工具定义', !!toolDef);
if (toolDef) {
  await settingsHandler(postReq({ defaults: { image: { model: 'seedream-5.5' } }, creditLimit: 10 }), fakeRes());
  const blocked = await toolDef.execute({ args: ['generate', 'image', '--model', 'seedream-5.5', '--param', 'image_resolution=2k'] });
  const bj = JSON.parse(blocked);
  ok('超上限被拦且未提交', bj.blocked === true && bj.ok === false && /40.*10|超过/.test(bj.reason), String(bj.reason).slice(0, 70));
}

// 7) 歌单 / 歌词 / MV 路由
const plHandler = routes.get('/dsh-updream/api/sound/playlist');
ok('存在 playlist 路由', typeof plHandler === 'function');
const rpl = fakeRes();
await plHandler({ url: 'http://x/dsh-updream/api/sound/playlist', headers: trustReq.headers }, rpl);
const plBody = JSON.parse(rpl.body);
ok('playlist GET 返回数组与索引', Array.isArray(plBody.playlist) && typeof plBody.index === 'number',
  `len=${plBody.playlist?.length} idx=${plBody.index}`);

const lyHandler = routes.get('/dsh-updream/api/sound/lyric');
const rly = fakeRes();
await lyHandler({ url: 'http://x/dsh-updream/api/sound/lyric', headers: trustReq.headers }, rly);
ok('lyric 路由 ok（默认曲目无歌词也返回 ok）', JSON.parse(rly.body).ok === true);

const mvHandler = routes.get('/dsh-updream/api/sound/mv');
const rmv = fakeRes();
await mvHandler({ url: 'http://x/dsh-updream/api/sound/mv', headers: trustReq.headers }, rmv);
ok('默认曲目无 MV → 404', rmv.status === 404, `status=${rmv.status}`);

console.log(`\n通过 ${pass} / 失败 ${fail}`);
process.exit(fail ? 1 : 0);
