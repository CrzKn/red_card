# -*- coding: utf-8 -*-
"""放大检查去水印后残留。"""
import os, sys
from PIL import Image, ImageDraw, ImageFont

CLN = r"D:\DSH\DSH_workspace\RedBook_Card\output\clean_templates"
SRC = r"D:\DSH\dsh-home\redbook-card\templates"
fn = "user-mwufzquc-4tfrh.png"
crop = (70, 1180, 260, 1260)
s = 5
w = (crop[2]-crop[0])*s
h = (crop[3]-crop[1])*s
sheet = Image.new("RGB", (w*2+20, h+30), "#DDDDDD")
d = ImageDraw.Draw(sheet)
for i, (base, tag) in enumerate([(SRC,"原图"),(CLN,"去水印后")]):
    im = Image.open(os.path.join(base, fn)).convert("RGB").crop(crop).resize((w,h), Image.NEAREST)
    sheet.paste(im, (i*(w+20), 30))
    d.text((i*(w+20)+4, 6), tag, fill="#000")
p = r"D:\DSH\DSH_workspace\RedBook_Card\output\zoom_glass.png"
sheet.save(p)
print("OK", p)
