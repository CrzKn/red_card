# -*- coding: utf-8 -*-
"""按《小红书知识干货风格矩阵 v1.0》的十大风格生成背景图。
规范：1080x1440 / 安全边距>=8% / 核心文字区居中偏上 1/3 / 装饰<=3类 / 原创元素。
输出：output/matrix/*.png
"""
import os
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1440
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "output", "matrix")
os.makedirs(OUT, exist_ok=True)

random.seed(20261124)
np.random.seed(20261124)

# 安全区
M = 86          # 左右安全边距 (8%)
TOP = 130       # 顶部标识区下沿 (9%)
TITLE_Y = (260, 690)   # 核心信息区 18%-48%
BODY_Y = (720, 1180)   # 正文区 50%-82%
TAG_Y = (1190, 1320)   # 标签区 82%-92%


def hx(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lin_grad(c1, c2, angle=90):
    a, b = np.array(hx(c1), float), np.array(hx(c2), float)
    t = np.linspace(0, 1, W if angle == 0 else H)[:, None]
    row = a[None, :] * (1 - t) + b[None, :] * t
    arr = np.repeat(row[None, :, :], H, 0) if angle == 0 else np.repeat(row[:, None, :], W, 1)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def glow(img, cx, cy, radius, color, strength=0.5):
    c = np.array(hx(color), float)
    yy, xx = np.mgrid[0:H, 0:W]
    a = np.clip(1 - np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / radius, 0, 1) ** 2 * strength
    base = np.array(img, float)
    return Image.fromarray(np.clip(base * (1 - a[..., None]) + c[None, None, :] * a[..., None], 0, 255).astype(np.uint8), "RGB")


def add_grain(img, amount=3):
    arr = np.array(img, np.int16)
    return Image.fromarray(np.clip(arr + np.random.normal(0, amount, arr.shape), 0, 255).astype(np.uint8), "RGB")


def font(size, family="msyh", bold=False):
    name = {"msyh": "msyh.ttc", "serif": "times.ttf", "georgia": "georgia.ttf"}[family]
    if bold and family == "msyh":
        name = "msyhbd.ttc"
    try:
        return ImageFont.truetype("C:\\Windows\\Fonts\\" + name, size)
    except Exception:
        return ImageFont.load_default()


def tag(img, text, color, size=26):
    d = ImageDraw.Draw(img, "RGBA")
    d.text((M + 4, TAG_Y[0] + 12), text, font=font(size), fill=hx(color) + (165,))


def text_zone(img, fill=(255, 255, 255, 226), radius=36, shadow=26, outline=None):
    """居中偏上文字区矩形卡片，可覆盖。"""
    img = img.convert("RGBA")
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((M, TITLE_Y[0], W - M, BODY_Y[1]), radius=radius, fill=(0, 0, 0, shadow))
    layer.alpha_composite(sh.filter(ImageFilter.GaussianBlur(26)))
    d = ImageDraw.Draw(layer, "RGBA")
    d.rounded_rectangle((M, TITLE_Y[0], W - M, BODY_Y[1]), radius=radius, fill=fill,
                        outline=outline, width=2 if outline else 1)
    img.alpha_composite(layer)
    return img.convert("RGB")


def save(img, name):
    img = add_grain(img, 3)
    p = os.path.join(OUT, name)
    img.save(p, "PNG")
    print("OK", p)
    return p


# ========== ① 留白网格 ==========
def s01():
    img = lin_grad("#FFFFFF", "#F7F7F5")
    d = ImageDraw.Draw(img, "RGBA")
    for x in range(M, W - M + 1, 60):
        d.line((x, TOP, x, BODY_Y[1] + 40), fill=(30, 40, 60, 18), width=1)
    for y in range(TOP, BODY_Y[1] + 41, 60):
        d.line((M, y, W - M, y), fill=(30, 40, 60, 18), width=1)
    # 唯一强调：克莱因蓝竖条 + 序号
    d.rounded_rectangle((M, TITLE_Y[0], M + 12, TITLE_Y[0] + 150), radius=6, fill=hx("#2F6BFF") + (235,))
    d.text((M + 28, TITLE_Y[0] - 6), "01", font=font(120, "serif"), fill=hx("#2F6BFF") + (90,))
    d.line((M, BODY_Y[1] + 40, W - M, BODY_Y[1] + 40), fill=(30, 40, 60, 45), width=1)
    tag(img, "① 留白网格  WHITE GRID", "#4A4A4A")
    return img


# ========== ② 单色渐层 ==========
def s02():
    img = lin_grad("#F2F4F7", "#DDE3EA")
    img = glow(img, 240, 260, 780, "#FFFFFF", 0.45)
    d = ImageDraw.Draw(img, "RGBA")
    # 大柔和弧形（尼莫）
    d.arc((-220, 180, 720, 1080), start=250, end=20, fill=hx("#7A9CC6") + (90,), width=90)
    d.arc((-220, 180, 720, 1080), start=250, end=20, fill=hx("#FFFFFF") + (70,), width=16)
    d.line((M, BODY_Y[1] + 40, W - M, BODY_Y[1] + 40), fill=hx("#7A9CC6") + (120,), width=1)
    d.ellipse((W - M - 26, TITLE_Y[0] + 6, W - M - 6, TITLE_Y[0] + 26), fill=hx("#7A9CC6") + (200,))
    tag(img, "② 单色渐层  MONOCHROME FADE", "#43536A")
    return img


# ========== ③ 报纸拼贴 ==========
def s03():
    img = lin_grad("#E8DFCB", "#DCCFB4")
    d = ImageDraw.Draw(img, "RGBA")
    # 双线边框
    d.rectangle((46, 46, W - 46, H - 46), outline=hx("#2E2A25") + (150,), width=3)
    d.rectangle((56, 56, W - 56, H - 56), outline=hx("#2E2A25") + (80,), width=1)
    # 主新闻纸片（带撕纸边）
    x0, y0, x1, y1 = 86, 250, W - 86, 1190
    pts = [(x0, y0)]
    for x in range(x0, x1, 22):
        pts.append((x, y0 + random.randint(-6, 6)))
    pts.append((x1, y0))
    pts += [(x1, y1), (x0, y1)]
    d.polygon(pts, fill=hx("#F5EFE1") + (215,))
    # 半调网点
    for yy in range(y0 + 24, y1 - 24, 16):
        for xx in range(x0 + 24, x1 - 24, 16):
            r = 1 + ((xx + yy) % 3 == 0)
            d.ellipse((xx - r, yy - r, xx + r, yy + r), fill=hx("#2E2A25") + (26,))
    # 邮票齿孔圆
    cx, cy = 870, 170
    for k in range(16):
        a = k * 22.5 * math.pi / 180
        px, py = cx + 74 * math.cos(a), cy + 74 * math.sin(a)
        d.ellipse((px - 7, py - 7, px + 7, py + 7), fill=hx("#E8DFCB") + (255,))
    d.ellipse((cx - 62, cy - 62, cx + 62, cy + 62), fill=hx("#C9B99A") + (210,))
    d.ellipse((cx - 50, cy - 50, cx + 50, cy + 50), outline=hx("#2E2A25") + (120,), width=2)
    d.text((cx - 13, cy - 18), "10", font=font(26, "serif"), fill=hx("#2E2A25") + (200,))
    # 印章红
    d.rounded_rectangle((M + 14, TITLE_Y[0] + 14, M + 110, TITLE_Y[0] + 54), radius=4,
                        outline=hx("#A6432F") + (210,), width=3)
    d.text((M + 24, TITLE_Y[0] + 20), "NOTE", font=font(22, "serif"), fill=hx("#A6432F") + (220,))
    tag(img, "③ 报纸拼贴  NEWSPRINT", "#4A4034")
    return img


# ========== ④ 胶片笔记 ==========
def s04():
    img = lin_grad("#F3E9D2", "#D8C3A5")
    img = glow(img, 980, 1180, 620, "#FFFFFF", 0.45)
    d = ImageDraw.Draw(img, "RGBA")
    # 胶片齿孔上下边
    for y in (46, H - 78):
        for x in range(60, W - 40, 84):
            d.rounded_rectangle((x, y, x + 34, y + 22), radius=5, fill=hx("#4A3F35") + (150,))
    # 票根
    tx, ty = 780, 1210
    d.rounded_rectangle((tx, ty, tx + 210, ty + 92), radius=8, fill=hx("#FBF6EE") + (235,))
    for x in range(tx + 12, tx + 210, 22):
        d.ellipse((x - 4, ty - 4, x + 4, ty + 4), fill=hx("#D8C3A5") + (255,))
        d.ellipse((x - 4, ty + 92 - 4, x + 4, ty + 92 + 4), fill=hx("#D8C3A5") + (255,))
    d.line((tx + 150, ty + 12, tx + 150, ty + 80), fill=hx("#C26B4E") + (170,), width=2)
    # 手绘箭头（原创折线）
    pts = [(M + 30, TITLE_Y[0] - 30), (M + 60, TITLE_Y[0] - 60), (M + 140, TITLE_Y[0] - 30)]
    d.line(pts, fill=hx("#C26B4E") + (200,), width=5, joint="curve")
    d.polygon([(M + 140, TITLE_Y[0] - 30), (M + 124, TITLE_Y[0] - 46), (M + 132, TITLE_Y[0] - 20)],
              fill=hx("#C26B4E") + (200,))
    tag(img, "④ 胶片笔记  FILM NOTE", "#4A3F35")
    return img


# ========== ⑤ 摩登杂志 ==========
def s05():
    img = lin_grad("#F4F2ED", "#ECE9E1")
    d = ImageDraw.Draw(img, "RGBA")
    # 巨型衬线字母负形
    d.text((M - 30, 150), "K", font=font(520, "serif"), fill=hx("#111111") + (26,))
    # 瑞士网格细线
    d.line((M, TOP, M, H - TOP), fill=hx("#111111") + (55,), width=1)
    d.line((M, BODY_Y[1] + 30, W - M, BODY_Y[1] + 30), fill=hx("#111111") + (80,), width=1)
    d.line((W - M - 220, TITLE_Y[0], W - M - 220, BODY_Y[1]), fill=hx("#B9A27E") + (150,), width=2)
    # 香槟金细线点缀
    d.rectangle((M + 20, TITLE_Y[0] + 20, M + 96, TITLE_Y[0] + 24), fill=hx("#B9A27E") + (230,))
    d.text((W - M - 210, TITLE_Y[0] + 18), "05", font=font(50, "serif"), fill=hx("#111111") + (170,))
    tag(img, "⑤ 摩登杂志  MODERN EDITORIAL", "#2E2E2E")
    return img


# ========== ⑥ 磨砂玻璃 ==========
def s06():
    img = lin_grad("#DCE7F2", "#EAE4F2")
    img = glow(img, 220, 320, 560, "#FFFFFF", 0.55)
    img = glow(img, 900, 1180, 520, "#FFFFFF", 0.45)
    # 背景柔焦
    img = img.filter(ImageFilter.GaussianBlur(6))
    img = img.convert("RGBA")
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    # 主玻璃卡
    d.rounded_rectangle((M, TITLE_Y[0], W - M, BODY_Y[1]), radius=44,
                        fill=(255, 255, 255, 176), outline=(255, 255, 255, 225), width=2)
    # 错位小卡
    d.rounded_rectangle((M + 40, BODY_Y[1] + 20, W - M - 40, BODY_Y[1] + 96), radius=22,
                        fill=(255, 255, 255, 128), outline=(255, 255, 255, 190), width=1)
    # 光斑
    for (x, y, r) in [(200, 200, 46), (940, 420, 30)]:
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, 90))
    img.alpha_composite(layer)
    img = img.convert("RGB")
    tag(img, "⑥ 磨砂玻璃  FROSTED GLASS", "#33465A")
    return img


# ========== ⑦ 酸性撞色 ==========
def s07():
    img = lin_grad("#FFE9A8", "#FFC9C9")
    d = ImageDraw.Draw(img, "RGBA")
    # 高纯度色块 + 粗黑描边
    d.ellipse((-160, -120, 460, 480), fill=hx("#FF5C5C") + (235,), outline=hx("#1A1A1A") + (255,), width=8)
    d.ellipse((720, -60, 1240, 460), fill=hx("#FFD93D") + (235,), outline=hx("#1A1A1A") + (255,), width=8)
    d.ellipse((-120, 700, 320, 1140), fill=hx("#4ECDC4") + (235,), outline=hx("#1A1A1A") + (255,), width=8)
    # 波浪线
    for k in range(3):
        y = 560 + k * 26
        pts = [(x, y + 18 * math.sin(x / 70 + k)) for x in range(0, W, 12)]
        d.line(pts, fill=hx("#1A1A1A") + (200,), width=6, joint="curve")
    # 星芒
    def spark(cx, cy, r, col):
        pts = []
        for i in range(8):
            a = i * math.pi / 4
            rr = r if i % 2 == 0 else r * 0.4
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        d.polygon(pts, fill=hx(col) + (255,), outline=hx("#1A1A1A") + (255,))
    spark(910, 520, 46, "#7B61FF")
    spark(150, 640, 30, "#FFFFFF")
    # 下方深色承托带（正文叠白字）
    d.rectangle((0, 820, W, H), fill=hx("#1A1A1A") + (238,))
    d.line((0, 820, W, 820), fill=hx("#7B61FF") + (255,), width=8)
    tag(img, "⑦ 酸性撞色  ACID POP", "#FFFFFF")
    return img


# ========== ⑧ 便利贴拼贴 ==========
def s08():
    img = lin_grad("#FFF9E6", "#F3EAD4")
    d = ImageDraw.Draw(img, "RGBA")
    # 散落小圆点胶带
    for (x, y, c) in [(140, 150, "#FF8A65"), (960, 300, "#FFD93D"), (200, 1250, "#4ECDC4")]:
        d.ellipse((x - 22, y - 22, x + 22, y + 22), fill=hx(c) + (120,))
    img = img.convert("RGBA")
    def note(x, y, s, color, ang):
        n = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        nd = ImageDraw.Draw(n, "RGBA")
        nd.rectangle((6, 10, s - 6, s - 6), fill=(0, 0, 0, 40))
        nd.rectangle((0, 0, s - 10, s - 10), fill=hx(color) + (245,))
        nd.line((s - 10, 0, s - 10, s - 10), fill=(0, 0, 0, 22), width=3)
        n = n.rotate(ang, resample=Image.Resampling.BICUBIC, expand=True)
        img.paste(n, (x, y), n)
    note(120, 200, 300, "#FFF3B0", -4)
    note(700, 250, 250, "#FFE0E9", 5)
    note(560, 700, 230, "#DFF3E4", -3)
    note(140, 900, 210, "#FFF3B0", 6)
    img = img.convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")
    # 手绘勾选框
    for (x, y) in [(M + 24, TITLE_Y[0] + 20), (M + 24, TITLE_Y[0] + 90)]:
        d.rectangle((x, y, x + 26, y + 26), outline=hx("#3D3A36") + (180,), width=3)
    tag(img, "⑧ 便利贴拼贴  STICKY NOTES", "#4A463F")
    return img


# ========== ⑨ 奶油手账 ==========
def s09():
    img = lin_grad("#FBF6EE", "#EFE2CE")
    img = glow(img, 260, 240, 760, "#FFFFFF", 0.5)
    d = ImageDraw.Draw(img, "RGBA")
    # 有机形状（手绘感轮廓）
    d.ellipse((-160, 420, 300, 980), fill=hx("#EFE2CE") + (150,))
    d.ellipse((820, -120, 1280, 360), fill=hx("#E4D3BA") + (130,))
    # 宣纸纤维细线
    for _ in range(60):
        x = random.randint(0, W)
        y = random.randint(0, H)
        ln = random.randint(20, 80)
        d.line((x, y, x + ln, y + random.randint(-6, 6)), fill=hx("#A89888") + (22,), width=1)
    # 焦糖点缀圆
    d.ellipse((W - M - 70, TITLE_Y[0] + 20, W - M - 30, TITLE_Y[0] + 60), fill=hx("#C4A882") + (170,))
    tag(img, "⑨ 奶油手账  CREAM JOURNAL", "#6B5B4A")
    return img


# ========== ⑩ 植物苔绿 ==========
def s10():
    img = lin_grad("#E8EFE4", "#B8C9AE")
    img = glow(img, 540, 300, 800, "#FFFFFF", 0.45)
    d = ImageDraw.Draw(img, "RGBA")
    # 亚麻暗纹
    for x in range(0, W, 9):
        d.line((x, 0, x, H), fill=hx("#33422F") + (10,), width=1)
    for y in range(0, H, 9):
        d.line((0, y, W, y), fill=hx("#33422F") + (10,), width=1)
    # 边缘叶脉线描（原创曲线近似）
    def leaf_line(cx, cy, L, ang):
        a = math.radians(ang)
        ex, ey = cx + L * math.cos(a), cy + L * math.sin(a)
        d.line((cx, cy, ex, ey), fill=hx("#33422F") + (110,), width=3)
        for t in (0.3, 0.5, 0.7):
            px, py = cx + L * t * math.cos(a), cy + L * t * math.sin(a)
            for side in (1, -1):
                b = a + side * 0.7
                ll = L * 0.22
                d.line((px, py, px + ll * math.cos(b), py + ll * math.sin(b)),
                       fill=hx("#33422F") + (95,), width=2)
    leaf_line(20, 260, 210, 25)
    leaf_line(60, 500, 180, -20)
    leaf_line(W - 20, 1180, 230, 205)
    leaf_line(W - 40, 980, 170, 160)
    # 暖木色小果
    for (x, y, r) in [(120, 420, 12), (960, 260, 14)]:
        d.ellipse((x - r, y - r, x + r, y + r), fill=hx("#D9A566") + (190,))
    tag(img, "⑩ 植物苔绿  BOTANICAL SAGE", "#33422F")
    return img


styles = [
    ("01-white-grid.png", s01), ("02-monochrome.png", s02), ("03-newsprint.png", s03),
    ("04-film-note.png", s04), ("05-editorial.png", s05), ("06-frosted.png", s06),
    ("07-acid-pop.png", s07), ("08-sticky.png", s08), ("09-cream.png", s09),
    ("10-botanical.png", s10),
]
for name, fn in styles:
    save(fn(), name)
print("DONE ->", OUT)
