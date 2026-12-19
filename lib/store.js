import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * 生成设置的持久化。
 *
 * 存 `~/.dsh/updream-credits/settings.json`（用户级数据，不是会话状态）。
 * 走文件而不是 configEditor：configEditor 写回 profile patch 层，用户手改的
 * cordis.patch.yml 会被覆盖——设置页存的应是「运行时偏好」，与声明式配置分开。
 * 写盘用临时文件 + rename，避免半写损坏。
 *
 * 目录可用 DSH_UPDREAM_STORE_DIR 覆盖（测试用，避免污染真实设置）。
 * 惰性求值而不是顶层常量：顶层常量会被 import 顺序绑死，测试设 env 就来不及。
 */

function file() {
  const override = process.env.DSH_UPDREAM_STORE_DIR;
  const dir = override ? String(override) : join(homedir(), '.dsh', 'updream-credits');
  return { dir, path: join(dir, 'settings.json') };
}

export const DEFAULT_SETTINGS = {
  // 每类生成的默认模型与参数；null = 不覆盖，交给 agent/CLI 自己决定
  defaults: {
    image: { model: null, ratio: null, image_resolution: null, image_quality: null },
    video: { model: null, resolution: null, duration: null, aspect_ratio: null,
      bitrate_mode: null, output_format: null, mode: null },
    music: { model: null, format: null },
    audio: { model: null, voice_id: null, speed: null },
  },
  // 单次生成积分上限；0/未设 = 不拦截
  creditLimit: 0,
  // 无价格表的模型：true=放行并提示（默认），false=直接拦
  allowUnknownPrice: true,
  // 桌宠点击音效：off 关闭 / normal 摸头短音 / music 逐片放歌（快速点击连成一首）
  sound: {
    mode: 'off',
    track: '',        // 空 = 用随包的 song.m4a；导入后是用户目录里的绝对路径（兼容旧单曲）
    slice: 0.55,      // music 模式每次点击吃多少秒
    // 歌单：自建导入多首。每项 { name, audio, mv?, lyric? }
    //   audio = 音频文件绝对路径（Web Audio 解码用）
    //   mv    = 视频文件绝对路径（mp4 自带画面，可选）
    //   lyric = 提取的歌词文本（内嵌标签或 ASR），可选
    playlist: [],
    playlistIndex: 0, // 当前播放第几首
  },
};

function deepMerge(base, patch) {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
      out[k] = deepMerge(base[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function loadSettings() {
  try {
    const { path } = file();
    if (!existsSync(path)) return structuredClone(DEFAULT_SETTINGS);
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    return deepMerge(structuredClone(DEFAULT_SETTINGS), raw);
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(patch) {
  const next = deepMerge(loadSettings(), patch);
  const { dir, path } = file();
  try {
    mkdirSync(dir, { recursive: true });
    const tmp = `${path}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    if (existsSync(path)) {
      try { renameSync(path, `${path}.bak`); } catch { /* 备份失败不影响主写入 */ }
    }
    renameSync(tmp, path);
    return { ok: true, settings: next };
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error), settings: loadSettings() };
  }
}