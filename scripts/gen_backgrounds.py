# -*- coding: utf-8 -*-
"""生成多种风格的小红书背景图（1080x1440，3:4）。
纯程序绘制：渐变 / 色块 / 装饰图形 / 柔和卡片文字区 / 噪点纹理。
输出：output/backgrounds/*.png
"""
import os
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1440
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "output", "backgrounds")
os.makedirs(OUT, exist_ok=True)

random.seed(20261124)
np.random.seed(20261124)


def hx(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lin_grad(c1, c2, angle=90):
    """线性渐变，angle: 90 竖直(上->下), 0 水平(左->右)。"""
    c1, c2 = np.array(hx(c1), dtype=float), np.array(hx(c2), dtype=float)
    t = np.linspace(0, 1, W if angle == 0 else H)[:, None]
    if angle == 0:
        row = c1[None, :] * (1 - t) + c2[None, :] * t
        arr = np.repeat(row[None, :, :], H, axis=0)
    else:
        row = c1[None, :] * (1 - t) + c2[None, :] * t  # (H,3)
        arr = np.repeat(row[:, None, :], W, axis=1)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def glow(img, cx, cy, radius, color, strength=0.5):
    """叠加径向柔光。"""
    c = np.array(hx(color), dtype=float)
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / radius
    a = np.clip(1 - d, 0, 1) ** 2 * strength
    a = a[..., None]
    base = np.array(img, dtype=float)
    out = base * (1 - a) + c[None, None, :] * a
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")


def add_grain(img, amount=4):
    arr = np.array(img, dtype=np.int16)
    noise = np.random.normal(0, amount, arr.shape)
    return Image.fromarray(np.clip(arr + noise, 0, 255).astype(np.uint8), "RGB")


def shadow_card(img, box, fill, radius=36, shadow=28, offset=(0, 18)):
    """带柔和阴影的圆角卡片，返回合成后的图。box=(x0,y0,x1,y1)。"""
    x0, y0, x1, y1 = box
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ds = ImageDraw.Draw(sh)
    sb = (x0 + offset[0], y0 + offset[1], x1 + offset[0], y1 + offset[1])
    ds.rounded_rectangle(sb, radius=radius, fill=(0, 0, 0, shadow))
    sh = sh.filter(ImageFilter.GaussianBlur(30))
    layer.alpha_composite(sh)
    d = ImageDraw.Draw(layer, "RGBA")
    d.rounded_rectangle(box, radius=radius, fill=fill)
    base = img.convert("RGBA")
    base.alpha_composite(layer)
    return base.convert("RGB")


def stroke_frame(d, inset, color, width=3):
    d.rounded_rectangle((inset, inset, W - inset, H - inset), radius=18,
                        outline=hx(color), width=width)


def font(size, bold=False):
    path = "C:\\Windows\\Fonts\\msyhbd.ttc" if bold else "C:\\Windows\\Fonts\\msyh.ttc"
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def tag(img, text, color="#7A6A58", box=(70, 1300, 1010, 1380), size=30):
    d = ImageDraw.Draw(img, "RGBA")
    f = font(size)
    d.text((box[0], box[1]), text, font=f, fill=hx(color) + (170,))


def save(img, name):
    img = add_grain(img, 3)
    p = os.path.join(OUT, name)
    img.save(p, "PNG")
    print("OK", p)
    return p


# ---------- 1. 奶油日常 ----------
def s_cream():
    img = lin_grad("#FCF5EA", "#F3E2CC")
    img = glow(img, 200, 180, 700, "#FFFFFF", 0.5)
    img = shadow_card(img, (95, 250, 985, 1215), (255, 255, 255, 235), radius=40)
    d = ImageDraw.Draw(img, "RGBA")
    for i, c in enumerate(["#F6A5A5", "#F6C177", "#8FD3B6", "#8FBFE8", "#C6A8E8"]):
        d.ellipse((115 + i * 42, 120, 145 + i * 42, 150), fill=hx(c) + (255,))
    d.line((115, 182, 965, 182), fill=(120, 100, 80, 60), width=2)
    d.line((115, 1235, 965, 1235), fill=(120, 100, 80, 60), width=2)
    d.ellipse((930, 120, 980, 170), outline=hx("#C9BBA6") + (180,), width=3)
    tag(img, "01 · 奶油日常  CREAM", "#9A8874")
    return img


# ---------- 2. 莫兰迪 ----------
def s_morandi():
    img = lin_grad("#C9D0C7", "#B8BFB4")
    d = ImageDraw.Draw(img, "RGBA")
    d.polygon([(0, 0), (620, 0), (0, 560)], fill=hx("#9FA8A0") + (120,))
    d.ellipse((720, -120, 1180, 340), fill=hx("#D9D3C7") + (150,))
    d.ellipse((-140, 1040, 360, 1540), fill=hx("#AEB8B2") + (140,))
    d.rounded_rectangle((620, 980, 1080, 1500), radius=200, fill=hx("#C4B7AB") + (110,))
    img = shadow_card(img, (110, 270, 970, 1190), (247, 246, 241, 232), radius=34)
    d = ImageDraw.Draw(img, "RGBA")
    d.rectangle((130, 290, 138, 360), fill=hx("#8C9A90") + (220,))
    tag(img, "02 · 莫兰迪  MORANDI", "#6E7A70")
    return img


# ---------- 3. 复古报刊 ----------
def s_retro():
    img = lin_grad("#EADFC8", "#DCC9A8")
    img = glow(img, 540, 500, 900, "#FBF3E2", 0.5)
    d = ImageDraw.Draw(img, "RGBA")
    # 双线边框
    d.rectangle((46, 46, W - 46, H - 46), outline=hx("#7C6247") + (150,), width=4)
    d.rectangle((58, 58, W - 58, H - 58), outline=hx("#7C6247") + (90,), width=1)
    # 复古邮戳圆
    d.ellipse((800, 90, 990, 280), outline=hx("#A6603F") + (150,), width=5)
    d.ellipse((818, 108, 972, 262), outline=hx("#A6603F") + (90,), width=2)
    d.line((895, 120, 895, 250), fill=hx("#A6603F") + (120,), width=2)
    img = shadow_card(img, (100, 300, 980, 1180), (250, 244, 230, 225), radius=12)
    d = ImageDraw.Draw(img, "RGBA")
    d.line((120, 330, 960, 330), fill=hx("#7C6247") + (110,), width=2)
    d.line((120, 1150, 960, 1150), fill=hx("#7C6247") + (110,), width=2)
    tag(img, "03 · 复古报刊  VINTAGE", "#7C6247")
    return img


# ---------- 4. 多巴胺 ----------
def s_dopamine():
    img = lin_grad("#FFE9A8", "#FFC9C9")
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse((-160, -100, 460, 500), fill=hx("#FF6B6B") + (200,))
    d.ellipse((760, 80, 1240, 560), fill=hx("#4ECDC4") + (190,))
    d.ellipse((-100, 980, 420, 1500), fill=hx("#7B61FF") + (180,))
    d.rounded_rectangle((640, 950, 1180, 1520), radius=160, fill=hx("#FFD93D") + (190,))
    d.ellipse((120, 240, 230, 350), fill=hx("#FFFFFF") + (200,))
    d.ellipse((880, 620, 960, 700), fill=hx("#FFFFFF") + (200,))
    img = shadow_card(img, (105, 320, 975, 1160), (255, 253, 245, 232), radius=44)
    d = ImageDraw.Draw(img, "RGBA")
    def sparkle(cx, cy, r, col):
        d.polygon([(cx, cy - r), (cx + r * 0.28, cy - r * 0.28), (cx + r, cy),
                   (cx + r * 0.28, cy + r * 0.28), (cx, cy + r),
                   (cx - r * 0.28, cy + r * 0.28), (cx - r, cy),
                   (cx - r * 0.28, cy - r * 0.28)], fill=hx(col) + (235,))
    sparkle(140, 360, 26, "#FF6B6B")
    sparkle(912, 1110, 22, "#7B61FF")
    sparkle(870, 380, 12, "#4ECDC4")
    tag(img, "04 · 多巴胺  DOPAMINE", "#8A5A3C")
    return img


# ---------- 5. 清新薄荷 ----------
def s_mint():
    img = lin_grad("#E4F7EC", "#BEE9D2")
    img = glow(img, 820, 260, 620, "#FFFFFF", 0.5)
    d = ImageDraw.Draw(img, "RGBA")
    # 气泡
    for (x, y, r) in [(150, 180, 60), (930, 420, 40), (200, 1080, 34), (980, 1120, 70)]:
        d.ellipse((x - r, y - r, x + r, y + r), outline=hx("#7FC9A6") + (140,), width=4)
    # 叶子（用多边形近似）
    def leaf(cx, cy, L, ang, col):
        pts = []
        for k in range(25):
            t = k / 24
            a = math.radians(ang)
            dx = L * t * math.cos(a)
            dy = L * t * math.sin(a)
            wdt = 34 * math.sin(math.pi * t)
            nx, ny = -math.sin(a), math.cos(a)
            pts.append((cx + dx + nx * wdt, cy + dy + ny * wdt))
        for k in range(24, -1, -1):
            t = k / 24
            a = math.radians(ang)
            dx = L * t * math.cos(a)
            dy = L * t * math.sin(a)
            wdt = 34 * math.sin(math.pi * t)
            nx, ny = -math.sin(a), math.cos(a)
            pts.append((cx + dx - nx * wdt, cy + dy - ny * wdt))
        d.polygon(pts, fill=hx(col) + (170,))
    leaf(-30, 300, 360, 40, "#8FD3AE")
    leaf(1120, 1300, 380, 215, "#7FC9A6")
    img = shadow_card(img, (110, 280, 970, 1200), (250, 255, 251, 230), radius=38)
    tag(img, "05 · 清新薄荷  MINT", "#4E8C6E")
    return img


# ---------- 6. 樱花粉 ----------
def s_sakura():
    img = lin_grad("#FFE6F0", "#FFC9DD")
    img = glow(img, 540, 300, 800, "#FFF7FB", 0.55)
    d = ImageDraw.Draw(img, "RGBA")
    # 飘落花瓣
    for _ in range(18):
        x = random.randint(0, W)
        y = random.randint(0, H)
        r = random.randint(8, 22)
        c = random.choice(["#FF9EBB", "#FFB7CE", "#FFD1E0"])
        d.ellipse((x - r, y - r, x + r, y + r), fill=hx(c) + (150,))
    # 顶部花枝
    for (cx, cy, r) in [(120, 120, 70), (210, 90, 52), (300, 150, 60), (980, 120, 66), (900, 180, 46)]:
        for p in range(5):
            a = p * 72 * math.pi / 180
            px, py = cx + r * 0.8 * math.cos(a), cy + r * 0.8 * math.sin(a)
            d.ellipse((px - r * 0.6, py - r * 0.6, px + r * 0.6, py + r * 0.6),
                      fill=hx("#FFA8C6") + (190,))
        d.ellipse((cx - 16, cy - 16, cx + 16, cy + 16), fill=hx("#FFE08A") + (230,))
    img = shadow_card(img, (110, 300, 970, 1195), (255, 250, 252, 232), radius=42)
    tag(img, "06 · 樱花粉  SAKURA", "#B2698A")
    return img


# ---------- 7. 暗夜蓝调 ----------
def s_night():
    img = lin_grad("#121A33", "#27345C")
    img = glow(img, 800, 320, 520, "#5A6FB0", 0.45)
    d = ImageDraw.Draw(img, "RGBA")
    # 星星
    for _ in range(90):
        x, y = random.randint(0, W), random.randint(0, H)
        r = random.choice([1, 1, 2, 2, 3])
        a = random.randint(90, 220)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 240, a))
    # 月亮光晕由 glow 提供，画月牙
    d.ellipse((770, 190, 940, 360), fill=hx("#F3E9C8") + (235,))
    d.ellipse((815, 165, 985, 335), fill=hx("#1B2444") + (255,))
    img = shadow_card(img, (110, 320, 970, 1180), (245, 246, 252, 30), radius=40, shadow=40)
    # 卡片描金边
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle((110, 320, 970, 1180), radius=40, outline=hx("#D9C48A") + (150,), width=2)
    tag(img, "07 · 暗夜蓝调  MIDNIGHT", "#E4D7A8")
    return img


# ---------- 8. 秋日暖阳 ----------
def s_autumn():
    img = lin_grad("#FFEDD1", "#FFC08A")
    img = glow(img, 200, 200, 760, "#FFF6E0", 0.55)
    d = ImageDraw.Draw(img, "RGBA")
    # 太阳光线
    cx, cy = 880, 300
    for k in range(12):
        a = k * 30 * math.pi / 180
        x2 = cx + 700 * math.cos(a)
        y2 = cy + 700 * math.sin(a)
        d.line((cx, cy, x2, y2), fill=hx("#FFB46B") + (60,), width=18)
    d.ellipse((cx - 110, cy - 110, cx + 110, cy + 110), fill=hx("#FFD98A") + (200,))
    # 落叶
    def maple(x, y, s, col):
        pts = []
        for k in range(10):
            a = k * 36 * math.pi / 180
            rr = s * (1 if k % 2 == 0 else 0.55)
            pts.append((x + rr * math.cos(a), y + rr * math.sin(a)))
        d.polygon(pts, fill=hx(col) + (170,))
    for (x, y, s, c) in [(90, 980, 70, "#E8873C"), (160, 1120, 48, "#D9662E"),
                          (980, 1180, 64, "#E8873C"), (920, 1320, 44, "#B9542A")]:
        maple(x, y, s, c)
    img = shadow_card(img, (105, 340, 975, 1170), (255, 251, 242, 228), radius=40)
    tag(img, "08 · 秋日暖阳  AUTUMN", "#9A5A2E")
    return img


styles = [
    ("01-cream.png", s_cream),
    ("02-morandi.png", s_morandi),
    ("03-retro.png", s_retro),
    ("04-dopamine.png", s_dopamine),
    ("05-mint.png", s_mint),
    ("06-sakura.png", s_sakura),
    ("07-midnight.png", s_night),
    ("08-autumn.png", s_autumn),
]

for name, fn in styles:
    save(fn(), name)

print("DONE ->", OUT)
