# -*- coding: utf-8 -*-
"""去除模板图片底部的风格标签（伪水印）。
用周围背景像素插值/同色填充修复，保留其余设计元素。
支持多段（segments）以处理标签跨越卡片边界的情况。
"""
import os
import numpy as np
from PIL import Image

SRC_DIR = r"D:\DSH\dsh-home\redbook-card\templates"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "output", "clean_templates")
os.makedirs(OUT_DIR, exist_ok=True)

W, H = 1080, 1440


def inpaint_vertical(arr, box):
    """用上下边界像素垂直线性插值填充矩形（适合垂直渐变背景）。"""
    x0, y0, x1, y1 = box
    out = arr.copy().astype(float)
    pad = 5
    top = out[max(0, y0 - pad):y0, x0:x1].mean(axis=0)
    bot = out[min(H, y1):y1 + pad, x0:x1].mean(axis=0)
    h = y1 - y0
    for i, y in enumerate(range(y0, y1)):
        t = i / max(1, h - 1)
        out[y, x0:x1] = top * (1 - t) + bot * t
    return np.clip(out, 0, 255).astype(np.uint8)


def inpaint_horizontal(arr, box, src_x0=None):
    """用右侧同区域干净像素填充（适合半透明卡片等水平均匀区域）。"""
    x0, y0, x1, y1 = box
    out = arr.copy()
    width = x1 - x0
    sx = src_x0 if src_x0 is not None else min(x1 + 60, W - width - 10)
    out[y0:y1, x0:x1] = out[y0:y1, sx:sx + width]
    return out


def clean(path, segments):
    img = Image.open(path).convert("RGB")
    arr = np.array(img)
    for seg in segments:
        box = seg["box"]
        mode = seg["mode"]
        if mode == "horizontal":
            arr = inpaint_horizontal(arr, box, seg.get("src_x0"))
        else:
            arr = inpaint_vertical(arr, box)
    name = os.path.basename(path)
    out = os.path.join(OUT_DIR, name)
    Image.fromarray(arr).save(out, "PNG")
    print("  segments:", segments)
    return out


# 精确框由 probe_labels.py 测得文字实测范围，四周留 ~6px 余量。
# 每文件名 -> 段落列表；vertical=垂直插值，horizontal=同色横填。
MAP = {
    "user-mwufyd68-alf85.png": [  # ② 单色渐层  text-x 91..518
        {"box": (85, 1202, 528, 1240), "mode": "vertical"},
    ],
    "user-mwufypra-ti0zx.png": [  # ③ 报纸拼贴（已干净，沿用）
        {"box": (80, 1192, 400, 1238), "mode": "vertical"},
    ],
    "user-mwufz5qu-qlg2n.png": [  # ④ 胶片笔记  text-x 91..381
        {"box": (85, 1202, 392, 1240), "mode": "vertical"},
    ],
    "user-mwufzquc-4tfrh.png": [  # ⑥ 磨砂玻璃：标签跨小卡左边界 x≈128
        {"box": (85, 1202, 127, 1240), "mode": "vertical"},               # 卡外：背景垂直插值
        {"box": (128, 1202, 470, 1240), "mode": "horizontal", "src_x0": 520},  # 卡内：同色横填
    ],
    "user-mwug0fb0-lvwtn.png": [  # ⑨ 奶油手账  text-x 91..461
        {"box": (85, 1202, 472, 1240), "mode": "vertical"},
    ],
    "user-mwug0sat-rffai.png": [  # ⑩ 植物苔绿  text-x 91..463
        {"box": (85, 1202, 474, 1240), "mode": "vertical"},
    ],
    "user-mwugizrb-xxvby.png": [  # 02·莫兰迪（旧版标签更低）text-x 71..385
        {"box": (65, 1301, 396, 1341), "mode": "vertical"},
    ],
}

files = sorted(f for f in os.listdir(SRC_DIR) if f.lower().endswith(".png"))
for f in files:
    print("PROCESS", f)
    segs = MAP.get(f)
    if segs is None:
        print("  ! no mapping, skipped:", f)
        continue
    clean(os.path.join(SRC_DIR, f), segs)
print("DONE ->", OUT_DIR)
