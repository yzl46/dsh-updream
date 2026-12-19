/**
 * 从 generate 的 stdout 提取成果（桌宠「生成完成提醒」的数据源）。
 *
 * 只有 `--wait` 且 status=completed 时才有 result_urls；未加 --wait 的只有 task_id，
 * 那种情况一律返回 null——**不假装知道结果**。
 * 单独成模块是为了能拿真实 stdout 样本做断言（之前埋在 index.js 里不可测）。
 */
export function parseResult(stdout, kindHint) {
  try {
    const text = String(stdout ?? '');
    const m = text.match(/\{/);
    if (!m) return null;
    const json = JSON.parse(text.slice(m.index));
    const dd = json?.data;
    if (!dd || dd.status !== 'completed') return null;
    const urls = Array.isArray(dd.task?.result_urls) ? dd.task.result_urls
      : Array.isArray(dd.result_urls) ? dd.result_urls : [];
    if (!urls.length) return null;
    return {
      at: Date.now(),
      kind: String(dd.kind ?? kindHint ?? ''),
      model: String(dd.task?.result?.model_name ?? ''),
      urls: urls.slice(0, 4),
      credits: Number.isFinite(dd.frozen_credits) ? Number(dd.frozen_credits) : null,
    };
  } catch {
    return null;
  }
}