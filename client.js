window.__ModuleLoader__.load({
  id: 'dsh-updream',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useMemo, useRef, useState } = React;

    const API = '/dsh-updream/api';
    const POLL_MS = 20000;
    const CHAT_MS = 75000;   // 闲聊自动冒泡：75 秒一次（"偶尔"，不是刷屏）

    const isZh = String((typeof navigator !== 'undefined' && navigator.language) || '')
      .toLowerCase().startsWith('zh');

    const DICT = {
      zh: {
        widgetTitle: 'Updream 积分',
        settingsTitle: 'Updream 积分',
        refresh: '刷新',
        refreshing: '刷新中…',
        credits: '积分',
        remained: '余额',
        today: '今日已用',
        history: '最近消耗',
        emptyHistory: '还没有记录。生成一次就会出现在这里。',
        noData: '暂无余额数据',
        loading: '读取中…',
        loginTitle: '登录 Updream',
        loginHint: '把 Updream 的 API Key 粘贴到这里。Key 存入 DSH 凭据服务，不进对话、不进日志、不落文件。',
        loginPlaceholder: 'sk-...',
        login: '登录',
        loggingIn: '验证中…',
        logout: '清除已保存的 Key',
        logoutHint: '凭据服务与 ~/.updream/cli.json 都会被清除（后者改名备份）。',
        loggedIn: '已登录',
        notLoggedIn: '未登录',
        providers: '接入的平台',
        selected: '挂件显示',
        fail: '读取失败',
        loginOk: '登录成功',
        loginFail: '登录失败',
        storedHint: '凭据已存入 DSH 凭据服务',
        keyHint: '在 updream.cn 的账号设置里创建 API Key。',
        close: '收起',
        detail: '详情',
        balance: '余额',
        spend: '本次消耗',
        tapHint: '点我查额度',
        // 桌宠菜单
        menu: '菜单',
        tabOverview: '总览',
        tabAccount: '账号',
        tabCli: 'CLI',
        tabProviders: '平台',
        tabGen: '生成',
        genHint: '为每类生成设默认模型与参数。agent 生成时若没显式指定，就套用这里的默认；显式传的永远优先。',
        model: '模型',
        noDefault: '不设默认（由 agent 决定）',
        useDefault: '跟随模型默认',
        estimate: '估算',
        noPriceEst: '该模型无官方价格表',
        creditLimit: '单次积分上限',
        creditLimitHint: '0 = 不拦截。估算超过此值则拒绝提交、不扣积分。',
        allowUnknown: '无价格表时放行',
        save: '保存',
        saving: '保存中…',
        saved: '已保存',
        petTitle: '桌宠',
        petSize: '大小',
        resultDone: '生成好了',
        noLyric: '（这首歌没有歌词）',
        mvTitle: 'MV 小窗',
        playlistTitle: '歌单',
        playlistEmpty: '歌单为空——在上面导入歌曲（音频或带 MV 的 mp4）后会出现在这里。',
        playlistRemove: '从歌单移除',
        soundMode: '音效',
        soundOff: '关',
        soundNormal: '普通',
        soundMusic: '音乐',
        soundHint: '普通模式：点一下放一个摸头短音；音乐模式：点一下放一小段，快速连点就成一首歌。',
        soundTrack: '当前曲目',
        soundDefault: '内置「得吃の小曲」',
        soundImport: '导入本地音频/视频',
        soundImportHint: '填本地文件的完整路径（视频会自动抽音轨），或点按钮从默认目录导入。',
        soundSlice: '每点一下放多少秒',
        soundImported: '已导入',
        spendChart: '消耗统计',
        spendLastDays: '近 {n} 天',
        spendTotal: '合计',
        spendChartAria: '最近七天每日消耗积分柱状图',
        todayShort: '今',
        resetPos: '重置位置',
        resetHint: '把她拉回右下角默认位置',
        chatOn: '闲聊气泡',
        spendOn: '消耗提示',
        // 设置页
        cliTitle: 'Updream CLI',
        cliInstalled: '已安装',
        cliMissing: '未检测到可用 CLI',
        cliVersion: '版本',
        cliPath: '位置',
        cliOnPath: '已在用户 PATH',
        cliNotOnPath: '不在用户 PATH（安装时会自动加入）',
        cliLocalHint: '官方安装包路径（updream-windows-amd64.exe）。留空则用设置里配置的默认包。',
        cliLocalPlaceholder: '例如 E:\\迅雷下载\\updream-windows-amd64.exe',
        cliUrlPlaceholder: 'https:// 官方直链（仅允许官方域名）',
        cliInstall: '一键安装',
        cliInstalling: '安装中…',
        cliCheck: '重新检测',
        cliNeedRestart: '安装成功。PATH 改动对已运行的进程不生效——重启 Harness 后命令行可直接用 updream。',
        cliDone: '安装成功',
        cliUsingOfficial: '将从官方 CDN 下载并校验 SHA256',
        cliUsingCustom: '使用下方填写的自定义来源',
        cliAdvanced: '高级：离线本地包 / 自定义直链',
        cliHint: '一键安装会从官方 CDN 下载当前版本、用官方 SHA256SUMS 校验，再放进 %USERPROFILE%\\bin 并加入用户 PATH。无需手动下载任何东西。',
        chat: [
          '生成会扣积分，批量前先数一数哦',
          'TASK_TIMEOUT 别重复提交，用 task wait 继续',
          '画布不自动刷新，生成完记得刷新页面',
          'Key 存进 DSH 凭据服务，不落文件',
          '想接入别的平台？在 cordis.patch.yml 的 providers 加一项就行',
          '点我一下，额度气泡就出来',
        ],
      },
      en: {
        widgetTitle: 'Updream Credits',
        settingsTitle: 'Updream Credits',
        refresh: 'Refresh',
        refreshing: 'Refreshing…',
        credits: 'credits',
        remained: 'Balance',
        today: 'Used today',
        history: 'Recent spend',
        emptyHistory: 'No records yet. They appear after a generation.',
        noData: 'No balance data',
        loading: 'Loading…',
        loginTitle: 'Sign in to Updream',
        loginHint: 'Paste your Updream API key. It is stored in the DSH credential service — never in chat, logs, or a file.',
        loginPlaceholder: 'sk-...',
        login: 'Sign in',
        loggingIn: 'Verifying…',
        logout: 'Forget saved key',
        logoutHint: 'Clears the credential service and ~/.updream/cli.json (renamed as backup).',
        loggedIn: 'Signed in',
        notLoggedIn: 'Not signed in',
        providers: 'Connected platforms',
        selected: 'Shown in widget',
        fail: 'Read failed',
        loginOk: 'Signed in',
        loginFail: 'Sign-in failed',
        storedHint: 'Credential stored in the DSH credential service',
        keyHint: 'Create an API key in your updream.cn account settings.',
        close: 'Collapse',
        detail: 'Details',
        balance: 'Balance',
        spend: 'Spent',
        tapHint: 'Tap for balance',
        menu: 'Menu',
        tabOverview: 'Overview',
        tabAccount: 'Account',
        tabCli: 'CLI',
        tabProviders: 'Platforms',
        tabGen: 'Generate',
        genHint: 'Set default model and parameters per kind. When the agent generates without specifying, these defaults apply; explicit arguments always win.',
        model: 'Model',
        noDefault: 'No default (agent decides)',
        useDefault: 'Model default',
        estimate: 'Est.',
        noPriceEst: 'No official price for this model',
        creditLimit: 'Per-generation credit limit',
        creditLimitHint: '0 = no limit. If the estimate exceeds it, the call is rejected before submitting — no credits spent.',
        allowUnknown: 'Allow when no price',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Saved',
        petTitle: 'Pet',
        petSize: 'Size',
        resultDone: 'Done',
        noLyric: '(no lyrics embedded)',
        mvTitle: 'MV window',
        playlistTitle: 'Playlist',
        playlistEmpty: 'Playlist is empty — import tracks (audio or mp4 with MV) above.',
        playlistRemove: 'Remove from playlist',
        soundMode: 'Sound',
        soundOff: 'Off',
        soundNormal: 'Pat',
        soundMusic: 'Music',
        soundHint: 'Pat mode: a short sound per click. Music mode: each click plays the next slice — click fast and it becomes a song.',
        soundTrack: 'Current track',
        soundDefault: 'Bundled track',
        soundImport: 'Import local audio/video',
        soundImportHint: 'Paste a full local path (video audio is extracted automatically), or use the button to import from the default folder.',
        soundSlice: 'Seconds per click',
        soundImported: 'Imported',
        spendChart: 'Spending',
        spendLastDays: 'Last {n} days',
        spendTotal: 'Total',
        spendChartAria: 'Daily credit spending chart for the last seven days',
        todayShort: 'Now',
        resetPos: 'Reset position',
        resetHint: 'Bring her back to the default corner',
        chatOn: 'Chat bubbles',
        spendOn: 'Spend notice',
        cliTitle: 'Updream CLI',
        cliInstalled: 'Installed',
        cliMissing: 'No working CLI detected',
        cliVersion: 'Version',
        cliPath: 'Path',
        cliOnPath: 'On user PATH',
        cliNotOnPath: 'Not on user PATH (install adds it)',
        cliLocalHint: 'Official installer path. Leave empty to use the configured default.',
        cliLocalPlaceholder: 'e.g. E:\\Downloads\\updream-windows-amd64.exe',
        cliUrlPlaceholder: 'https:// official URL (allow-listed hosts only)',
        cliInstall: 'Install',
        cliInstalling: 'Installing…',
        cliCheck: 'Re-check',
        cliNeedRestart: 'Installed. PATH changes do not reach running processes — restart Harness.',
        cliDone: 'Installed',
        cliUsingOfficial: 'Will download from the official CDN and verify SHA256',
        cliUsingCustom: 'Using the custom source filled in below',
        cliAdvanced: 'Advanced: offline local package / custom URL',
        cliHint: 'One-click install downloads the current build from the official CDN, verifies it against the official SHA256SUMS, then drops it into %USERPROFILE%\\bin and adds that folder to your user PATH.',
        chat: [
          'Generation costs credits — count before batching',
          'On TASK_TIMEOUT, use task wait — never resubmit',
          'The canvas does not refresh itself after a generation',
          'Keys live in the DSH credential service, not in files',
          'Want another platform? Add one entry under providers',
          'Tap me and the balance bubble appears',
        ],
      },
    };
    const T = isZh ? DICT.zh : DICT.en;

    // ── 本地偏好：桌宠菜单与设置页共用同一份，双向同步 ──────────────
    const PREF_NS = 'dsh-updream:';
    const prefListeners = new Set();
    function readPref(key, initial) {
      try {
        const raw = window.localStorage?.getItem(PREF_NS + key);
        return raw === null ? initial : JSON.parse(raw);
      } catch { return initial; }
    }
    function writePref(key, value) {
      try { window.localStorage?.setItem(PREF_NS + key, JSON.stringify(value)); } catch { /* 隐私模式 */ }
      for (const fn of prefListeners) { try { fn(key, value); } catch { /* 忽略 */ } }
    }
    function usePref(key, initial) {
      const [val, setVal] = useState(() => readPref(key, initial));
      useEffect(() => {
        const fn = (k, v) => { if (k === key) setVal(v); };
        prefListeners.add(fn);
        return () => prefListeners.delete(fn);
      }, [key]);
      return [val, (v) => { setVal(v); writePref(key, v); }];
    }

    // 样式：全部走实测存在的宿主 token（label-primary/bg-layer/bg-overlay/border-l1/brand-primary/state-*）
    const CSS = `
.dshud-root { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; pointer-events: none;
  display: flex; flex-direction: column; align-items: flex-end; gap: 6px;
  font-family: var(--dsw-font-ui, system-ui, sans-serif); }
.dshud-root > * { pointer-events: auto; }

/* 气泡：漫画贴纸语言（照 whale 实测——白底 + 深蓝粗描边 + 两个渐小的分离圆尾巴
   通向娘，脚底支点过冲弹跳）。之前是单块暗色圆角 + 一个方块尾巴，扁平通用，所以「没那感觉」。
   白底贴纸在暗色宿主上刻意突出，正是贴纸感；框内文字固定深色 ink，不吃主题 label。 */
.dshud-bubble { --ink: #203170; --ink-soft: rgba(32,49,112,.66); position: relative; max-width: 250px;
  border-radius: 16px; padding: 10px 13px 9px;
  background: #fff; color: var(--ink);
  border: 2.5px solid var(--ink);
  box-shadow: 0 6px 18px rgba(0,0,0,.22);
  transform-origin: 82% 100%; animation: dshud-bubblepop .34s cubic-bezier(.34,1.56,.64,1); }
/* 两个渐小椭圆尾巴（whale 是 path+两 ellipse 三个分离形状，这里 ::before/::after 两圆） */
.dshud-bubble::before, .dshud-bubble::after { content:''; position:absolute; background:#fff;
  border: 2.5px solid var(--ink); border-radius:50%; }
.dshud-bubble::before { right: 22px; bottom: -13px; width: 19px; height: 14px; }
.dshud-bubble::after { right: 9px; bottom: -25px; width: 11px; height: 9px; border-width: 2px; }
.dshud-bal { padding: 0; }
.dshud-bal-head { display:flex; align-items:center; gap:6px; margin-bottom:3px; }
.dshud-dot { width:8px; height:8px; border-radius:50%; background: var(--dsw-alias-brand-primary, #8b7bff); flex:none; }
.dshud-name { font-size:12px; font-weight:700; color: var(--ink); }
.dshud-chip { font-size:10px; padding:1px 7px; border-radius:999px; margin-left:auto;
  border:1.5px solid var(--ink-soft); color: var(--ink-soft); }
.dshud-big { display:flex; align-items:baseline; gap:3px; }
.dshud-num { font-size:21px; font-weight:800; letter-spacing:.3px; line-height:1.2; color: var(--ink); }
.dshud-unit { font-size:11px; color: var(--ink-soft); font-weight:500; }
.dshud-sub { font-size:11px; color: var(--ink-soft); margin-top:1px; }
.dshud-acts { display:flex; gap:6px; justify-content:flex-end; margin-top:8px; }
/* 气泡内元素走漫画贴纸配色：用 .dshud-bubble 前缀提高特异性(0,2,0)，
   只作用贴纸，不污染暗底面板/历史（那里 spend 仍是 warn 金、err 仍是 error 红） */
.dshud-bubble .dshud-btn { border:1.5px solid var(--ink); background:#fff; color:var(--ink); border-radius:8px; }
.dshud-bubble .dshud-btn:hover { background:var(--ink); color:#fff; }
.dshud-bubble .dshud-err { color:#d6336c; font-weight:600; }
.dshud-bubble .dshud-spend { color:#e8590c; font-weight:800; }
.dshud-bubble.dshud-pill { padding: 8px 13px; font-size: 12.5px; line-height: 1.45; font-weight: 600; }
@keyframes dshud-bubblepop { from { opacity: 0; transform: translateY(10px) scale(.82); } to { opacity: 1; transform: none; } }
/* 全局 spend/err：暗底面板与历史用 */
.dshud-spend { color: var(--dsw-alias-state-warn-primary, #ffcf6b); font-weight: 700; }
.dshud-err { color: var(--dsw-alias-state-error-primary, #ff7a6b); }
@keyframes dshud-pop { from { opacity: 0; transform: translateY(8px) scale(.94); } to { opacity: 1; transform: none; } }

/* 桌宠本体：透明贴纸（无框无底），可拖拽 + 悬停汉堡按钮 + 摸头反馈 */
.dshud-petbox { position: relative; }
.dshud-avatar { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none;
  /* 投影极轻：此前 35%/10px 在贴纸周围形成一圈明显暗色光晕，
     用户把它当成「背景没抠干净」。PNG 本身是干净的，这圈投影才是元凶。
     降到几乎不可见，只留极轻立体感。 */
  filter: drop-shadow(0 1px 3px rgba(0,0,0,.14)); transition: transform .16s ease; }
.dshud-avatar:hover { transform: scale(1.05); }
.dshud-avatar:active { cursor: grabbing; }
.dshud-avatar img { width: 100%; height: 100%; object-fit: contain; display: block; pointer-events: none;
  /* 挤压变形的支点放在脚底：压下去时贴地，才像果冻而不是整体缩放 */
  transform-origin: 50% 100%; }
/* Q 弹做在内层 img 上，与外层 hover 的 transform 分开，避免两者互相打架
   （上一版都挂在 .dshud-avatar 上，transition 与 animation 抢同一属性，看着只是均匀脉冲）。
   两个同名不同键的动画交替，保证每次点击都能重放。 */
.dshud-pat-1 img { animation: dshud-jello .62s cubic-bezier(.36,.07,.19,.97) both; }
.dshud-pat-0 img { animation: dshud-jello2 .62s cubic-bezier(.36,.07,.19,.97) both; }
@keyframes dshud-jello {
  0%   { transform: scale(1, 1) }
  18%  { transform: scale(1.22, .74) }
  36%  { transform: scale(.84, 1.18) }
  54%  { transform: scale(1.1, .9) }
  70%  { transform: scale(.94, 1.06) }
  84%  { transform: scale(1.03, .98) }
  100% { transform: scale(1, 1) }
}
@keyframes dshud-jello2 {
  0%   { transform: scale(1, 1) }
  18%  { transform: scale(1.22, .74) }
  36%  { transform: scale(.84, 1.18) }
  54%  { transform: scale(1.1, .9) }
  70%  { transform: scale(.94, 1.06) }
  84%  { transform: scale(1.03, .98) }
  100% { transform: scale(1, 1) }
}
.dshud-spark { position: absolute; right: -2px; top: -6px; font-size: 15px;
  color: var(--dsw-alias-state-warn-primary, #ffd86b); pointer-events: none;
  animation: dshud-spark .7s ease forwards; }
/* 未读消耗红点（娘左上，替代自动弹泡；点击娘揭示后清除） */
.dshud-badge-dot { position: absolute; left: -3px; top: -3px; width: 12px; height: 12px;
  border-radius: 50%; background: var(--dsw-alias-state-error-primary, #ff5a5a);
  border: 2px solid rgba(255,255,255,.85); box-shadow: 0 2px 6px rgba(0,0,0,.4);
  pointer-events: none; animation: dshud-badge 1.6s ease-in-out infinite; }
@keyframes dshud-badge { 0%,100% { transform: scale(1); } 50% { transform: scale(1.18); } }
/* 额度气泡里的陪伴话 */
.dshud-chatline { margin-top: 6px; padding-top: 6px; font-size: 11.5px; line-height: 1.5;
  color: var(--ink-soft, rgba(32,49,112,.72)); border-top: 1.5px dashed rgba(32,49,112,.25); font-weight: 600; }
/* 菜单里的三态分段开关（音效：关/普通/音乐） */
.dshud-seg { display: flex; gap: 2px; padding: 2px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.12));
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.05)); }
.dshud-segbtn { font: inherit; font-size: 11px; padding: 2px 7px; border: 0; border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.62));
  cursor: pointer; white-space: nowrap; }
.dshud-segbtn-on { background: var(--dsw-alias-brand-primary, #5b4bd6); color: #fff; }
/* MV 小窗：娘左侧，静音放画面 */
.dshud-mv { position: absolute; bottom: 0; width: 320px; border-radius: 12px; overflow: hidden;
  border: 2.5px solid #203170; box-shadow: 0 6px 18px rgba(0,0,0,.4); background: #000; z-index: 1; }
.dshud-mv-video { display: block; width: 100%; height: auto; }
/* 音乐模式歌词气泡 */
.dshud-lyric { max-width: 240px; font-style: italic; }
.dshud-lyrictext { font-size: 13px; line-height: 1.5; }
/* 歌单列表（设置页） */
.dshud-pl { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 8px; }
.dshud-plrow { display: flex; align-items: center; gap: 6px; padding: 3px 6px; border-radius: 8px; }
.dshud-plrow:hover { background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.05)); }
.dshud-plrow-on { background: color-mix(in srgb, var(--dsw-alias-brand-primary, #5b4bd6) 14%, transparent); }
.dshud-plname { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px;
  font: inherit; font-size: 12px; text-align: left; padding: 2px 0;
  border: 0; background: transparent; color: var(--dsw-alias-label-primary, #f2f0fa);
  cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dshud-plrow-on .dshud-plname { color: var(--dsw-alias-brand-primary, #8b7bff); font-weight: 600; }
.dshud-pltag { flex: none; font-size: 9px; padding: 0 4px; border-radius: 4px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.18));
  color: var(--dsw-alias-label-secondary, rgba(242,240,250,.65)); }
.dshud-pldel { flex: none; width: 20px; height: 20px; border: 0; border-radius: 6px;
  background: transparent; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.6));
  font-size: 14px; line-height: 1; cursor: pointer; }
.dshud-pldel:hover { background: var(--dsw-alias-state-error-primary, #ff5a5a); color: #fff; }
/* 消耗统计图（按天柱图） */
.dshud-chart-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 2px 0 4px; }
.dshud-chart-total { font-size: 11.5px; font-variant-numeric: tabular-nums; }
.dshud-chart { display: block; overflow: visible; }
.dshud-bar { fill: var(--dsw-alias-brand-primary, #8b7bff); opacity: .55; }
.dshud-bar-today { opacity: 1; }
.dshud-bar-label { font-size: 8px; fill: var(--dsw-alias-label-secondary, rgba(242,240,250,.55)); }
/* 生成成果缩略图（点击开新窗看原图） */
.dshud-result { max-width: 256px; padding-bottom: 8px; }
.dshud-thumbs { display: flex; gap: 6px; margin-top: 8px; }
.dshud-thumb { flex: none; width: 64px; height: 64px; border-radius: 9px; overflow: hidden;
  border: 2px solid var(--ink, #203170); background: #fff; display: block; }
.dshud-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dshud-thumb:hover { transform: translateY(-2px); transition: transform .16s ease; }
/* 待机小动作：呼吸 + 极轻微摇摆（脚底支点，不与点击挤压打架——
   挤压在内层 img，待机在外层 wrapper） */
.dshud-idle { transform-origin: 50% 100%; animation: dshud-breathe 5.2s ease-in-out infinite;
  width: 100%; height: 100%; }
@keyframes dshud-breathe {
  0%, 100% { transform: scale(1, 1); }
  35% { transform: scale(1.012, .986); }
  70% { transform: scale(.994, 1.01); }
}
.dshud-sway .dshud-idle { animation: dshud-breathe 5.2s ease-in-out infinite, dshud-sway 9s ease-in-out infinite; }
@keyframes dshud-sway {
  0%, 62%, 100% { rotate: 0deg; }
  72% { rotate: -2.2deg; }
  82% { rotate: 1.6deg; }
}
@media (prefers-reduced-motion: reduce) {
  .dshud-idle, .dshud-sway .dshud-idle { animation: none; }
}
@keyframes dshud-spark { from { opacity: 0; transform: translateY(4px) scale(.6) } 40% { opacity: 1 } to { opacity: 0; transform: translateY(-14px) scale(1.2) } }
.dshud-menu-btn { position: absolute; top: -4px; right: -4px; width: 22px; height: 22px;
  border: none; border-radius: 7px; cursor: pointer; padding: 0; z-index: 2;
  background: var(--dsw-alias-brand-primary, #5b4bd6); color: #fff;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  opacity: 0; transition: opacity .15s ease; box-shadow: 0 3px 10px rgba(0,0,0,.35); }
.dshud-menu-btn i { display: block; width: 11px; height: 2px; background: currentColor; border-radius: 1px; }
.dshud-petbox:hover .dshud-menu-btn, .dshud-menu-btn.dshud-menu-btn-on { opacity: 1; }

/* 桌宠菜单（照 whale：行式、紧凑、锚在娘旁边） */
.dshud-menu { width: 236px; padding: 10px 12px; border-radius: 14px;
  background: var(--dsw-alias-bg-overlay, rgba(32,29,48,.98));
  color: var(--dsw-alias-label-primary, #f2f0fa);
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14));
  box-shadow: 0 16px 40px rgba(0,0,0,.42);
  animation: dshud-pop .2s cubic-bezier(.34,1.3,.6,1); }
.dshud-mrow { display: flex; align-items: center; gap: 8px; padding: 6px 0; font-size: 12.5px; }
.dshud-mrow + .dshud-mrow { border-top: 1px dashed var(--dsw-alias-border-l1, rgba(255,255,255,.08)); }
.dshud-mlabel { color: var(--dsw-alias-label-secondary, rgba(242,240,250,.72)); flex: none; }
.dshud-mfill { flex: 1; }
.dshud-btn { border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.16));
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.06));
  color: var(--dsw-alias-label-primary, #f2f0fa); border-radius: 8px; font-size: 12px;
  padding: 3px 10px; cursor: pointer; white-space: nowrap; flex: none; }
.dshud-btn:hover { border-color: var(--dsw-alias-brand-primary, #8b7bff); }
.dshud-btn[disabled] { opacity: .5; cursor: default; }
.dshud-btn-primary { background: var(--dsw-alias-brand-primary, #5b4bd6); border-color: transparent; color: #fff; }
.dshud-range { flex: 1; accent-color: var(--dsw-alias-brand-primary, #8b7bff); }
.dshud-switch { position: relative; width: 34px; height: 20px; border-radius: 999px; cursor: pointer; flex: none;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.18));
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.08)); transition: background .15s ease; }
.dshud-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%;
  background: var(--dsw-alias-label-secondary, #9a94b8); transition: transform .15s ease, background .15s ease; }
.dshud-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary, #5b4bd6); }
.dshud-switch[aria-checked="true"]::after { transform: translateX(14px); background: #fff; }

/* 详情面板 */
.dshud-panel { width: 288px; padding: 12px; border-radius: 14px;
  background: var(--dsw-alias-bg-overlay, rgba(30,27,44,.98)); color: var(--dsw-alias-label-primary, #f2f0fa);
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.12)); box-shadow: 0 16px 40px rgba(0,0,0,.4);
  animation: dshud-pop .2s ease; }
.dshud-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 0; font-size: 12.5px; }
.dshud-row + .dshud-row { border-top: 1px dashed var(--dsw-alias-border-l1, rgba(255,255,255,.08)); }
.dshud-h { font-size: 11px; letter-spacing: .6px; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.55)); margin: 8px 0 2px; }
.dshud-muted { color: var(--dsw-alias-label-secondary, rgba(242,240,250,.6)); font-size: 11.5px; }
/* ── 聊天框旁生成选择器（放主块：ComposerPicker 独立挂载，不能依赖设置页注入）──
   对齐宿主 composer 控件（照 dsh-composer-dynamic-island 实测规格：药丸 999px、
   30px 高、inset 顶部高光、毛玻璃面板、柔和阴影、translateY 入场）。 */
.dshud-pickbtn { display: inline-flex; align-items: center; gap: 5px; box-sizing: border-box;
  height: 30px; padding: 0 12px; font: inherit; font-size: 12.5px; font-weight: 600;
  border-radius: 999px; cursor: pointer; white-space: nowrap;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.16));
  color: var(--dsw-alias-label-secondary, rgba(242,240,250,.72));
  background: color-mix(in srgb, var(--dsw-specific-selector, rgba(255,255,255,.06)) 88%, transparent);
  box-shadow: inset 0 1px rgba(255,255,255,.12);
  transition: background-color .18s ease, border-color .18s ease, color .18s ease, transform .18s ease; }
.dshud-pickbtn:hover, .dshud-pickbtn:focus-visible { outline: none;
  color: var(--dsw-alias-brand-primary, #8b7bff);
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #8b7bff) 46%, transparent);
  background: var(--dsw-alias-interactive-bg-hover-solid, rgba(255,255,255,.1)); }
.dshud-pickbtn:active { transform: translateY(-2px); }
.dshud-pickmark { color: var(--dsw-alias-brand-primary, #8b7bff); font-size: 11px; }
.dshud-pickchev { font-size: 9px; opacity: .7; margin-left: 1px; }
.dshud-pop { position: absolute; bottom: calc(100% + 10px); left: 0; z-index: 2147483001; width: 268px; box-sizing: border-box;
  /* 不能设 overflow:auto：会裁掉 PopSelect 的 absolute 列表（下拉弹在面板外）。
     composer 在底部，面板向上生长有整屏空间，自然高度即可。 */
  display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 16px;
  background: color-mix(in srgb, var(--dsw-specific-input-major, var(--dsw-alias-bg-overlay, rgba(32,29,48,.98))) 92%, transparent);
  color: var(--dsw-alias-label-primary, #f2f0fa);
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.14));
  box-shadow: 0 12px 30px rgba(0,0,0,.18);
  backdrop-filter: blur(18px) saturate(1.15); -webkit-backdrop-filter: blur(18px) saturate(1.15);
  transform-origin: left bottom; animation: dshud-popin .2s cubic-bezier(.2,.8,.2,1); }
@keyframes dshud-popin { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: none; } }
.dshud-popkinds { display: flex; gap: 4px; }
.dshud-popkind { flex: 1; font: inherit; font-size: 12px; padding: 5px 0; border-radius: 8px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.14));
  background: transparent; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.62)); }
.dshud-popkind-on { background: var(--dsw-alias-brand-primary, #5b4bd6); border-color: transparent; color: #fff; }
/* 原生感下拉 PopSelect：触发器同宿主控件，列表毛玻璃 + 过冲入场，选中打勾 */
.dshud-psel { position: relative; display: inline-flex; }
.dshud-psel-btn { display: inline-flex; align-items: center; gap: 6px; box-sizing: border-box;
  height: 28px; max-width: 230px; padding: 0 9px; font: inherit; font-size: 12px;
  border-radius: 9px; cursor: pointer; white-space: nowrap;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.16));
  color: var(--dsw-alias-label-primary, #f2f0fa);
  background: color-mix(in srgb, var(--dsw-specific-selector, rgba(255,255,255,.06)) 88%, transparent);
  box-shadow: inset 0 1px rgba(255,255,255,.1); }
.dshud-psel-btn:hover { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary, #8b7bff) 46%, transparent); }
.dshud-psel-cur { overflow: hidden; text-overflow: ellipsis; }
.dshud-psel-chev { font-size: 8px; opacity: .6; margin-left: auto; }
.dshud-psel-list { position: absolute; z-index: 2147483002; top: calc(100% + 4px); left: 0;
  /* 宽度按最宽选项自适应（max-content），只保证不小于触发器；
     之前 min-width:100% + nowrap 长选项会撑出横向滚动条（预览实测） */
  width: max-content; min-width: 100%; max-width: min(320px, 60vw);
  max-height: 240px; overflow-y: auto; overflow-x: hidden;
  scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.18) transparent;
  padding: 4px; border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-specific-input-major, var(--dsw-alias-bg-overlay, rgba(32,29,48,.98))) 94%, transparent);
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.14));
  box-shadow: 0 12px 30px rgba(0,0,0,.22);
  backdrop-filter: blur(18px) saturate(1.15); -webkit-backdrop-filter: blur(18px) saturate(1.15);
  transform-origin: top left; animation: dshud-popin .18s cubic-bezier(.2,.8,.2,1); }
.dshud-psel-opt { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
  font: inherit; font-size: 12px; padding: 6px 9px; border: 0; border-radius: 8px; cursor: pointer;
  background: transparent; color: var(--dsw-alias-label-primary, #f2f0fa);
  white-space: nowrap; }
/* 超宽选项（>320px 面板上限）宁可换行也不裁字 */
.dshud-psel-list .dshud-psel-opt { overflow-wrap: anywhere; }
.dshud-psel-opt:hover { background: var(--dsw-alias-interactive-bg-hover-solid, rgba(255,255,255,.08)); }
.dshud-psel-opt-on { color: var(--dsw-alias-brand-primary, #8b7bff); font-weight: 700; }
.dshud-psel-tick { width: 12px; flex: none; text-align: center; }
`;

    function useStyleOnce(id, css) {
      useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        const attr = 'data-dsh-updream-style';
        if (document.head.querySelector(`style[${attr}="${id}"]`)) return undefined;
        const el = document.createElement('style');
        el.setAttribute(attr, id);
        el.textContent = css;
        document.head.appendChild(el);
        return () => { try { el.remove(); } catch { /* 已被移除 */ } };
      }, [id, css]);
    }

    async function api(path, options) {
      const res = await fetch(`${API}${path}`, { credentials: 'same-origin', ...options });
      const body = await res.json().catch(() => ({}));
      if (!res.ok && body?.ok !== true) throw new Error(body?.error || `HTTP ${res.status}`);
      return body;
    }

    function fmtCredits(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
      return (Math.round(value * 10) / 10).toLocaleString(isZh ? 'zh-CN' : 'en-US');
    }

    function fmtTime(ts) {
      try { return new Date(ts).toLocaleTimeString(isZh ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' }); }
      catch { return ''; }
    }

    function Switch({ checked, onChange, label }) {
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': String(checked),
        className: 'dshud-switch', 'aria-label': label,
        onClick: () => onChange(!checked),
      });
    }

    // 原生感下拉：宿主控件语言（30px 触发器 + 毛玻璃列表 + 过冲入场 + 打勾）。
    // 浏览器 <select> 弹的是系统菜单，和宿主面板两套语言，这就是「不像 dsh 原生」的根因。
    function PopSelect({ value, options, onChange, placeholder, emptyText }) {
      const [open, setOpen] = useState(false);
      const rootRef = useRef(null);
      const listRef = useRef(null);
      const cur = options.find((o) => String(o.value) === String(value));
      useEffect(() => {
        if (!open) return undefined;
        const fn = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
        document.addEventListener('pointerdown', fn);
        return () => document.removeEventListener('pointerdown', fn);
      }, [open]);
      // 打开时把选中项滚进视野
      useEffect(() => {
        if (open && listRef.current) {
          const on = listRef.current.querySelector('.dshud-psel-opt-on');
          if (on) on.scrollIntoView({ block: 'nearest' });
        }
      }, [open]);
      const items = [h('button', {
        key: '__empty', type: 'button',
        className: `dshud-psel-opt${!value ? ' dshud-psel-opt-on' : ''}`,
        onClick: () => { setOpen(false); onChange(''); },
      }, h('span', { className: 'dshud-psel-tick' }, !value ? '✓' : ''), emptyText ?? '—')]
        .concat(options.map((o) => h('button', {
          key: String(o.value), type: 'button',
          className: `dshud-psel-opt${String(o.value) === String(value) ? ' dshud-psel-opt-on' : ''}`,
          onClick: () => { setOpen(false); onChange(o.value); },
        }, h('span', { className: 'dshud-psel-tick' }, String(o.value) === String(value) ? '✓' : ''), o.label ?? String(o.value))));
      return h('div', { className: 'dshud-psel', ref: rootRef },
        h('button', {
          type: 'button', className: 'dshud-psel-btn', 'aria-expanded': open,
          onClick: () => setOpen((v) => !v),
        }, h('span', { className: 'dshud-psel-cur' }, cur?.label ?? value ?? placeholder ?? '—'), h('span', { className: 'dshud-psel-chev' }, '▾')),
        open ? h('div', { className: 'dshud-psel-list', ref: listRef }, ...items) : null);
    }

    // 歌词解析：支持 LRC（[mm:ss.xx] 文本）与纯文本（按行、无时间戳）。
// 音乐模式下按当前播放游标找对应行，显示在桌宠气泡里。
function parseLyric(text) {
  if (!text) return [];
  const out = [];
  const re = /^\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = re.exec(line);
    if (m) {
      const sec = (+m[1]) * 60 + (+m[2]) + (m[3] ? Number('0.' + m[3]) : 0);
      const txt = line.replace(re, '').trim();
      if (txt) out.push({ time: sec, text: txt });
    } else {
      out.push({ time: null, text: line });
    }
  }
  return out;
}

// 找游标 t 对应的歌词行：有时间戳按时间；全无时间戳则回落第一行。
function lyricAt(lines, t) {
  if (!lines.length) return null;
  const timed = lines.filter((l) => l.time != null);
  if (!timed.length) return lines[0].text;
  let cur = timed[0].text;
  for (const l of timed) { if (l.time <= t) cur = l.text; else break; }
  return cur;
}

// ── 右下角桌宠 ──────────────────────────────────────────────
    function Widget() {
      useStyleOnce('widget', CSS);
      const [state, setState] = useState(null);
      const [error, setError] = useState('');
      const [open, setOpen] = useState(false);       // 详情面板
      const [menu, setMenu] = useState(false);       // 桌宠菜单
      const [busy, setBusy] = useState(false);
      const [bubble, setBubble] = useState(null);    // {kind, text?} | null
      const [badge, setBadge] = useState(false);      // 娘左上红点：有新消耗未揭示
      const [lyricLines, setLyricLines] = useState([]); // 当前曲目歌词（解析后）
      const lyricLinesRef = useRef([]);                 // 同上，供点击闭包读取
      const [mvOpen, setMvOpen] = useState(false);      // MV 小窗开关
      const [mvPlaying, setMvPlaying] = useState(false); // 正在放歌（歌停就隐藏 MV）
      const mvIdleRef = useRef(null);                    // 歌停检测定时器
      const lastSpendRef = useRef(null);              // 最近一条消耗（点击揭示用）
      const lastTapLoadRef = useRef(0);               // 点击强刷节流
      const mvVideoRef = useRef(null);                // MV 小窗 video 元素
      const [pat, setPat] = useState(0);
      const [size] = usePref('size', 58);
      const [chatOn] = usePref('chat', true);
      const [spendOn] = usePref('spend', true);
      // pos 是相对默认（右下 right:16/bottom:16）的位移。加载时夹回视口内，
      // 防止存过的越界值把她拖到屏幕外——那正是「她动不了/不见了」的来源。
      // 边界按当前 size 算（娘放大到 200px 时若仍按 80px 硬编，会把左边缘夹到负值=跑出屏幕）。
      const clampPos = (p) => {
        if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
        const vw = window.innerWidth || 1200;
        const vh = window.innerHeight || 800;
        // 娘占位 = size（气泡/面板在 root 内部，不影响娘本体边界）
        const s = size || 58;
        const x = Math.min(vw - s - 8, Math.max(-(vw - s - 8), p.x));
        const y = Math.min(vh - s - 8, Math.max(-(vh - s - 8), p.y));
        return { x, y };
      };
      const [pos, setPos] = useState(() => {
        try {
          const raw = window.localStorage?.getItem('dsh-updream:pos');
          if (raw) return clampPos(JSON.parse(raw));
        } catch { /* 忽略损坏的本地值 */ }
        return null;
      });
      const seenRef = useRef(null);
      const resultSeenRef = useRef(null);   // 成果提醒去重（按 results[0].at）
      const dragRef = useRef(null);
      const chatIdxRef = useRef(0);
      // 音效
      const popRef = useRef(null);
      const cursorRef = useRef(0);        // music 模式：播到第几秒
      const lastClickRef = useRef(0);     // 上次点击时间（决定续播还是从头）
      // Web Audio：music 模式用 AudioBuffer 精确切片播放。
      // 之前用 <audio> 每次 seek+play，seek 是异步的、与 play 竞争，导致每次从 0 重播，
      // 快速点击连不成一首。预解码成 AudioBuffer 后，每次点击从 cursor 用
      // BufferSourceNode.start(0, offset, duration) 播一个切片，无 seek 竞争、精确连播。
      const audioCtxRef = useRef(null);
      const songBufRef = useRef(null);
      const songLoadingRef = useRef(false);
      // spendOn 通过 ref 传递：load 被 [] 依赖的定时器闭包捕获，直接读 state 会永远停在首渲染值
      const spendOnRef = useRef(spendOn);
      useEffect(() => { spendOnRef.current = spendOn; }, [spendOn]);

      const sound = state?.settings?.sound ?? { mode: 'off', slice: 0.55 };

      // 预解码整首歌（一次性，之后所有点击都从 buffer 切）。点击是用户手势，此时建 AudioContext 才被允许 resume。
      const ensureSongBuffer = async () => {
        if (songBufRef.current) return songBufRef.current;
        if (songLoadingRef.current) return null;
        songLoadingRef.current = true;
        try {
          // 不加时间戳：服务端音频响应带 Cache-Control: no-store，不需要缓存击穿。
          // 这里本来就是按需单次拉取，URL 固定反而更稳。
          const res = await fetch(`${API}/sound`);
          const arr = await res.arrayBuffer();
          const ctx = audioCtxRef.current ?? (audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
          if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* 忽略 */ } }
          const buf = await ctx.decodeAudioData(arr);
          songBufRef.current = buf;
          return buf;
        } catch { songBufRef.current = null; return null; }
        finally { songLoadingRef.current = false; }
      };

      // 点击出声：normal = 短摸头音；music = 放下一片，连点连成一首。
      // 浏览器要求用户手势后才允许播放——点击本身就是手势，所以无需额外授权。
      const playSound = async () => {
        if (sound.mode === 'normal') {
          const el = popRef.current;
          if (el) { try { el.currentTime = 0; el.play().catch(() => {}); } catch { /* 忽略 */ } }
          return;
        }
        if (sound.mode !== 'music') return;
        const slice = Math.min(2, Math.max(0.2, Number(sound.slice) || 0.55));
        const now = Date.now();
        // 停顿超过 1.5 秒就从头开始，这样每次"玩"都是完整的开头
        if (now - lastClickRef.current > 1500) cursorRef.current = 0;
        lastClickRef.current = now;
        const buf = await ensureSongBuffer();
        if (!buf || !audioCtxRef.current) return;
        const cursor = cursorRef.current;
        // 回绕：播到歌尾就从头
        const offset = cursor % buf.duration;
        const src = audioCtxRef.current.createBufferSource();
        src.buffer = buf;
        src.connect(audioCtxRef.current.destination);
        src.start(0, offset, Math.min(slice, buf.duration - offset));
        cursorRef.current = cursor + slice;
        // 音乐模式：把当前播放位置的歌词显示在气泡（用户要求）
        const line = lyricAt(lyricLinesRef.current, offset);
        setBubble({ kind: 'lyric', text: line || T.noLyric });
        // MV：放歌期间显示；停顿 1.5 秒（歌停了）就隐藏
        setMvPlaying(true);
        clearTimeout(mvIdleRef.current);
        mvIdleRef.current = setTimeout(() => setMvPlaying(false), 1500);
      };

      const setSoundMode = async (mode) => {
        try {
          const b = await api('/settings', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sound: { mode } }),
          });
          setState((s) => ({ ...(s ?? {}), settings: b.settings }));
        } catch { /* 忽略：菜单开关失败不打断 */ }
      };

      // 换曲目后：清空预解码的 buffer 与游标，下次点击会重新解码新曲。
      // 必须同时监听 playlistIndex——只监听 track 时，切换歌单不会清 buffer，
      // 会一直播旧曲，用户得重启 DSH 才生效（实测 bug）。
      useEffect(() => {
        songBufRef.current = null;
        songLoadingRef.current = false;
        cursorRef.current = 0;
      }, [state?.settings?.sound?.track, state?.settings?.sound?.playlistIndex]);

      const load = async (refresh) => {
        try {
          const next = await api(`/state${refresh ? '?refresh=1' : ''}`);
          setState(next);
          setError('');
          const newest = next?.history?.[0];
          if (newest) {
            // 基准用「现在」而非 history[0].at：启动时已有的历史（at 早于基准）
            // 不算新消耗、不亮红点；启动之后产生的第一条（at > 基准）才算——
            // 否则「启动后第一次消耗」会被初始化分支吞掉（实测的 bug）。
            if (seenRef.current === null) { seenRef.current = Date.now(); return; }
            if (newest.at > seenRef.current) {
              seenRef.current = newest.at;
              // 新消耗不再自动弹泡（用户：气泡要点击才出现）→ 娘左上红点徽标，点击揭示
              lastSpendRef.current = newest;
              if (spendOnRef.current) setBadge(true);
            }
          }
        } catch (err) {
          setError(String(err?.message ?? err));
        }
      };

      useEffect(() => {
        let alive = true;
        const tick = () => { if (alive) load(false); };
        tick();
        const timer = setInterval(tick, POLL_MS);
        return () => { alive = false; clearInterval(timer); };
      }, []);

      // 设置页切歌/导入/删歌后立刻同步：Widget 的 state 靠 20 秒轮询，
      // 不主动通知的话会继续拿旧 buffer 播上一首（用户实测 bug）。
      // 收到事件 → 立即拉最新 state，并清空已解码 buffer 与播放游标。
      useEffect(() => {
        const onSoundChanged = () => {
          songBufRef.current = null;
          songLoadingRef.current = false;
          cursorRef.current = 0;
          load(false);
        };
        window.addEventListener('dsh-updream:sound-changed', onSoundChanged);
        return () => window.removeEventListener('dsh-updream:sound-changed', onSoundChanged);
      }, []);

      // 歌词：当前曲目变化时重新拉取并解析（音乐模式下随播放游标取对应行）
      useEffect(() => {
        let alive = true;
        const apply = (text) => {
          const lines = parseLyric(text);
          lyricLinesRef.current = lines;
          setLyricLines(lines);
        };
        // 不加时间戳：服务端响应带 Cache-Control: no-store，URL 固定即可，
        // 切歌靠 effect 依赖（playlistIndex / track）重跑，与 URL 无关。
        api('/sound/lyric')
          .then((b) => { if (alive) apply(b?.lyric?.text ?? ''); })
          .catch(() => { if (alive) apply(''); });
        return () => { alive = false; };
      }, [state?.settings?.sound?.playlistIndex, state?.settings?.sound?.track]);

      // 闲聊：偶尔自己冒一句（用户选的语义）。只在没有任何气泡/面板/菜单时才冒，
      // 不抢消耗揭示、不抢成果提醒；6 秒自动收。
      useEffect(() => {
        if (!chatOn) return undefined;
        const timer = setInterval(() => {
          setBubble((current) => {
            if (current || open || menu) return current;
            const lines = T.chat;
            const text = lines[chatIdxRef.current % lines.length];
            chatIdxRef.current += 1;
            return { kind: 'chat', text };
          });
        }, CHAT_MS);
        return () => clearInterval(timer);
      }, [chatOn, open, menu]);

      // 闲聊/成果 6 秒自动收（额度气泡仍靠点击或按钮收）
      useEffect(() => {
        if (bubble?.kind !== 'chat' && bubble?.kind !== 'result') return undefined;
        const timer = setTimeout(() => setBubble(null), 6000);
        return () => clearTimeout(timer);
      }, [bubble]);

      // 生成完成提醒：state.results[0] 变了 ⇒ 娘主动弹带缩略图的成果气泡
      useEffect(() => {
        const newest = state?.results?.[0];
        if (!newest) return;
        if (resultSeenRef.current === null) { resultSeenRef.current = newest.at; return; }
        if (newest.at <= resultSeenRef.current) return;
        resultSeenRef.current = newest.at;
        setBubble({ kind: 'result', result: newest });
      }, [state]);

      // 菜单外点击收起
      useEffect(() => {
        if (!menu) return undefined;
        const fn = (e) => {
          if (!e.target?.closest?.('.dshud-root')) setMenu(false);
        };
        document.addEventListener('pointerdown', fn);
        return () => document.removeEventListener('pointerdown', fn);
      }, [menu]);

      const primary = useMemo(
        () => (state?.snapshots ?? []).find((s) => s.id === state?.selected) ?? (state?.snapshots ?? [])[0] ?? null,
        [state],
      );

      // 拖拽：window 级监听。不挂在元素上——指针移出元素或 className 每帧变化
      // 都会让元素级 move/pointer-capture 失效，那正是「她动不了」的根因。
      const onPointerDown = (event) => {
        if (event.button !== 0) return;
        const startX = event.clientX;
        const startY = event.clientY;
        const originX = pos?.x ?? 0;
        const originY = pos?.y ?? 0;
        dragRef.current = { moved: false, last: { x: originX, y: originY } };
        const onMove = (e) => {
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          if (Math.abs(dx) + Math.abs(dy) > 3) dragRef.current.moved = true;
          const next = clampPos({ x: originX + dx, y: originY + dy });
          dragRef.current.last = next ?? { x: originX, y: originY };
          setPos(dragRef.current.last);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const drag = dragRef.current;
          dragRef.current = null;
          if (drag?.moved) {
            try { window.localStorage?.setItem('dsh-updream:pos', JSON.stringify(drag.last)); } catch { /* 忽略 */ }
            return;
          }
          // 没移动 = 点击：摸头 + 出声 + 揭示气泡（气泡只由点击产生，不再自动弹）
          setPat((n) => n + 1);
          playSound();
          setMenu(false);
          // 音乐模式：playSound 已把当前歌词放进气泡，不再覆盖成额度/消耗
          if (sound.mode === 'music') return;
          if (badge) {
            // 有未读消耗 → 先揭示消耗条，红点清掉
            const s = lastSpendRef.current;
            setBadge(false);
            if (s) { setBubble({ kind: 'spend', text: `${T.spend} -${fmtCredits(Math.abs(s.delta))} ${s.unit ?? T.credits}` }); return; }
          }
          if (bubble?.kind === 'spend') { setBubble(null); return; }
          if (bubble?.kind === 'balance') { setBubble(null); return; }
          // 强刷节流：连点不狂刷 CLI（每次 refresh 都要跑一遍 auth status）
          const now = Date.now();
          if (now - lastTapLoadRef.current > 15000) { lastTapLoadRef.current = now; load(true); }
          chatIdxRef.current += 1;
          setBubble({ kind: 'balance', chat: chatOn ? T.chat[chatIdxRef.current % T.chat.length] : null });
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        event.preventDefault();
      };

      const resetPos = () => {
        setPos(null);
        try { window.localStorage?.removeItem('dsh-updream:pos'); } catch { /* 忽略 */ }
      };
      // 设置页点「重置位置」时通过事件通知挂件归位（两组件不共享 state）
      useEffect(() => {
        const fn = () => resetPos();
        window.addEventListener('dsh-updream:resetpos', fn);
        return () => window.removeEventListener('dsh-updream:resetpos', fn);
      }, []);
      // 尺寸变化后重新夹位：先拖到边角、再把娘放大，旧 pos 会把她推出屏幕。
      useEffect(() => {
        setPos((p) => {
          if (!p) return p;
          const next = clampPos(p);
          if (!next || (next.x === p.x && next.y === p.y)) return p;
          try { window.localStorage?.setItem('dsh-updream:pos', JSON.stringify(next)); } catch { /* 忽略 */ }
          return next;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [size]);

      const offset = pos ? { transform: `translate(${pos.x}px, ${pos.y}px)` } : undefined;
      const doRefresh = async () => {
        setBusy(true);
        try { setState(await api('/refresh', { method: 'POST' })); setError(''); } catch { /* 保留旧值 */ }
        setBusy(false);
      };
      const doSelect = async (id) => {
        try { setState(await api('/select', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })); }
        catch { /* 忽略 */ }
      };

      return h('div', { className: 'dshud-root', style: offset },
        // 详情面板 > 菜单 > 气泡，同层互斥
        open ? h(Panel, { state, error, busy, onClose: () => setOpen(false), onRefresh: doRefresh, onSelect: doSelect })
          : menu ? h(PetMenu, {
            size, chatOn, spendOn, busy,
            soundMode: sound.mode ?? 'off',
            onSound: setSoundMode,
            mvOpen, onMv: () => setMvOpen((v) => !v),
            onClose: () => setMenu(false),
            onSize: (v) => writePref('size', v),
            onChat: (v) => writePref('chat', v),
            onSpend: (v) => writePref('spend', v),
            onDetail: () => { setMenu(false); setOpen(true); load(false); },
            onRefresh: doRefresh,
            onReset: resetPos,
          })
          : bubble ? (bubble.kind === 'balance'
            ? h('div', { className: 'dshud-bubble dshud-bal' },
              h('div', { className: 'dshud-bal-head' },
                h('span', { className: 'dshud-dot' }),
                h('span', { className: 'dshud-name' }, primary?.label ?? 'Updream'),
                primary?.membership ? h('span', { className: 'dshud-chip' }, primary.membership) : null),
              primary && primary.ok
                ? h('div', { className: 'dshud-big' },
                  h('span', { className: 'dshud-num' }, fmtCredits(primary.credits)),
                  h('span', { className: 'dshud-unit' }, primary.unit ?? T.credits))
                : h('div', { className: 'dshud-err' }, error ? `${T.fail}：${error}` : T.noData),
              primary?.ok && typeof primary.today === 'number'
                ? h('div', { className: 'dshud-sub' }, `${T.today} ${fmtCredits(primary.today)}`) : null,
              bubble.chat ? h('div', { className: 'dshud-chatline' }, bubble.chat) : null,
              h('div', { className: 'dshud-acts' },
                h('button', { className: 'dshud-btn', onClick: () => { setBubble(null); setOpen(true); load(false); } }, T.detail),
                h('button', { className: 'dshud-btn', onClick: () => setBubble(null) }, T.close)))
            : bubble.kind === 'result'
              ? h('div', { className: 'dshud-bubble dshud-result' },
                h('div', { className: 'dshud-bal-head' },
                  h('span', { className: 'dshud-dot' }),
                  h('span', { className: 'dshud-name' }, T.resultDone),
                  bubble.result.credits != null
                    ? h('span', { className: 'dshud-chip' }, `-${fmtCredits(bubble.result.credits)}`) : null),
                h('div', { className: 'dshud-thumbs' },
                  (bubble.result.urls ?? []).slice(0, 3).map((url, i) => h('a', {
                    key: url, href: url, target: '_blank', rel: 'noreferrer',
                    className: 'dshud-thumb', title: url,
                  }, h('img', { src: url, alt: '', loading: 'lazy' })))),
                h('div', { className: 'dshud-acts' },
                  h('button', { className: 'dshud-btn', onClick: () => setBubble(null) }, T.close)))
              : bubble.kind === 'lyric'
                ? h('div', { className: 'dshud-bubble dshud-pill dshud-lyric' },
                  h('span', { className: 'dshud-lyrictext' }, bubble.text))
                : h('div', { className: 'dshud-bubble dshud-pill' },
                  bubble.kind === 'spend' ? h('span', { className: 'dshud-spend' }, bubble.text) : bubble.text))
          : null,

        h('div', { className: `dshud-petbox${chatOn ? ' dshud-sway' : ''}` },
          h('div', {
            className: `dshud-avatar dshud-pat-${pat % 2}`,
            style: { width: `${size}px`, height: `${size}px` },
            onPointerDown, title: T.tapHint,
          },
            h('div', { className: 'dshud-idle' },
              h('img', { src: '/dsh-updream/assets/musume-avatar.png', alt: 'Updream', draggable: false }))),
          pat > 0 ? h('span', { key: pat, className: 'dshud-spark' }, '✦') : null,
          badge ? h('span', { className: 'dshud-badge-dot' }) : null,
          h('button', {
            type: 'button', className: `dshud-menu-btn${menu ? ' dshud-menu-btn-on' : ''}`,
            title: T.menu, 'aria-label': T.menu,
            onClick: (e) => { e.stopPropagation(); setMenu((v) => !v); setBubble(null); setOpen(false); setBadge(false); },
          }, h('i'), h('i'), h('i')),

          // MV 小窗：娘左上方。用 left 负值把 MV 左边缘移到娘左边缘左侧 540px，
          // 避开桌宠对话框气泡（气泡在娘上方、右对齐，会与对齐娘的 MV 重叠挡住它）。
          // 只在放歌期间显示——歌停（1.5 秒无点击）就隐藏（用户实测过"歌停了它还在"）。
          (mvOpen && mvPlaying) ? h('div', { className: 'dshud-mv', style: { left: '-540px', bottom: 'calc(100% + 10px)' } },
            h('video', {
              // key 按当前曲目：切换歌单/导入后强制重建 video，否则 src 不变、画面不换（需重启的 bug）。
              // 不要给 src 加时间戳之类的缓存击穿参数：src 字符串一变，React 重渲染就会让
              // <video> 重新加载并从头重播。服务端音频响应本身带 Cache-Control: no-store，
              // 不需要额外的缓存击穿，靠 key 重建元素就足够换曲。
              key: state?.settings?.sound?.playlistIndex,
              ref: mvVideoRef, className: 'dshud-mv-video', src: `${API}/sound/mv`,
              muted: true, autoPlay: true, loop: true, playsInline: true,
            })) : null),

        // 音效元素常驻（preload=none：不点不下载）。
        // 音乐模式走 Web Audio 预解码（见 ensureSongBuffer），这里只留 normal 模式的摸头音。
        h('audio', { ref: popRef, src: `${API}/sound/pop`, preload: 'none' }),
      );
    }

    // ── 桌宠菜单（照 whale：行式紧凑面板）────────────────────────
    function PetMenu({ size, chatOn, spendOn, busy, soundMode, mvOpen, onMv, onClose, onSize, onChat, onSpend, onSound, onDetail, onRefresh, onReset }) {
      return h('div', { className: 'dshud-menu' },
        h('div', { className: 'dshud-mrow' },
          h('span', { className: 'dshud-mlabel' }, T.petSize),
          h('input', {
            className: 'dshud-range', type: 'range', min: '40', max: '200', step: '4',
            value: size, onChange: (e) => onSize(Number(e.target.value)),
          }),
          h('span', { style: { width: '34px', textAlign: 'right' } }, `${size}`)),
        h('div', { className: 'dshud-mrow' },
          h('span', { className: 'dshud-mlabel' }, T.chatOn),
          h('span', { className: 'dshud-mfill' }),
          h(Switch, { checked: chatOn, onChange: onChat, label: T.chatOn })),
        h('div', { className: 'dshud-mrow' },
          h('span', { className: 'dshud-mlabel' }, T.spendOn),
          h('span', { className: 'dshud-mfill' }),
          h(Switch, { checked: spendOn, onChange: onSpend, label: T.spendOn })),
        h('div', { className: 'dshud-mrow' },
          h('span', { className: 'dshud-mlabel' }, T.soundMode),
          h('span', { className: 'dshud-mfill' }),
          h('div', { className: 'dshud-seg' },
            h('button', {
              type: 'button', className: `dshud-segbtn${soundMode === 'off' ? ' dshud-segbtn-on' : ''}`,
              onClick: () => onSound('off'),
            }, T.soundOff),
            h('button', {
              type: 'button', className: `dshud-segbtn${soundMode === 'normal' ? ' dshud-segbtn-on' : ''}`,
              onClick: () => onSound('normal'),
            }, T.soundNormal),
            h('button', {
              type: 'button', className: `dshud-segbtn${soundMode === 'music' ? ' dshud-segbtn-on' : ''}`,
              onClick: () => onSound('music'),
            }, T.soundMusic))),
        h('div', { className: 'dshud-mrow' },
          h('span', { className: 'dshud-mlabel' }, T.mvTitle),
          h('span', { className: 'dshud-mfill' }),
          h(Switch, { checked: mvOpen, onChange: onMv, label: T.mvTitle })),
        h('div', { className: 'dshud-mrow' },
          h('button', { className: 'dshud-btn dshud-btn-primary', onClick: onDetail }, T.detail),
          h('button', { className: 'dshud-btn', onClick: onRefresh, disabled: busy }, busy ? T.refreshing : T.refresh),
          h('button', { className: 'dshud-btn', onClick: onClose }, T.close)),
        h('div', { className: 'dshud-mrow' },
          h('button', { className: 'dshud-btn', onClick: onReset }, T.resetPos)),
      );
    }

    // ── 音效设置卡（模式 / 切片 / 导入曲目）──────────────────────
    function SoundCard({ T }) {
      const [sound, setSound] = useState(null);
      const [path, setPath] = useState('');
      const [busy, setBusy] = useState(false);
      const [msg, setMsg] = useState(null);

      const [playlist, setPlaylist] = useState([]);
      const [plIndex, setPlIndex] = useState(0);

      useEffect(() => {
        api('/settings').then((b) => setSound(b.settings?.sound ?? { mode: 'off', slice: 0.55, track: '', playlist: [], playlistIndex: 0 })).catch(() => {});
        api('/sound/playlist').then((b) => { setPlaylist(b.playlist ?? []); setPlIndex(b.index ?? 0); }).catch(() => {});
      }, []);

      const save = async (patch) => {
        const next = { ...(sound ?? {}), ...patch };
        setSound(next);
        try {
          const b = await api('/settings', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sound: next }),
          });
          if (b.settings?.sound) setSound(b.settings.sound);
        } catch (err) { setMsg({ ok: false, text: String(err?.message ?? err) }); }
      };

      const doImport = async () => {
        if (!path.trim()) { setMsg({ ok: false, text: T.soundImportHint }); return; }
        setBusy(true); setMsg(null);
        try {
          const b = await api('/sound/import', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: path.trim() }),
          });
          const extra = `${b.mv ? '，含 MV' : ''}${b.lyric ? `，带歌词(${b.lyricSource === 'asr' ? 'ASR' : '标签'})` : '，无歌词'}`;
          setMsg({ ok: true, text: `${T.soundImported}：${b.name || ''}${extra}` });
          setPath('');
          if (b.settings?.sound) setSound(b.settings.sound);
          setPlaylist(b.settings?.sound?.playlist ?? []);
          setPlIndex(b.settings?.sound?.playlistIndex ?? 0);
          window.dispatchEvent(new Event('dsh-updream:sound-changed'));
        } catch (err) {
          setMsg({ ok: false, text: String(err?.message ?? err) });
        }
        setBusy(false);
      };

      const setCurrent = async (i) => {
        setPlIndex(i);
        try {
          const b = await api('/sound/playlist', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playlistIndex: i }),
          });
          if (b.settings?.sound) { setSound(b.settings.sound); setPlaylist(b.settings.sound.playlist ?? []); setPlIndex(b.settings.sound.playlistIndex ?? i); }
          // 通知挂件立即刷新（Widget 的 state 靠 20 秒轮询，不通知会继续播上一首）
          window.dispatchEvent(new Event('dsh-updream:sound-changed'));
        } catch (err) { setMsg({ ok: false, text: String(err?.message ?? err) }); }
      };

      const removeTrack = async (i) => {
        const next = playlist.filter((_, k) => k !== i);
        const idx = Math.max(0, Math.min(plIndex > i ? plIndex - 1 : plIndex, next.length - 1));
        try {
          const b = await api('/sound/playlist', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playlist: next, playlistIndex: idx }),
          });
          if (b.settings?.sound) { setSound(b.settings.sound); setPlaylist(b.settings.sound.playlist ?? []); setPlIndex(b.settings.sound.playlistIndex ?? idx); }
          window.dispatchEvent(new Event('dsh-updream:sound-changed'));
        } catch (err) { setMsg({ ok: false, text: String(err?.message ?? err) }); }
      };

      if (!sound) return h('div', { className: 'dshud-card' }, h('h3', null, T.soundMode), h('p', { className: 'dshud-muted' }, T.loading));

      return h('div', { className: 'dshud-card' },
        h('h3', null, T.soundMode),
        h('p', null, T.soundHint),
        h('div', { className: 'dshud-field' },
          h('span', { className: 'dshud-muted', style: { width: '84px' } }, T.soundMode),
          h('div', { className: 'dshud-seg' },
            ['off', 'normal', 'music'].map((m) => h('button', {
              key: m, type: 'button',
              className: `dshud-segbtn${sound.mode === m ? ' dshud-segbtn-on' : ''}`,
              onClick: () => save({ mode: m }),
            }, m === 'off' ? T.soundOff : m === 'normal' ? T.soundNormal : T.soundMusic)))),
        h('div', { className: 'dshud-field' },
          h('span', { className: 'dshud-muted', style: { width: '84px' } }, T.soundSlice),
          h('input', {
            className: 'dshud-input', type: 'number', min: '0.2', max: '2', step: '0.05',
            style: { maxWidth: '110px', flex: 'none' }, value: sound.slice ?? 0.55,
            onChange: (e) => setSound((s) => ({ ...s, slice: Number(e.target.value) })),
            onBlur: (e) => save({ slice: Number(e.target.value) || 0.55 }),
          })),
        h('div', { className: 'dshud-h' }, T.playlistTitle),
        playlist.length === 0
          ? h('p', { className: 'dshud-muted' }, T.playlistEmpty)
          : h('div', { className: 'dshud-pl' },
            playlist.map((it, i) => h('div', { className: `dshud-plrow${i === plIndex ? ' dshud-plrow-on' : ''}`, key: `${i}-${it.audio}` },
              h('button', {
                type: 'button', className: 'dshud-plname',
                onClick: () => setCurrent(i), title: it.audio,
              }, `${i === plIndex ? '▶ ' : ''}${it.name ?? String(it.audio).split(/[\\/]/).pop()}`,
                it.mv ? h('span', { className: 'dshud-pltag' }, 'MV') : null,
                it.lyric ? h('span', { className: 'dshud-pltag' }, '词') : null),
              h('button', { type: 'button', className: 'dshud-pldel', onClick: () => removeTrack(i), title: T.playlistRemove }, '×')))),
        h('div', { className: 'dshud-field' },
          h('input', {
            className: 'dshud-input', placeholder: T.soundImportHint, value: path,
            onChange: (e) => setPath(e.target.value),
          }),
          h('button', { className: 'dshud-btn dshud-btn-primary', onClick: doImport, disabled: busy },
            busy ? T.saving : T.soundImport)),
        msg ? h('div', { className: msg.ok ? 'dshud-ok' : 'dshud-bad' }, msg.text) : null);
    }

    // 消耗统计：按天聚合 history（最近 7 天），纯 SVG 柱图。
    // history 只保留最近 40 条，所以这是「最近记录的形状」，不是完整账本——
    // 文案里如实写「近 N 天」，不假装是全量统计。
    function SpendChart({ history, T, days = 7 }) {
      const rows = (history ?? []).filter((x) => Number.isFinite(x.at) && Number.isFinite(x.delta));
      if (!rows.length) return h('p', { className: 'dshud-muted' }, T.emptyHistory);
      // 按本地日聚合
      const buckets = new Map();
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (let i = days - 1; i >= 0; i -= 1) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        buckets.set(d.getTime(), { at: d.getTime(), sum: 0 });
      }
      for (const row of rows) {
        const d = new Date(row.at);
        d.setHours(0, 0, 0, 0);
        const b = buckets.get(d.getTime());
        if (b) b.sum += Math.abs(row.delta);
      }
      const list = [...buckets.values()];
      const max = Math.max(...list.map((b) => b.sum), 1);
      const W = 232, H = 62, gap = 5;
      const bw = Math.max(6, (W - gap * (list.length - 1)) / list.length);
      const total = list.reduce((s, b) => s + b.sum, 0);
      return h('div', null,
        h('div', { className: 'dshud-chart-head' },
          h('span', { className: 'dshud-muted' }, `${T.spendLastDays.replace('{n}', days)}`),
          h('strong', { className: 'dshud-chart-total' },
            `${T.spendTotal} -${fmtCredits(total)} ${T.credits}`)),
        h('svg', { className: 'dshud-chart', viewBox: `0 0 ${W} ${H}`, width: '100%', height: H, role: 'img',
          'aria-label': T.spendChartAria },
          list.map((b, i) => {
            const hgt = max > 0 ? Math.max(b.sum > 0 ? 3 : 0, (b.sum / max) * (H - 16)) : 0;
            const x = i * (bw + gap);
            const isToday = i === list.length - 1;
            return h('g', { key: b.at },
              h('rect', {
                x, y: H - 12 - hgt, width: bw, height: hgt, rx: 2.5,
                className: isToday ? 'dshud-bar dshud-bar-today' : 'dshud-bar',
              }),
              h('text', { x: x + bw / 2, y: H - 2, className: 'dshud-bar-label', textAnchor: 'middle' },
                isToday ? T.todayShort : new Date(b.at).getDate()));
          }),
        ));
    }

    // ── 详情面板 ────────────────────────────────────────────────
    function Panel({ state, error, busy, onClose, onRefresh, onSelect }) {
      const snapshots = state?.snapshots ?? [];
      const history = (state?.history ?? []).slice(0, 6);
      return h('div', { className: 'dshud-panel' },
        h('div', { className: 'dshud-row' },
          h('strong', null, T.widgetTitle),
          h('button', { className: 'dshud-btn', onClick: onRefresh, disabled: busy }, busy ? T.refreshing : T.refresh)),
        error ? h('div', { className: 'dshud-err' }, `${T.fail}：${error}`) : null,
        h('div', { className: 'dshud-h' }, T.providers),
        snapshots.length === 0
          ? h('div', { className: 'dshud-muted' }, T.loading)
          : snapshots.map((s) => h('div', { className: 'dshud-row', key: s.id },
            h('span', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
              h('input', { type: 'radio', checked: (state.selected ?? '') === s.id, onChange: () => onSelect(s.id), style: { margin: 0 } }),
              h('span', null, s.label ?? s.id)),
            h('span', null, s.ok ? `${fmtCredits(s.credits)} ${s.unit ?? T.credits}` : h('span', { className: 'dshud-err' }, s.error ?? T.fail)),
          )),
        h('div', { className: 'dshud-h' }, T.spendChart),
        h(SpendChart, { history: state?.history ?? [], T }),
        h('div', { className: 'dshud-h' }, T.history),
        history.length === 0
          ? h('div', { className: 'dshud-muted' }, T.emptyHistory)
          : history.map((item) => h('div', { className: 'dshud-row', key: item.at },
            h('span', { className: 'dshud-muted' }, fmtTime(item.at)),
            h('span', null,
              h('span', { className: 'dshud-spend' }, `-${fmtCredits(Math.abs(item.delta))} `),
              h('span', { className: 'dshud-muted' }, item.unit ?? T.credits))),
          ),
        h('div', { className: 'dshud-row' },
          h('span', null),
          h('button', { className: 'dshud-btn', onClick: onClose }, T.close)),
      );
    }

    // ── 生成设置：每类选默认模型+参数，实时估算，积分上限 ──────
    const KINDS = [
      ['image', '图片', [
        ['ratio', '比例', 'aspect_ratios'],
        ['image_resolution', '分辨率', 'resolutions'],
        ['image_quality', '质量', 'qualities'],
      ]],
      ['video', '视频', [
        ['resolution', '分辨率', 'resolutions'],
        ['duration', '时长(秒)', 'durations'],
        ['aspect_ratio', '比例', 'aspect_ratios'],
        ['bitrate_mode', '码率', 'bitrate_modes'],
        ['output_format', '格式', 'output_formats'],
        ['mode', '模式', 'modes'],
      ]],
      ['music', '音乐', [
        ['format', '格式', 'audio_formats'],
      ]],
    ];

    function GenSettings({ T, initial, onSaved }) {
      const [models, setModels] = useState(null);
      const [settings, setSettings] = useState(() => structuredClone(initial ?? { defaults: {}, creditLimit: 0, allowUnknownPrice: true }));
      const [est, setEst] = useState({});
      const [saving, setSaving] = useState(false);
      const [msg, setMsg] = useState(null);

      useEffect(() => {
        let alive = true;
        api('/models').then((b) => { if (alive) setModels(b.models ?? {}); }).catch(() => { if (alive) setModels({}); });
        return () => { alive = false; };
      }, []);

      const setD = (kind, key, val) => {
        setSettings((s) => {
          const next = structuredClone(s);
          next.defaults[kind] = { ...(next.defaults[kind] ?? {}), [key]: val };
          return next;
        });
      };

      // 模型/参数变化 → 防抖估算
      useEffect(() => {
        const timers = {};
        for (const [kind] of KINDS) {
          const d = settings.defaults?.[kind] ?? {};
          if (!d.model) continue;
          clearTimeout(timers[kind]);
          timers[kind] = setTimeout(async () => {
            try {
              const params = {};
              for (const [key] of (KINDS.find((k) => k[0] === kind) ?? [])[2] ?? []) {
                if (d[key] != null && d[key] !== '') params[key] = d[key];
              }
              const b = await api('/estimate', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind, model: d.model, params }),
              });
              setEst((e) => ({ ...e, [kind]: b }));
            } catch { /* 估算失败不拦设置 */ }
          }, 350);
        }
        return () => { for (const t of Object.values(timers)) clearTimeout(t); };
      }, [settings]);

      const save = async () => {
        setSaving(true); setMsg(null);
        try {
          const b = await api('/settings', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings),
          });
          setMsg({ ok: true, text: T.saved });
          onSaved?.(b.settings ?? settings);
        } catch (err) {
          setMsg({ ok: false, text: String(err?.message ?? err) });
        }
        setSaving(false);
      };

      const sel = (kind, key, label, options, current) => {
        const list = Array.isArray(options) ? options : [];
        if (!list.length) return null;
        return h('label', { className: 'dshud-pfield', key },
          h('span', { className: 'dshud-muted' }, label),
          h(PopSelect, {
            value: current ?? '',
            options: list.map((o) => ({ value: String(o), label: String(o) })),
            placeholder: T.useDefault, emptyText: T.useDefault,
            onChange: (v) => setD(kind, key, v),
          }));
      };

      return h('div', { className: 'dshud-card' },
        h('h3', null, T.tabGen),
        h('p', null, T.genHint),
        !models ? h('p', { className: 'dshud-muted' }, T.loading) : null,
        KINDS.map(([kind, kindLabel, fields]) => {
          const d = settings.defaults?.[kind] ?? {};
          const list = models?.[kind] ?? [];
          const chosen = list.find((m) => m.value === d.model);
          const e = est[kind];
          return h('div', { className: 'dshud-kind', key: kind },
            h('div', { className: 'dshud-kindhead' },
              h('strong', null, kindLabel),
              e?.estimate?.ok
                ? h('span', { className: e.verdict?.action === 'block' ? 'dshud-bad' : 'dshud-est' },
                  `${T.estimate} ${e.estimate.credits} ${T.credits}${e.estimate.notes?.length ? `（${e.estimate.notes.join('，')}）` : ''}`)
                : e?.estimate && !e.estimate.ok
                  ? h('span', { className: 'dshud-muted' }, T.noPriceEst) : null),
            h('div', { className: 'dshud-pfields' },
              h('label', { className: 'dshud-pfield' },
                h('span', { className: 'dshud-muted' }, T.model),
                h(PopSelect, {
                  value: d.model ?? '',
                  options: list.map((m) => ({ value: m.value, label: m.label ?? m.value })),
                  emptyText: T.noDefault, placeholder: T.noDefault,
                  onChange: (v) => setD(kind, 'model', v),
                })),
              chosen ? fields.map(([key, label, optKey]) => sel(kind, key, label, chosen[optKey], d[key])) : null));
        }),
        h('div', { className: 'dshud-field', style: { marginTop: '10px' } },
          h('span', { className: 'dshud-muted' }, T.creditLimit),
          h('input', {
            className: 'dshud-input', style: { maxWidth: '120px', flex: 'none' },
            type: 'number', min: '0', step: '10', value: settings.creditLimit ?? 0,
            onChange: (e) => setSettings((s) => ({ ...s, creditLimit: Number(e.target.value) || 0 })),
          }),
          h('span', { className: 'dshud-muted' }, T.creditLimitHint)),
        h('div', { className: 'dshud-field' },
          h('span', { className: 'dshud-muted' }, T.allowUnknown),
          h(Switch, {
            checked: settings.allowUnknownPrice !== false,
            onChange: (v) => setSettings((s) => ({ ...s, allowUnknownPrice: v })),
            label: T.allowUnknown,
          })),
        h('div', { className: 'dshud-field' },
          h('button', { className: 'dshud-btn dshud-btn-primary', onClick: save, disabled: saving },
            saving ? T.saving : T.save),
          msg ? h('span', { className: msg.ok ? 'dshud-ok' : 'dshud-bad' }, msg.text) : null));
    }

    // ── 聊天框旁的生成模型选择器（挂 conversation.input.left，不动宿主聊天模型栏）──
    const KIND_FIELDS = {};
    for (const [kind, , fields] of KINDS) KIND_FIELDS[kind] = fields;

    function ComposerPicker({ T }) {
      useStyleOnce('widget', CSS);   // 独立挂载，不依赖设置页注入
      const [models, setModels] = useState(null);
      const [settings, setSettings] = useState(null);
      const [open, setOpen] = useState(false);
      const [kind, setKind] = useState('image');
      const [est, setEst] = useState(null);
      const [msg, setMsg] = useState(null);
      const rootRef = useRef(null);

      useEffect(() => {
        let alive = true;
        Promise.all([api('/models'), api('/settings')])
          .then(([m, s]) => { if (alive) { setModels(m.models ?? {}); setSettings(s.settings ?? null); } })
          .catch(() => { if (alive) { setModels({}); setSettings({ defaults: {}, creditLimit: 0 }); } });
        return () => { alive = false; };
      }, []);

      // 点外部收起
      useEffect(() => {
        if (!open) return undefined;
        const fn = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
        document.addEventListener('pointerdown', fn);
        return () => document.removeEventListener('pointerdown', fn);
      }, [open]);

      const d = settings?.defaults?.[kind] ?? {};
      const list = models?.[kind] ?? [];
      const chosen = list.find((m) => m.value === d.model);
      const fields = KIND_FIELDS[kind] ?? [];

      const setD = (key, val) => setSettings((s) => {
        const next = structuredClone(s ?? { defaults: {} });
        next.defaults[kind] = { ...(next.defaults[kind] ?? {}), [key]: val };
        return next;
      });

      useEffect(() => {
        if (!open || !d.model) { setEst(null); return undefined; }
        const timer = setTimeout(async () => {
          const params = {};
          for (const [key, , optKey] of fields) {
            if (d[key] != null && d[key] !== '') params[optKey === 'aspect_ratios' && kind === 'image' ? 'ratio' : key] = d[key];
          }
          try { setEst(await api('/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, model: d.model, params }) })); }
          catch { setEst(null); }
        }, 300);
        return () => clearTimeout(timer);
      }, [open, kind, d.model, d.resolution, d.duration, d.image_resolution, d.image_quality, d.ratio, d.bitrate_mode, d.output_format, d.aspect_ratio, d.mode, d.format]);

      const save = async () => {
        setMsg(null);
        try {
          const b = await api('/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
          setMsg({ ok: true, text: T.saved });
          setTimeout(() => setMsg(null), 2000);
          if (b.settings) setSettings(b.settings);
        } catch (err) { setMsg({ ok: false, text: String(err?.message ?? err) }); }
      };

      const cur = (models?.image?.find((m) => m.value === settings?.defaults?.image?.model)?.label)
        || (models?.video?.find((m) => m.value === settings?.defaults?.video?.model)?.label)
        || '';
      const label = cur ? `Updream · ${cur}` : 'Updream';

      const body = [];
      body.push(h('div', { className: 'dshud-popkinds', key: 'k' },
        KINDS.map(([k, l]) => h('button', {
          key: k, type: 'button', className: `dshud-popkind${k === kind ? ' dshud-popkind-on' : ''}`,
          onClick: () => setKind(k),
        }, l))));
      body.push(h('label', { className: 'dshud-pfield', key: 'm' },
        h('span', { className: 'dshud-muted' }, T.model),
        h(PopSelect, {
          value: d.model ?? '',
          options: list.map((m) => ({ value: m.value, label: m.label ?? m.value })),
          emptyText: T.noDefault, placeholder: T.noDefault,
          onChange: (v) => setD('model', v),
        })));
      if (chosen) {
        for (const [key, flabel, optKey] of fields) {
          const opts = chosen[optKey];
          if (!Array.isArray(opts) || !opts.length) continue;
          body.push(h('label', { className: 'dshud-pfield', key },
            h('span', { className: 'dshud-muted' }, flabel),
            h(PopSelect, {
              value: d[key] ?? '',
              options: opts.map((o) => ({ value: String(o), label: String(o) })),
              emptyText: T.useDefault, placeholder: T.useDefault,
              onChange: (v) => setD(key, v),
            })));
        }
      }
      if (est?.estimate?.ok) {
        body.push(h('div', { className: est.verdict?.action === 'block' ? 'dshud-bad' : 'dshud-est', key: 'e' },
          `${T.estimate} ${est.estimate.credits} ${T.credits}${est.verdict?.action === 'block' ? `（超上限 ${est.limit}）` : ''}`));
      } else if (est && !est.estimate?.ok) {
        body.push(h('div', { className: 'dshud-muted', key: 'e' }, T.noPriceEst));
      }
      if (msg) body.push(h('div', { className: msg.ok ? 'dshud-ok' : 'dshud-bad', key: 'g' }, msg.text));
      body.push(h('div', { className: 'dshud-acts', key: 'a' },
        h('button', { className: 'dshud-btn dshud-btn-primary', onClick: save }, T.save),
        h('button', { className: 'dshud-btn', onClick: () => setOpen(false) }, T.close)));

      return h('div', { ref: rootRef, style: { position: 'relative' } },
        h('button', {
          type: 'button', className: 'dshud-pickbtn', onClick: () => setOpen((v) => !v),
          'aria-expanded': open, title: T.tabGen,
        }, h('span', { className: 'dshud-pickmark' }, '✦'), label, h('span', { className: 'dshud-pickchev' }, '▾')),
        open ? h('div', { className: 'dshud-pop' }, ...body) : null);
    }

    // ── 设置页：卡片化 ──────────────────────────────────────────
    function SettingsPage() {
      useStyleOnce('settings', CSS + `
.dshud-page { max-width: 660px; padding: 4px 2px 24px; color: var(--dsw-alias-label-primary, #f2f0fa); }
.dshud-card { border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.12));
  border-radius: 14px; padding: 14px 16px; margin-bottom: 14px;
  background: var(--dsw-alias-bg-layer-1, rgba(255,255,255,.03)); }
.dshud-card > h3 { font-size: 13.5px; margin: 0 0 8px; font-weight: 700;
  display: flex; align-items: center; gap: 8px; }
.dshud-card > h3::before { content: ''; width: 4px; height: 14px; border-radius: 2px;
  background: var(--dsw-alias-brand-primary, #8b7bff); }
.dshud-page p { font-size: 12px; line-height: 1.65; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.7)); margin: 0 0 8px; }
.dshud-field { display: flex; gap: 8px; align-items: center; margin: 8px 0; flex-wrap: wrap; }
.dshud-input { flex: 1; min-width: 220px; padding: 7px 10px; border-radius: 8px; font-size: 13px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.16));
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.05)); color: var(--dsw-alias-label-primary, #f2f0fa); }
.dshud-input::placeholder { color: var(--dsw-alias-label-secondary, rgba(242,240,250,.45)); }
.dshud-input:focus { outline: 2px solid var(--dsw-alias-brand-primary, #8b7bff); outline-offset: 1px; }
.dshud-ok { color: var(--dsw-alias-state-success-primary, #57d38c); font-size: 12.5px; }
.dshud-bad { color: var(--dsw-alias-state-error-primary, #ff7a6b); font-size: 12.5px; }
.dshud-table { width: 100%; border-collapse: collapse; font-size: 12.5px; color: inherit; }
.dshud-table th, .dshud-table td { text-align: left; padding: 7px 6px; border-bottom: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.1)); }
.dshud-table th { font-weight: 600; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.6)); font-size: 11.5px; }
.dshud-steps { font-size: 11.5px; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.65)); margin: 6px 0 0; padding-left: 16px; }
.dshud-badge { display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.16)); margin-left: 8px; }
/* 生成设置：每类一块 + 参数行内下拉 */
.dshud-kind { padding: 8px 0; }
.dshud-kind + .dshud-kind { border-top: 1px dashed var(--dsw-alias-border-l1, rgba(255,255,255,.08)); }
.dshud-kindhead { display: flex; align-items: baseline; gap: 10px; margin-bottom: 4px; }
.dshud-est { font-size: 11.5px; color: var(--dsw-alias-state-warn-primary, #ffcf6b); font-variant-numeric: tabular-nums; }
.dshud-pfields { display: flex; flex-wrap: wrap; gap: 8px 14px; }
.dshud-pfield { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.dshud-select { flex: none; min-width: 0; width: auto; max-width: 220px; padding: 5px 8px; font-size: 12px; }
/* 选择器相关样式（pickbtn/pop/popkind/psel）已移到主 CSS 块——
   ComposerPicker 独立挂载时不经过设置页，不能依赖这里的注入 */
/* —— 照 Our Free Model 的页签导航：sticky 毛玻璃 nav + tabs 容器 + glider 滑动高亮 —— */
.dshud-shell { display: flex; flex-direction: column; gap: 16px; max-width: 980px; }
.dshud-nav { position: sticky; top: 0; z-index: 30; display: grid; grid-template-columns: 1fr auto;
  align-items: center; gap: 8px 12px; padding: 10px 12px; border-radius: 16px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.18));
  background: var(--dsw-alias-bg-layer-2, rgba(30,28,44,.72));
  backdrop-filter: blur(20px) saturate(160%); -webkit-backdrop-filter: blur(20px) saturate(160%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.07), 0 8px 26px rgba(0,0,0,.1); }
.dshud-navbrand { display: flex; align-items: center; gap: 9px; font-weight: 700; font-size: 14px;
  letter-spacing: -.2px; white-space: nowrap; }
.dshud-navmark { width: 26px; height: 26px; border-radius: 9px; display: grid; place-items: center; flex: none;
  background: linear-gradient(145deg, var(--dsw-alias-brand-primary, #6a5ae0), var(--dsw-alias-state-warn-primary, #b06bff));
  box-shadow: 0 4px 12px rgba(120,90,255,.35), inset 0 1px 0 rgba(255,255,255,.22); overflow: hidden; }
.dshud-navmark img { width: 100%; height: 100%; object-fit: cover; }
.dshud-tabs { position: relative; grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 2px;
  padding: 3px; border-radius: 13px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.12));
  background: var(--dsw-alias-bg-layer-1, rgba(255,255,255,.04));
  box-shadow: inset 0 1px 2px rgba(0,0,0,.04); }
.dshud-tab { position: relative; z-index: 1; font: inherit; font-size: 12px; font-weight: 600;
  padding: 6px 13px; border-radius: 10px; border: 0; background: transparent;
  color: var(--dsw-alias-label-secondary, rgba(242,240,250,.62)); cursor: pointer; white-space: nowrap;
  flex: 1 1 auto; text-align: center; transition: color .2s ease; }
.dshud-tab[data-on="true"] { color: var(--dsw-alias-label-primary, #f2f0fa); }
.dshud-tabnum { font-variant-numeric: tabular-nums; font-weight: 600;
  color: var(--dsw-alias-label-secondary, rgba(242,240,250,.5)); margin-left: 6px; font-size: 11px; }
.dshud-tabglider { position: absolute; top: 0; left: 0; border-radius: 10px;
  background: var(--dsw-alias-bg-layer-3, rgba(255,255,255,.1));
  box-shadow: 0 3px 10px rgba(0,0,0,.14), inset 0 1px 0 rgba(255,255,255,.09);
  transition: transform .34s cubic-bezier(.22,.61,.36,1), width .34s cubic-bezier(.22,.61,.36,1), height .34s cubic-bezier(.22,.61,.36,1);
  pointer-events: none; }
.dshud-navtools { grid-column: 2; grid-row: 1; display: flex; align-items: center; justify-self: end; gap: 12px; flex-wrap: wrap; }
.dshud-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 4px 0 8px; }
.dshud-stat { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(255,255,255,.1));
  background: var(--dsw-alias-bg-layer-2, rgba(255,255,255,.04)); }
.dshud-statlabel { font-size: 11px; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.6)); }
.dshud-statnum { font-size: 19px; font-weight: 800; letter-spacing: -.3px; font-variant-numeric: tabular-nums; }
.dshud-statsub { font-size: 11px; color: var(--dsw-alias-label-secondary, rgba(242,240,250,.5)); }
      `);
      const [state, setState] = useState(null);
      const [key, setKey] = useState('');
      const [busy, setBusy] = useState(false);
      const [message, setMessage] = useState(null);
      const [error, setError] = useState('');
      const [pkgPath, setPkgPath] = useState('');
      const [pkgUrl, setPkgUrl] = useState('');
      const [installing, setInstalling] = useState(false);
      const [installLog, setInstallLog] = useState(null);
      const [size, setSize] = usePref('size', 58);
      const [chatOn, setChatOn] = usePref('chat', true);
      const [spendOn, setSpendOn] = usePref('spend', true);

      const load = async (refresh) => {
        try { setState(await api(`/state${refresh ? '?refresh=1' : ''}`)); setError(''); }
        catch (err) { setError(String(err?.message ?? err)); }
      };
      useEffect(() => { load(false); }, []);

      const submit = async () => {
        if (!key.trim()) return;
        setBusy(true); setMessage(null);
        try {
          const body = await api('/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey: key.trim() }),
          });
          setKey('');
          setMessage({ ok: true, text: body.stored ? `${T.loginOk} · ${T.storedHint}` : T.loginOk });
          if (body.state) setState(body.state); else load(true);
        } catch (err) {
          setMessage({ ok: false, text: `${T.loginFail}：${String(err?.message ?? err)}` });
        }
        setBusy(false);
      };

      const logout = async () => {
        setBusy(true); setMessage(null);
        try {
          const body = await api('/logout', { method: 'POST' });
          setMessage({ ok: true, text: T.logoutHint });
          if (body.state) setState(body.state); else load(true);
        } catch (err) {
          setMessage({ ok: false, text: String(err?.message ?? err) });
        }
        setBusy(false);
      };

      const checkCli = async () => {
        setBusy(true);
        try {
          const body = await api('/cli/status');
          setState((s) => ({ ...(s ?? {}), cli: body.cli }));
          setError('');
        } catch (err) { setError(String(err?.message ?? err)); }
        setBusy(false);
      };

      const install = async () => {
        setInstalling(true); setInstallLog(null); setMessage(null);
        const payload = {};
        if (pkgPath.trim()) payload.path = pkgPath.trim();
        else if (pkgUrl.trim()) payload.url = pkgUrl.trim();
        try {
          const body = await api('/cli/install', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          setInstallLog({ ok: body.ok, steps: body.steps ?? [] });
          setMessage({ ok: body.ok, text: body.ok ? (body.needsRestart ? `${T.cliDone} · ${T.cliNeedRestart}` : T.cliDone) : (body.error || T.loginFail) });
          if (body.cli) setState((s) => ({ ...(s ?? {}), cli: body.cli }));
        } catch (err) {
          setMessage({ ok: false, text: String(err?.message ?? err) });
        }
        setInstalling(false);
      };

      const snapshots = state?.snapshots ?? [];
      const updream = snapshots.find((s) => s.id === 'updream');
      const signedIn = Boolean(updream?.ok);
      const cli = state?.cli;
      const defaultPkg = state?.install?.defaultPackage ?? '';
      const official = state?.install?.official ?? '';

      // —— 照 Our Free Model：页签导航 + glider 滑动高亮 + 记住当前页 ——
      const TABS = [
        ['overview', T.tabOverview, null],
        ['account', T.tabAccount, signedIn ? 1 : 0],
        ['gen', T.tabGen, null],
        ['cli', T.tabCli, cli?.installed ? 1 : 0],
        ['providers', T.tabProviders, snapshots.filter((s) => s.enabled !== false).length],
        ['pet', T.petTitle, null],
      ];
      const [tab, setTab] = useState(() => {
        try {
          const saved = window.localStorage?.getItem('dsh-updream:tab');
          return TABS.some(([id]) => id === saved) ? saved : 'overview';
        } catch { return 'overview'; }
      });
      const tabRefs = useRef({});
      const [glider, setGlider] = useState({ left: 0, top: 0, width: 0, height: 0 });
      useEffect(() => {
        try { window.localStorage?.setItem('dsh-updream:tab', tab); } catch { /* 忽略 */ }
        const node = tabRefs.current[tab];
        if (node) setGlider({ left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight });
      }, [tab]);
      const onTabKeys = (event) => {
        const steps = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        if (!Object.prototype.hasOwnProperty.call(steps, event.key) && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1
          : (TABS.findIndex(([id]) => id === tab) + steps[event.key] + TABS.length) % TABS.length;
        setTab(TABS[index][0]);
        event.currentTarget.querySelectorAll('[role="tab"]')[index]?.focus();
      };

      const cards = {
        pet: h('div', null, h('div', { className: 'dshud-card' },
          h('h3', null, T.petTitle),
          h('div', { className: 'dshud-field' },
            h('span', { className: 'dshud-muted', style: { width: '56px' } }, T.petSize),
            h('input', { className: 'dshud-range', type: 'range', min: '40', max: '200', step: '4', value: size, onChange: (e) => setSize(Number(e.target.value)) }),
            h('span', { className: 'dshud-muted', style: { width: '40px' } }, `${size}px`)),
          h('div', { className: 'dshud-field' },
            h('span', { className: 'dshud-muted', style: { width: '84px' } }, T.chatOn),
            h(Switch, { checked: chatOn, onChange: setChatOn, label: T.chatOn })),
          h('div', { className: 'dshud-field' },
            h('span', { className: 'dshud-muted', style: { width: '84px' } }, T.spendOn),
            h(Switch, { checked: spendOn, onChange: setSpendOn, label: T.spendOn })),
          h('div', { className: 'dshud-field' },
            h('button', {
              className: 'dshud-btn',
              onClick: () => window.dispatchEvent(new Event('dsh-updream:resetpos')),
            }, T.resetPos),
            h('span', { className: 'dshud-muted' }, T.resetHint))),
          h(SoundCard, { T })),
        account: h('div', { className: 'dshud-card' },
          h('h3', null, T.loginTitle),
          h('p', null, T.loginHint),
          h('p', null,
            h('span', { className: signedIn ? 'dshud-ok' : 'dshud-bad' },
              signedIn ? `${T.loggedIn} · ${fmtCredits(updream.credits)} ${updream.unit ?? T.credits}` : T.notLoggedIn)),
          h('div', { className: 'dshud-field' },
            h('input', {
              className: 'dshud-input', type: 'password', autoComplete: 'off',
              placeholder: T.loginPlaceholder, value: key,
              onChange: (e) => setKey(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') submit(); },
            }),
            h('button', { className: 'dshud-btn dshud-btn-primary', onClick: submit, disabled: busy || !key.trim() },
              busy ? T.loggingIn : T.login),
            h('button', { className: 'dshud-btn', onClick: logout, disabled: busy }, T.logout),
            h('button', { className: 'dshud-btn', onClick: () => load(true), disabled: busy }, T.refresh)),
          h('p', null, T.keyHint),
          message ? h('div', { className: message.ok ? 'dshud-ok' : 'dshud-bad' }, message.text) : null),
        cli: h('div', { className: 'dshud-card' },
          h('h3', null, T.cliTitle),
          h('div', { className: 'dshud-field' },
            cli?.installed
              ? h('span', { className: 'dshud-ok' }, `${T.cliInstalled} · ${T.cliVersion} ${cli.version || '?'}`)
              : h('span', { className: 'dshud-bad' }, T.cliMissing),
            cli?.installed ? h('span', { className: 'dshud-badge' }, cli.onUserPath ? T.cliOnPath : T.cliNotOnPath) : null,
            h('button', { className: 'dshud-btn', onClick: checkCli, disabled: busy }, T.cliCheck)),
          cli?.path ? h('p', { className: 'dshud-muted' }, `${T.cliPath}：${cli.path}`) : null,
          h('p', null, T.cliHint),
          official ? h('p', { className: 'dshud-muted', style: { wordBreak: 'break-all' } }, official) : null,
          h('div', { className: 'dshud-field' },
            h('button', { className: 'dshud-btn dshud-btn-primary', onClick: install, disabled: installing },
              installing ? T.cliInstalling : T.cliInstall),
            h('span', { className: 'dshud-muted' },
              pkgPath.trim() || pkgUrl.trim() ? T.cliUsingCustom : T.cliUsingOfficial)),
          h('details', { style: { margin: '6px 0' } },
            h('summary', { className: 'dshud-muted' }, T.cliAdvanced),
            h('div', { className: 'dshud-field' },
              h('input', { className: 'dshud-input', placeholder: defaultPkg || T.cliLocalPlaceholder, value: pkgPath, onChange: (e) => setPkgPath(e.target.value) }),
              h('input', { className: 'dshud-input', placeholder: T.cliUrlPlaceholder, value: pkgUrl, onChange: (e) => setPkgUrl(e.target.value) }))),
          installLog ? h('ul', { className: 'dshud-steps' }, (installLog.steps || []).map((s, i) => h('li', { key: i }, s))) : null),
        providers: h('div', { className: 'dshud-card' },
          h('h3', null, T.providers),
          error ? h('div', { className: 'dshud-bad' }, `${T.fail}：${error}`) : null,
          snapshots.length === 0
            ? h('p', null, T.loading)
            : h('table', { className: 'dshud-table' },
              h('thead', null, h('tr', null, h('th', null, T.providers), h('th', null, T.remained), h('th', null, T.selected))),
              h('tbody', null, snapshots.map((s) => h('tr', { key: s.id },
                h('td', null, s.label ?? s.id),
                h('td', null, s.ok ? `${fmtCredits(s.credits)} ${s.unit ?? T.credits}` : h('span', { className: 'dshud-bad' }, s.error ?? T.fail)),
                h('td', null, h('input', {
                  type: 'radio', checked: (state.selected ?? '') === s.id,
                  onChange: async () => {
                    try { setState(await api('/select', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id }) })); }
                    catch { /* 忽略 */ }
                  },
                })),
              ))))),
        gen: h(GenSettings, {
          T,
          initial: state?.settings,
          onSaved: (next) => setState((s) => ({ ...(s ?? {}), settings: next })),
        }),
      };

      const overview = h('div', { className: 'dshud-card' },
        h('h3', null, T.tabOverview),
        h('div', { className: 'dshud-grid' },
          h('div', { className: 'dshud-stat' },
            h('span', { className: 'dshud-statlabel' }, T.balance),
            h('span', { className: 'dshud-statnum' }, updream?.ok ? fmtCredits(updream.credits) : '—'),
            h('span', { className: 'dshud-statsub' }, updream?.ok ? (updream.unit ?? T.credits) : T.noData)),
          h('div', { className: 'dshud-stat' },
            h('span', { className: 'dshud-statlabel' }, T.today),
            h('span', { className: 'dshud-statnum' }, typeof updream?.today === 'number' ? fmtCredits(updream.today) : '—'),
            h('span', { className: 'dshud-statsub' }, updream?.membership ?? '')),
          h('div', { className: 'dshud-stat' },
            h('span', { className: 'dshud-statlabel' }, T.cliTitle),
            h('span', { className: 'dshud-statnum', style: { fontSize: '15px' } }, cli?.installed ? (cli.version || T.cliInstalled) : T.cliMissing),
            h('span', { className: 'dshud-statsub' }, cli?.onUserPath ? T.cliOnPath : T.cliNotOnPath)),
          h('div', { className: 'dshud-stat' },
            h('span', { className: 'dshud-statlabel' }, T.history),
            h('span', { className: 'dshud-statnum', style: { fontSize: '15px' } },
              (state?.history ?? []).length ? `-${fmtCredits((state.history ?? []).reduce((s, x) => s + Math.abs(x.delta), 0))}` : '—'),
            h('span', { className: 'dshud-statsub' }, `${(state?.history ?? []).length}`))),
        (state?.history ?? []).slice(0, 5).length
          ? h('div', null,
            h('div', { className: 'dshud-h' }, T.spendChart),
            h(SpendChart, { history: state?.history ?? [], T }),
            h('div', { className: 'dshud-h' }, T.history),
            (state.history ?? []).slice(0, 5).map((item) => h('div', { className: 'dshud-row', key: item.at },
              h('span', { className: 'dshud-muted' }, fmtTime(item.at)),
              h('span', null,
                h('span', { className: 'dshud-spend' }, `-${fmtCredits(Math.abs(item.delta))} `),
                h('span', { className: 'dshud-muted' }, item.unit ?? T.credits)))))
          : h('p', { className: 'dshud-muted' }, T.emptyHistory));

      return h('div', { className: 'dshud-page' },
        h('div', { className: 'dshud-shell' },
          h('div', { className: 'dshud-nav' },
            h('span', { className: 'dshud-navbrand' },
              h('span', { className: 'dshud-navmark', 'aria-hidden': 'true' },
                h('img', { src: '/dsh-updream/assets/musume-avatar.png', alt: '' })),
              T.widgetTitle),
            h('div', { className: 'dshud-navtools' },
              h('button', { className: 'dshud-btn', onClick: () => load(true), disabled: busy }, busy ? T.refreshing : T.refresh))),
          h('div', { className: 'dshud-tabs', role: 'tablist', 'aria-label': T.settingsTitle, onKeyDown: onTabKeys },
            h('span', { className: 'dshud-tabglider', 'aria-hidden': 'true',
              style: { transform: `translate(${glider.left}px, ${glider.top}px)`, width: `${glider.width}px`, height: `${glider.height}px` } }),
            TABS.map(([id, label, num]) => h('button', {
              key: id, type: 'button', role: 'tab', 'aria-selected': tab === id ? 'true' : 'false',
              className: 'dshud-tab', 'data-on': tab === id ? 'true' : 'false',
              tabIndex: tab === id ? 0 : -1,
              ref: (node) => { tabRefs.current[id] = node; },
              onClick: () => setTab(id),
            }, label, num === null ? null : h('span', { className: 'dshud-tabnum' }, String(num))))),
          tab === 'overview' ? overview : cards[tab]));
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-updream-credits',
          order: 60,
        }, Widget));

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-updream',
          order: 42,
          label: () => T.settingsTitle,
        }, SettingsPage));

        // 聊天框工具行左侧的生成模型选择器（list 槽，不遮蔽宿主聊天模型栏）。
        // 该槽 scope=session：注册随每个会话的 composer 挂载生效。
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-updream-picker',
          order: 5,
        }, () => h(ComposerPicker, { T })));
      },
    };
  },
});
