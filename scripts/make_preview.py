# -*- coding: utf-8 -*-
"""把 8 张背景图拼成一张 4x2 预览联系表。"""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "output", "backgrounds")
names = ["01-cream.png", "02-morandi.png", "03-retro.png", "04-dopamine.png",
         "05-mint.png", "06-sakura.png", "07-midnight.png", "08-autumn.png"]
tw, th = 270, 360
pad, gap = 24, 20
cols, rows = 4, 2
W = pad * 2 + tw * cols + gap * (cols - 1)
H = pad * 2 + th * rows + gap * (rows - 1)
sheet = Image.new("RGB", (W, H), "#EDEDED")
d = ImageDraw.Draw(sheet)
try:
    f = ImageFont.truetype("C:\\Windows\\Fonts\\msyh.ttc", 18)
    fb = ImageFont.truetype("C:\\Windows\\Fonts\\msyhbd.ttc", 20)
except Exception:
    f = fb = ImageFont.load_default()

titles = ["奶油日常", "莫兰迪", "复古报刊", "多巴胺", "清新薄荷", "樱花粉", "暗夜蓝调", "秋日暖阳"]
for i, n in enumerate(names):
    img = Image.open(os.path.join(OUT, n)).convert("RGB").resize((tw, th))
    r, c = divmod(i, cols)
    x = pad + c * (tw + gap)
    y = pad + r * (th + gap)
    sheet.paste(img, (x, y))
    d.text((x + 8, y + th - 30), titles[i], font=fb, fill="#FFFFFF",
           stroke_width=2, stroke_fill="#00000080")

p = os.path.join(os.path.dirname(OUT), "preview.png")
sheet.save(p, "PNG")
print("OK", p)
