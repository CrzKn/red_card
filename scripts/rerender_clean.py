# -*- coding: utf-8 -*-
"""从原始生成脚本重新渲染 7 张模板（不绘制底部风格标签）。
因标签是脚本用 tag() 程序化绘制的，去掉 tag 即可得到像素级干净的原始背景，
比图像修复更精确（不会破坏磨砂玻璃圆角等设计元素）。
"""
import os
import re
import numpy as np
from PIL import Image

ROOT = r"D:\DSH\DSH_workspace\RedBook_Card"
SCRIPTS = os.path.join(ROOT, "scripts")
SRC = r"D:\DSH\dsh-home\redbook-card\templates"
OUT = os.path.join(ROOT, "output", "clean_templates")
os.makedirs(OUT, exist_ok=True)


def load_module(script_name):
    """载入生成脚本，但：1) 移除顶层生成循环 2) 把 tag() 变成 no-op。"""
    path = os.path.join(SCRIPTS, script_name)
    src = open(path, encoding="utf-8").read()
    # 移除顶层生成循环（从 styles = [ 起截断）
    src = src.split("\nstyles = [")[0]
    g = {"__name__": "_rerender", "__file__": path}
    exec(compile(src, script_name, "exec"), g)
    # sXX 函数在调用时从 globals 查找 tag，直接重绑定为 no-op 最稳妥
    g["tag"] = lambda *a, **k: None
    return g


mg = load_module("gen_matrix.py")
mb = load_module("gen_backgrounds.py")

# 文件名 -> (模块, 生成函数名, 标签区 y 起点)
JOBS = {
    "user-mwufyd68-alf85.png": (mg, "s02", 1180),   # ② 单色渐层
    "user-mwufypra-ti0zx.png": (mg, "s03", 1180),   # ③ 报纸拼贴
    "user-mwufz5qu-qlg2n.png": (mg, "s04", 1180),   # ④ 胶片笔记
    "user-mwufzquc-4tfrh.png": (mg, "s06", 1180),   # ⑥ 磨砂玻璃
    "user-mwug0fb0-lvwtn.png": (mg, "s09", 1180),   # ⑨ 奶油手账
    "user-mwug0sat-rffai.png": (mg, "s10", 1180),   # ⑩ 植物苔绿
    "user-mwugizrb-xxvby.png": (mb, "s_morandi", 1290),  # 02·莫兰迪
}

for fn, (mod, gen_name, tag_y) in JOBS.items():
    orig = np.array(Image.open(os.path.join(SRC, fn)).convert("RGB")).astype(int)
    re_img = mod["save"](mod[gen_name](), fn) if False else mod[gen_name]()
    re_arr = np.array(re_img).astype(int)
    mask = np.ones(orig.shape[:2], bool)
    mask[tag_y:, :] = False
    mae = np.abs(orig - re_arr).mean(axis=2)[mask].mean()
    Image.fromarray(re_arr.astype(np.uint8)).save(os.path.join(OUT, fn), "PNG")
    print(f"{fn}: outside-label MAE={mae:.2f} -> saved")
print("DONE ->", OUT)
