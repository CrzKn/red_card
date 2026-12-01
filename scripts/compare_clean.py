# -*- coding: utf-8 -*-
"""原图 vs 去水印图 底部区域对比拼图。"""
import os
from PIL import Image, ImageDraw, ImageFont

SRC = r"D:\DSH\dsh-home\redbook-card\templates"
CLN = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "output", "clean_templates")
files = sorted(f for f in os.listdir(SRC) if f.lower().endswith(".png"))

crop = (40, 1150, 700, 1360)  # 底部标签区域
cw, ch = crop[2] - crop[0], crop[3] - crop[1]
scale = 1
pad, gap = 16, 12
lbl = 26
rowh = ch + lbl + gap
W = pad * 2 + cw * 2 + gap
H = pad * 2 + rowh * len(files)
sheet = Image.new("RGB", (W, H), "#DDDDDD")
d = ImageDraw.Draw(sheet)
try:
    f = ImageFont.truetype("C:\\Windows\\Fonts\\msyh.ttc", 16)
except Exception:
    f = ImageFont.load_default()

d.text((pad, 2), "原图", font=f, fill="#333")
d.text((pad + cw + gap, 2), "去水印后", font=f, fill="#333")
for i, fn in enumerate(files):
    y = pad + i * rowh
    a = Image.open(os.path.join(SRC, fn)).convert("RGB").crop(crop)
    b = Image.open(os.path.join(CLN, fn)).convert("RGB").crop(crop)
    sheet.paste(a, (pad, y + lbl))
    sheet.paste(b, (pad + cw + gap, y + lbl))
    d.text((pad, y + 4), fn, font=f, fill="#222")

p = os.path.join(os.path.dirname(CLN), "clean_compare.png")
sheet.save(p, "PNG")
print("OK", p)
