# -*- coding: utf-8 -*-
"""
贴纸抠图（F-7 流程修正版）。

背景判定 = 与**上/左/右三边**连通的近背景色像素。
- 三边而非四边：娘的身体在底边截断（卫衣合法贴底），四边 flood 会从底边
  渗进卫衣。底边背景经左右边角绕行照样会被抓到。
- 高分辨率先抠再缩：2048 下白描边厚实封闭；先缩到 512 会把描边与背景
  混色变薄产生缝隙 → 卫衣（色距背景仅 13）被穿透挖空。这是上一轮我
  重采样时引入的回归，教训：**抠图必须在原分辨率做，缩放放最后**。
- 闭运算 binary_closing 堵缝（不是 opening——opening 会在白描边造缝隙）。
自检：卫衣采样点 alpha 必须 >120，否则报错退出（不靠肉眼看图）。
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

BASE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(BASE, "assets")
# 源图从命令行传入，不硬编码本机临时路径
SRC = sys.argv[1] if len(sys.argv) > 1 else ""
if not SRC:
    sys.exit("用法: python cut_pet.py <源图路径>  （例: python cut_pet.py chibi2.png）")
DST = os.path.join(ASSETS, "musume-avatar.png")
# 带底备份写到系统临时目录，不污染仓库
BG = os.path.join(os.environ.get("TMP", os.environ.get("TEMP", "/tmp")), "musume-avatar_bg.png")

im = Image.open(SRC).convert("RGBA")
w0, h0 = im.size
a = np.asarray(im).astype(np.int16)
rgb = a[..., :3]

# 背景色 = 三边（不含底边）像素中位数
edge = np.concatenate([rgb[0], rgb[:, 0], rgb[:, -1]])
bg = np.median(edge, axis=0)
near_bg = (np.abs(rgb - bg).sum(axis=2) < 90)

# 与上/左/右三边连通的近背景 = 背景
lab, n = ndimage.label(near_bg)
border_labels = set(np.unique(np.concatenate([lab[0], lab[:, 0], lab[:, -1]]))) - {0}
bg_mask = np.isin(lab, list(border_labels))

fg = ~bg_mask
# 闭运算堵描边缝隙（核按分辨率缩放：512 基准 9px → 原图比例）
k = max(9, int(round(9 * w0 / 512)))
if k % 2 == 0:
    k += 1
fg = ndimage.binary_closing(fg, structure=np.ones((k, k)))
fg = ndimage.binary_fill_holes(fg)
lab2, n2 = ndimage.label(fg)
if n2 > 1:
    sizes = ndimage.sum(fg, lab2, range(1, n2 + 1))
    fg = lab2 == (1 + int(np.argmax(sizes)))
fg = ndimage.binary_fill_holes(fg)

# 高分辨率下羽化，再缩到 512
fgf = ndimage.gaussian_filter(fg.astype(np.float32), max(0.6, w0 / 512 * 0.6))
alpha = np.clip((fgf - 0.25) / 0.5, 0, 1)
out = a.copy().astype(np.uint8)
out[..., 3] = (alpha * 255).round().astype(np.uint8)

# 去暗边：边缘半透明像素是「前景色×alpha + 背景色×(1-alpha)」的混合，
# 直接保留会在浅底上留一圈暗色轮廓（用户看到的「没抠干净」）。
# 用背景中位数做 unpremultiply 还原纯前景色；只作用边缘带(alpha 0.10~0.95)，
# 主体(alpha>0.95)与近透明(alpha<0.10)不动，避免破坏角色本色。
alpha_f = alpha
edge = (alpha_f > 0.10) & (alpha_f < 0.95)
w = alpha_f[..., None]
bg_f = bg.astype(np.float32)
rgb_f = a[..., :3].astype(np.float32)
denom = np.where(w > 0.02, w, np.ones_like(w))
clean = (rgb_f - bg_f * (1 - w)) / denom
clean = np.clip(clean, 0, 255)
out[..., :3] = np.where(edge[..., None], clean, rgb_f).astype(np.uint8)

img = Image.fromarray(out)

# 自检（原分辨率坐标）：卫衣胸口/下摆必须不透明
h, w = alpha.shape
for cy, cx, name in [(int(h * 0.88), int(w * 0.50), "卫衣胸口"), (int(h * 0.94), int(w * 0.42), "卫衣左下")]:
    av = alpha[cy, cx]
    print(f"  {name} ({cx},{cy}) alpha={av:.0f} 原色={list(a[cy, cx, :3].astype(int))}")
    assert av > 0.5, "卫衣被挖空！背景穿透"

# 缩放放最后
img = img.resize((512, 512), Image.LANCZOS)
img.save(DST, optimize=True)
im.save(BG)  # 带底备份（原分辨率）

arr = np.asarray(img)
print(f"透明占比 {(arr[..., 3] < 90).mean():.3f}  前景 {(arr[..., 3] > 200).mean():.3f}")
print("→", DST)
