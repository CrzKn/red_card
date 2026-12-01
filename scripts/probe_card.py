# -*- coding: utf-8 -*-
"""探测磨砂玻璃卡的左边界与垂直范围。"""
import os
import numpy as np
from PIL import Image

SRC = r"D:\DSH\dsh-home\redbook-card\templates"
fn = "user-mwufzquc-4tfrh.png"
arr = np.array(Image.open(os.path.join(SRC, fn)).convert("RGB")).astype(float)
lum = arr.mean(axis=2)

# 卡左边界：在几个 y 行扫描亮度跳变（卡内更亮）
for y in [1190, 1200, 1210, 1220, 1230, 1240, 1250]:
    row = lum[y]
    # 找相邻像素跳变 > 4 的位置（x 在 60..300）
    jumps = [(x, round(row[x+1]-row[x],1)) for x in range(60, 300) if abs(row[x+1]-row[x]) > 4]
    print(f"y={y}: jumps={jumps[:8]}")

# 卡右边界 & 卡的 y 范围：在中列 x=700 扫描亮度
col = lum[:, 700]
print("\nx=700 col samples:")
for y in range(1150, 1320, 10):
    print(f"  y={y}: {round(col[y])}")
