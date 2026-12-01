# -*- coding: utf-8 -*-
"""十大风格 5x2 预览联系表。"""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "output", "matrix")
names = ["01-white-grid.png", "02-monochrome.png", "03-newsprint.png", "04-film-note.png", "05-editorial.png",
         "06-frosted.png", "07-acid-pop.png", "08-sticky.png", "09-cream.png", "10-botanical.png"]
titles = ["留白网格", "单色渐层", "报纸拼贴", "胶片笔记", "摩登杂志",
          "磨砂玻璃", "酸性撞色", "便利贴", "奶油手账", "植物苔绿"]
tw, th = 230, 307
pad, gap = 22, 30
cols, rows = 5, 2
W = pad * 2 + tw * cols + gap * (cols - 1)
H = pad * 2 + th * rows + gap * (rows - 1) + 26
sheet = Image.new("RGB", (W, H), "#ECECEC")
d = ImageDraw.Draw(sheet)
try:
    f = ImageFont.truetype("C:\\Windows\\Fonts\\msyhbd.ttc", 18)
except Exception:
    f = ImageFont.load_default()
for i, n in enumerate(names):
    img = Image.open(os.path.join(OUT, n)).convert("RGB").resize((tw, th))
    r, c = divmod(i, cols)
    x = pad + c * (tw + gap)
    y = pad + r * (th + gap)
    sheet.paste(img, (x, y))
    d.text((x + 6, y + th + 4), titles[i], font=f, fill="#333333")
p = os.path.join(os.path.dirname(OUT), "matrix_preview.png")
sheet.save(p, "PNG")
print("OK", p)
