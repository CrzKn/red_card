"""Generate the built-in 'cream-note' background (1080 x 1440).

The design deliberately leaves one large, completely blank rectangle
(x=150..930, y=320..1200) for the renderer to paste text into. Every
decorative element lives OUTSIDE that rectangle.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1080, 1440
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "templates" / "cream-note.png"

# --- warm cream vertical gradient -----------------------------------------
top = np.array([253.0, 249.0, 242.0])
bottom = np.array([243.0, 233.0, 216.0])
t = np.linspace(0.0, 1.0, H, dtype=np.float64)[:, None, None]
gradient = top[None, None, :] * (1.0 - t) + bottom[None, None, :] * t
pixels = np.repeat(gradient, W, axis=1).clip(0, 255).astype(np.uint8)
image = Image.fromarray(pixels, "RGB").convert("RGBA")

# --- soft shadow + white card ----------------------------------------------
shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ImageDraw.Draw(shadow).rounded_rectangle(
    [70, 112, 1010, 1332], radius=48, fill=(120, 100, 70, 45)
)
image = Image.alpha_composite(image, shadow.filter(ImageFilter.GaussianBlur(26)))

draw = ImageDraw.Draw(image)
draw.rounded_rectangle(
    [80, 120, 1000, 1320], radius=44,
    fill=(255, 255, 255, 255), outline=(231, 221, 204, 255), width=3,
)

# --- washi tape (purely decorative, above the text area) --------------------
tape = Image.new("RGBA", (300, 68), (0, 0, 0, 0))
ImageDraw.Draw(tape).rounded_rectangle(
    [0, 0, 299, 67], radius=8, fill=(238, 174, 146, 165)
)
tape = tape.rotate(-7, expand=True, resample=Image.BICUBIC)
image.alpha_composite(tape, (392, 96))
draw = ImageDraw.Draw(image)

# --- header: three dots + a rule -------------------------------------------
for index, color in enumerate(
    [(232, 115, 90, 255), (242, 184, 75, 255), (127, 176, 138, 255)]
):
    x = 142 + index * 46
    draw.ellipse([x, 172, x + 22, 194], fill=color)
draw.rounded_rectangle([142, 232, 938, 236], radius=2, fill=(236, 226, 210, 255))

# --- footer: a rule + five small dots --------------------------------------
draw.rounded_rectangle([142, 1252, 938, 1256], radius=2, fill=(236, 226, 210, 255))
for index in range(5):
    x = 142 + index * 28
    draw.ellipse([x, 1284, x + 10, 1294], fill=(214, 200, 180, 255))

# --- thin side accent, kept left of the text box ----------------------------
draw.rounded_rectangle([112, 320, 118, 1200], radius=3, fill=(238, 174, 146, 255))

OUT.parent.mkdir(parents=True, exist_ok=True)
image.convert("RGB").save(OUT, optimize=True)
print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")
