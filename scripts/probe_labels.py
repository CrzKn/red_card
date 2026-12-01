# -*- coding: utf-8 -*-
"""探测底部标签精确范围：逐行背景中位数相减后按列取最大差值。"""
import os
import numpy as np
from PIL import Image

SRC = r"D:\DSH\dsh-home\redbook-card\templates"

for fn, (ya, yb) in {
    "user-mwufyd68-alf85.png": (1180, 1250),
    "user-mwufypra-ti0zx.png": (1180, 1250),
    "user-mwufz5qu-qlg2n.png": (1180, 1250),
    "user-mwufzquc-4tfrh.png": (1180, 1250),
    "user-mwug0fb0-lvwtn.png": (1180, 1250),
    "user-mwug0sat-rffai.png": (1180, 1250),
    "user-mwugizrb-xxvby.png": (1275, 1350),
}.items():
    arr = np.array(Image.open(os.path.join(SRC, fn)).convert("RGB")).astype(float)
    lum = arr.mean(axis=2)
    band = lum[ya:yb]
    rowbg = np.median(band, axis=1)[:, None]
    diff = rowbg - band  # 正值=比背景暗=文字
    coldiff = diff.max(axis=0)  # 每列最大暗度
    xs = np.where((coldiff > 22) & (np.arange(1080) >= 40) & (np.arange(1080) <= 800))[0]
    print(f"{fn}: text-x = {xs.min()}..{xs.max()}" if len(xs) else f"{fn}: none")
    # y 范围：对检测到的 x 段，按行取最大暗度
    if len(xs):
        xa, xb = xs.min(), xs.max()
        sub = diff[:, xa:xb+1]
        rowdark = sub.max(axis=1)
        ys = np.where(rowdark > 22)[0]
        print(f"   text-y = {ya+ys.min()}..{ya+ys.max()}")
