import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 积分估算：按官方计费表（lib/prices.json）估一次生成的消耗。
 *
 * 计费表是中文 label 组织的，构建时已做**严格** label→value 归一
 * （模糊匹配一律拒绝——实测会把 Seedance 2.0 Fast 错配到 sed2、
 *  Kling 2.5 错配到 Turbo；错价格比没价格更危险）。
 * 所以这里查不到就老实返回 noPrice，绝不猜一个数。
 *
 * 计费单位（从表里读）：
 *   图片 /张   → 价 × 张数（参考图另加 ref）
 *   视频 /秒   → 价 × 时长（参考视频另加 ref×秒）；/次 则是固定价
 *   音频 /次 /秒 /百字符
 */

const HERE = dirname(fileURLToPath(import.meta.url));
let PRICES = null;
function prices() {
  if (PRICES) return PRICES;
  try {
    PRICES = JSON.parse(readFileSync(join(HERE, 'prices.json'), 'utf8'));
  } catch {
    PRICES = { image: {}, video: {}, music: {}, audio: {} };
  }
  return PRICES;
}

const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s（）()]/g, '');

/** 在 kind 的档位键里找与 want 最接近的键（大小写/空格无关，允许 1K↔1k）。 */
function pickTier(tiers, want) {
  if (!want) {
    // 未指定档位 → 取最贵档（保守：宁可高估）
    let worst = null;
    for (const v of Object.values(tiers)) if (!worst || v.rate > worst.rate) worst = v;
    return worst;
  }
  const k = norm(want);
  if (tiers[k]) return tiers[k];
  // 前缀匹配（"1080p/24" 这类复合档位）
  for (const [key, spec] of Object.entries(tiers)) if (key.startsWith(k) || k.startsWith(key)) return spec;
  return null;
}

/**
 * 估算一次生成。
 * @param kind image|video|music|audio
 * @param model 模型 value
 * @param params {num_images, reference_images, duration, resolution, image_resolution, image_quality, ...}
 */
export function estimate(kind, model, params = {}) {
  const table = prices()[kind] ?? {};
  const tiers = table[model];
  if (!tiers) return { ok: false, reason: 'noPrice', model, kind };

  // 档位键：图片是 "res/quality"，视频是 res，音频常为空
  const wantTier = kind === 'image'
    ? [params.image_resolution, params.image_quality].filter(Boolean).join('/')
    : (params.resolution ?? params.format ?? '');
  let spec = pickTier(tiers, wantTier);
  if (!spec && wantTier) spec = pickTier(tiers, ''); // 档位没对上 → 用最贵档
  if (!spec) return { ok: false, reason: 'noTier', model, kind };

  let total = spec.rate;
  const notes = [];

  if (spec.unit === '张') {
    const n = Math.max(1, Number(params.num_images) || 1);
    total = spec.rate * n;
    if (n > 1) notes.push(`${n} 张`);
  } else if (spec.unit === '秒') {
    const dur = Number(params.duration);
    if (Number.isFinite(dur) && dur > 0) {
      total = spec.rate * dur;
      notes.push(`${dur} 秒`);
    } else {
      // 时长未知 → 按 5 秒估（视频默认时长量级），并说明
      total = spec.rate * 5;
      notes.push('时长按 5 秒估');
    }
  } else if (spec.unit === '百字符') {
    const len = Number(params.textLength);
    if (Number.isFinite(len) && len > 0) {
      total = spec.rate * Math.ceil(len / 100);
      notes.push(`${len} 字符`);
    }
  }

  if (spec.ref > 0) {
    const refs = Array.isArray(params.reference_images) ? params.reference_images.length
      : (Number(params.num_references) || 0);
    if (refs > 0) {
      const extra = spec.unit === '秒' ? spec.ref * (total / spec.rate) : spec.ref * refs;
      total += extra;
      notes.push(`${refs} 个参考 +${Math.round(extra)}`);
    }
  }

  total = Math.round(total * 10) / 10;
  return { ok: true, credits: total, unit: spec.unit, notes, tier: wantTier || '(默认最贵档)' };
}

/** 上限判定。返回 allow / block / unknown。 */
export function checkLimit(est, limit, allowUnknown) {
  if (!Number.isFinite(limit) || limit <= 0) return { action: 'allow', reason: 'noLimit' };
  if (!est?.ok) return allowUnknown ? { action: 'allow', reason: 'noPrice' } : { action: 'block', reason: 'noPrice' };
  return est.credits > limit ? { action: 'block', reason: 'over', credits: est.credits, limit }
    : { action: 'allow', reason: 'within', credits: est.credits, limit };
}

/** 从 args 里解析生成类型与参数（供工具自动套默认+估算）。 */
export function parseGenerateArgs(args) {
  const kind = args[1];
  if (!['image', 'video', 'music', 'audio', 'text'].includes(kind)) return null;
  const params = {};
  let model = null;
  for (let i = 2; i < args.length; i += 1) {
    const a = String(args[i]);
    if (a === '--model' && args[i + 1]) { model = String(args[i + 1]); i += 1; continue; }
    if (a.startsWith('--param')) {
      // --param k=v 或 --param k=v（值可能含 =）
      const kv = String(args[i + 1] ?? '');
      const eq = kv.indexOf('=');
      if (eq > 0) {
        const key = kv.slice(0, eq);
        let val = kv.slice(eq + 1);
        try { val = JSON.parse(val); } catch { /* 保持字符串 */ }
        params[key] = val;
      }
      i += 1;
    }
  }
  return { kind, model, params };
}