# -*- coding: utf-8 -*-
"""验证：重新渲染（不带标签）与原图在标签区域外是否一致。"""
import os, sys, importlib.util
import numpy as np
from PIL import Image

ROOT = r"D:\DSH\DSH_workspace\RedBook_Card"
SCRIPTS = os.path.join(ROOT, "scripts")
SRC = r"D:\DSH\dsh-home\redbook-card\templates"
sys.path.insert(0, SCRIPTS)

# 载入 gen_matrix 并把 tag 变成 no-op（在模块执行前 patch 源码）
def load_no_tag(path):
    src = open(path, encoding="utf-8").read()
    # 把 def tag(...): 的函数体第一行替换成 return
    src = src.replace('    d = ImageDraw.Draw(img, "RGBA")\n    d.text((M + 4, TAG_Y[0] + 12), text, font=font(size), fill=hx(color) + (165,))',
                      '    return')
    g = {"__name__": "_patched", "__file__": path}
    exec(compile(src, path, "exec"), g)
    return g

# 直接手动重建：复制函数但去掉 tag
import re
src = open(os.path.join(SCRIPTS, "gen_matrix.py"), encoding="utf-8").read()
# 屏蔽顶层生成循环
src = re.sub(r'styles = \[.*?\]\nfor name, fn in styles:\n    save\(fn\(\), name\)', '', src, flags=re.S)
src = src.replace('    d = ImageDraw.Draw(img, "RGBA")\n    d.text((M + 4, TAG_Y[0] + 12), text, font=font(size), fill=hx(color) + (165,))',
                  '    return')
src = src.replace('OUT = os.path.join(ROOT, "output", "matrix")', 'OUT = os.path.join(ROOT, "output", "_verify")')
os.makedirs(os.path.join(ROOT, "output", "_verify"), exist_ok=True)
g = {"__name__": "_patched", "__file__": os.path.join(SCRIPTS, "gen_matrix.py")}
exec(compile(src, "gen_matrix.py", "exec"), g)

pairs = [
    ("user-mwufyd68-alf85.png", g["s02"]),
    ("user-mwufypra-ti0zx.png", g["s03"]),
    ("user-mwufz5qu-qlg2n.png", g["s04"]),
    ("user-mwufzquc-4tfrh.png", g["s06"]),
    ("user-mwug0fb0-lvwtn.png", g["s09"]),
    ("user-mwug0sat-rffai.png", g["s10"]),
]
for fn, gen in pairs:
    orig = np.array(Image.open(os.path.join(SRC, fn)).convert("RGB")).astype(int)
    re_ = np.array(gen()).astype(int)
    # 排除标签区 y>=1180
    mask = np.ones(orig.shape[:2], bool)
    mask[1180:, :] = False
    diff = np.abs(orig - re_).mean(axis=2)
    print(f"{fn}: outside-label MAE={diff[mask].mean():.3f}, max={diff[mask].max():.0f}")
