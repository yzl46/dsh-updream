import { existsSync, mkdirSync, copyFileSync, statSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, extname, basename } from 'node:path';
import { execFile } from 'node:child_process';

/**
 * 桌宠点击音效。
 *
 * 两种模式：
 *   normal = 每次点击放一个短「摸头」音
 *   music  = 每次点击放**下一小段**歌，快速点击就连成一首（客户端按切片推进游标）
 *
 * 曲目：默认用随包 assets/sound/song.m4a；导入的曲目转码后存用户目录
 * （`~/.dsh/updream-credits/sound/`），插件升级不会丢。
 * 只用 AAC/m4a —— 这台机器的 ffmpeg 没编 libmp3lame（实测），m4a 浏览器全支持。
 */

const BROWSER_AUDIO = new Set(['.m4a', '.mp3', '.wav', '.ogg', '.oga', '.opus', '.aac', '.flac']);
// 视频扩展：导入时保留原文件当 MV（自带画面），另抽音轨当音频
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v', '.flv']);

export function soundsDir() {
  const dir = join(homedir(), '.dsh', 'updream-credits', 'sound');
  try { mkdirSync(dir, { recursive: true }); } catch { /* 由调用方报错 */ }
  return dir;
}

/** ffmpeg：优先环境变量，其次 motion-harness 运行时缓存，最后 PATH。 */
export function ffmpegBin() {
  if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  const mh = join(homedir(), 'AppData', 'Local', 'mh', 'cache-v2', 'runtime');
  try {
    if (existsSync(mh)) {
      for (const id of readdirSync(mh)) {
        const p = join(mh, id, 'media', 'ffmpeg.exe');
        if (existsSync(p)) return p;
      }
    }
  } catch { /* 忽略 */ }
  return 'ffmpeg';
}

/** 解析当前生效的曲目音频。优先歌单当前项，回退旧 track，再回退随包默认。 */
export function resolveTrack(settings, bundledDir) {
  const item = currentPlaylistItem(settings);
  if (item?.audio && existsSync(item.audio)) {
    return { path: item.audio, contentType: BROWSER_AUDIO.has(extname(item.audio).toLowerCase()) ? 'audio/mp4' : 'application/octet-stream' };
  }
  const custom = settings?.sound?.track;
  if (custom && existsSync(custom)) {
    return { path: custom, contentType: BROWSER_AUDIO.has(extname(custom).toLowerCase()) ? 'audio/mp4' : 'application/octet-stream' };
  }
  const def = join(bundledDir, 'song.m4a');
  return existsSync(def) ? { path: def, contentType: 'audio/mp4' } : null;
}

/** 歌单当前项。 */
function currentPlaylistItem(settings) {
  const pl = settings?.sound?.playlist;
  if (!Array.isArray(pl) || !pl.length) return null;
  const idx = Number(settings?.sound?.playlistIndex);
  return pl[Number.isFinite(idx) ? idx : 0] ?? pl[0] ?? null;
}

/** 当前曲目的 MV（视频文件，若有）。 */
export function resolveMv(settings) {
  const item = currentPlaylistItem(settings);
  if (item?.mv && existsSync(item.mv)) return { path: item.mv, contentType: 'video/mp4' };
  return null;
}

/** 当前曲目的歌词（若有）。 */
export function resolveLyric(settings) {
  const item = currentPlaylistItem(settings);
  if (!item?.lyric) return null;
  return { text: item.lyric, source: item.lyricSource ?? 'tag' };
}

export function popTrack(bundledDir) {
  // 普通模式音效 = dsh-whale-widget 同款（其默认 press 音 Ya1.mp3，whale lib/index.js:58）
  const p = join(bundledDir, 'press.mp3');
  return existsSync(p) ? { path: p, contentType: 'audio/mpeg' } : null;
}

/**
 * 导入曲目到歌单：返回 { ok, name, audio, mv?, lyric?, lyricSource? }。
 * - 视频（mp4/webm/mov...）：保留原文件当 MV（自带画面），另抽音轨转 m4a 当音频，再提取歌词。
 * - 音频：直接复制，提取歌词。
 * - 歌词：先读内嵌标签（ffmpeg ffmetadata 的 lyric 字段），无则试 ASR
 *   （仅当本地装了 whisper/faster_whisper 才用，否则优雅降级为无歌词）。
 */
export function importTrack(srcPath) {
  const src = String(srcPath ?? '').trim();
  if (!src) return { ok: false, error: '路径为空' };
  if (!existsSync(src)) return { ok: false, error: `文件不存在：${src}` };
  let size = 0;
  try { size = statSync(src).size; } catch { /* 忽略 */ }
  if (size > 200 * 1024 * 1024) return { ok: false, error: '文件超过 200MB' };

  const ext = extname(src).toLowerCase();
  const dir = soundsDir();
  const stamp = Date.now();
  const name = basename(src);

  // 视频：保留原文件当 MV，抽音轨转 m4a 当音频
  if (VIDEO_EXT.has(ext)) {
    const mvPath = join(dir, `mv-${stamp}${ext}`);
    const audioOut = join(dir, `track-${stamp}.m4a`);
    try { copyFileSync(src, mvPath); }
    catch (error) { return { ok: false, error: `复制 MV 失败：${String(error?.message ?? error)}` }; }
    return new Promise((resolve) => {
      execFile(ffmpegBin(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-vn',
        '-c:a', 'aac', '-b:a', '128k', '-f', 'ipod', audioOut], { timeout: 120000 }, (error) => {
        if (error) return resolve({ ok: false, error: `抽音轨失败：${String(error.message ?? error).slice(0, 200)}` });
        if (!existsSync(audioOut)) return resolve({ ok: false, error: '抽音轨未产出文件' });
        extractLyric(audioOut).then((l) => resolve({ ok: true, name, audio: audioOut, mv: mvPath, lyric: l?.text ?? null, lyricSource: l?.source ?? null }));
      });
    });
  }

  // 音频：直接复制（浏览器/Web Audio 都能播），提取歌词
  if (BROWSER_AUDIO.has(ext)) {
    const keep = join(dir, `track-${stamp}${ext}`);
    try { copyFileSync(src, keep); }
    catch (error) { return { ok: false, error: `复制失败：${String(error?.message ?? error)}` }; }
    return extractLyric(keep).then((l) => ({ ok: true, name, audio: keep, lyric: l?.text ?? null, lyricSource: l?.source ?? null }));
  }

  // 其它格式：ffmpeg 转 m4a
  const out = join(dir, `track-${stamp}.m4a`);
  return new Promise((resolve) => {
    execFile(ffmpegBin(), ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-vn',
      '-c:a', 'aac', '-b:a', '128k', '-f', 'ipod', out], { timeout: 120000 }, (error) => {
      if (error) return resolve({ ok: false, error: `转码失败：${String(error.message ?? error).slice(0, 200)}` });
      if (!existsSync(out)) return resolve({ ok: false, error: '转码未产出文件' });
      extractLyric(out).then((l) => resolve({ ok: true, name, audio: out, lyric: l?.text ?? null, lyricSource: l?.source ?? null }));
    });
  });
}

/** 提取歌词：先内嵌标签，无则 ASR。返回 { text, source } 或 null。 */
export function extractLyric(audioPath) {
  return extractLyricTag(audioPath).then((tag) => {
    if (tag) return { text: tag, source: 'tag' };
    return extractLyricAsr(audioPath).then((asr) => (asr ? { text: asr, source: 'asr' } : null));
  });
}

/** 读音频内嵌歌词标签（ffmpeg ffmetadata 的 lyric / LYRICS 字段）。 */
function extractLyricTag(audioPath) {
  return new Promise((resolve) => {
    execFile(ffmpegBin(), ['-hide_banner', '-loglevel', 'error', '-i', audioPath,
      '-map_metadata', '0', '-f', 'ffmetadata', '-'], { timeout: 30000 }, (error, stdout) => {
      if (error) return resolve(null);
      const lines = String(stdout ?? '').split(/\r?\n/);
      let lyric = null;
      for (const line of lines) {
        const m = /^(?:lyric|LYRICS)=(.*)$/i.exec(line.trim());
        if (m) lyric = (lyric ? lyric + '\n' : '') + m[1].replace(/\\n/g, '\n').replace(/\\r/g, '');
      }
      resolve(lyric || null);
    });
  });
}

/** ASR 后备：本地有 whisper / faster_whisper 才转写（截前 90 秒），否则 null（优雅降级）。 */
function extractLyricAsr(audioPath) {
  return new Promise((resolve) => {
    const py = process.env.PYTHON || 'python';
    // 模型缓存与镜像：避免 host 调 Python 时走被墙的 HuggingFace
    const env = { ...process.env, HF_HOME: join(homedir(), '.dsh', 'updream-credits', 'hf-cache'), HF_ENDPOINT: 'https://hf-mirror.com' };
    execFile(py, ['-c', 'import importlib\ntry:\n    importlib.import_module("faster_whisper");print("faster_whisper")\nexcept Exception:\n    importlib.import_module("whisper");print("whisper")'],
      { timeout: 20000, env }, (error, stdout) => {
      if (error) return resolve(null);
      const mod = String(stdout ?? '').trim().split('\n').filter(Boolean)[0];
      if (mod !== 'faster_whisper' && mod !== 'whisper') return resolve(null);
      const p = String(audioPath).replace(/'/g, "\\'");
      const script = mod === 'faster_whisper'
        ? `from faster_whisper import WhisperModel\nm=WhisperModel('base',device='cpu',compute_type='int8')\nsegs,_=m.transcribe(r'${p}',language='zh',beam_size=1,condition_on_previous_text=False,vad_filter=True)\nprint(''.join(s.text for s in segs)[:4000])`
        : `import whisper\nm=whisper.load_model('base')\nr=m.transcribe(r'${p}',language='zh',beam_size=1,condition_on_previous_text=False,fp16=False)\nprint(r['text'][:4000])`;
      execFile(py, ['-c', script], { timeout: 300000, env }, (error2, out2) => {
        if (error2) return resolve(null);
        resolve(String(out2 ?? '').trim() || null);
      });
    });
  });
}