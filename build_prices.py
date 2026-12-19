# -*- coding: utf-8 -*-
"""
从 lib/prices.raw.json（官方计费表抓取）+ lib/models.json 重建 lib/prices.json。
价格表随官方调整时重跑本脚本即可，不用手改 JSON。
匹配只做严格 label 全等 + 人工核对过的显式别名；模糊匹配一律拒绝
（实测会把 Seedance 2.0 Fast 错配到 sed2、Kling 2.5 错配到 Turbo——
错价格比没价格更危险，拦截会拿错数字做决定）。匹配不上老实返回 noPrice。
"""
import json
import os
import re

base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib")
models = json.load(open(base + r"\models.json", encoding="utf-8"))
raw = json.load(open(base + r"\prices.raw.json", encoding="utf-8"))


def norm(s):
    s = (s or "").lower().strip().replace("（", "(").replace("）", ")")
    return re.sub(r"\s+", "", s)


ALIASES = {
    "minimaxmusic2.6": "music-2.6",
    "minimaxespeech2.8hd": "speech-2.8-hd",
    "minimaxespeech2.8turbo": "speech-2.8-turbo",
    "seedaudio1.0": "seed-audio-1.0",
}


def parse_cost(text):
    m = re.match(r"\s*(\d+(?:\.\d+)?)\s*/\s*(张|秒|次|百字符)", text or "")
    if not m:
        return None
    mr = re.search(r"每[张秒]参考(?:视频|图)\s*\+(\d+)", text or "")
    return {"rate": float(m.group(1)), "unit": m.group(2),
            "ref": float(mr.group(1)) if mr else 0}


out = {}
for kind, pkey in [("image", "image"), ("video", "video"), ("music", "audio"), ("audio", "audio")]:
    by_label = {}
    for m in models.get(kind, []):
        by_label[norm(m.get("label"))] = m.get("value")
        by_label[norm(m.get("value"))] = m.get("value")
    index = {}
    matched = unmatched = 0
    for row in raw[pkey]:
        value = by_label.get(norm(row[0])) or ALIASES.get(norm(row[0]))
        if value is None:
            unmatched += 1
            continue
        matched += 1
        spec = parse_cost(row[-1])
        if not spec:
            continue
        key = norm(row[1]) if len(row) > 2 and row[1] else ""
        slot = index.setdefault(value, {})
        prev = slot.get(key)
        slot[key] = spec if (prev is None or spec["rate"] > prev["rate"]) else prev
    out[kind] = index
    print(f"{kind}: 行匹配 {matched}，未匹配 {unmatched}，模型数 {len(index)}")

json.dump(out, open(base + r"\prices.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("→ lib/prices.json")
