"""Build the Taranam Pathshala logo and app icons from the Bediji photo.

The photo is kept as it is: it is only straightened (the source leans about 2.6 degrees),
trimmed to its visible edges and scaled up to fill the frame. Only a warm background is added.

Usage (from frontend/): python scripts/brand_icons.py public/brand/logo-source.png public
"""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFilter

TILT_DEGREES = 2.58  # source photo is rotated anticlockwise by this much; we turn it back
CENTRE, MID, EDGE = (255, 231, 184), (242, 166, 90), (122, 31, 31)


def straighten(src):
    img = Image.open(src).convert("RGBA")
    img = img.rotate(-TILT_DEGREES, resample=Image.BICUBIC, expand=True)
    alpha = img.split()[3].point(lambda v: 255 if v > 20 else 0)
    return img.crop(alpha.getbbox())


def background(size):
    """Warm glow: cream centre, saffron, deep maroon edges."""
    n = 256
    g = Image.new("RGB", (n, n))
    px = g.load()
    cx, cy, rmax = n / 2, n * 0.48, n * 0.75
    for y in range(n):
        for x in range(n):
            t = min(1.0, max(0.0, (math.hypot(x - cx, y - cy) - n * 0.05) / (rmax - n * 0.05)))
            if t < 0.45:
                a, b, k = CENTRE, MID, t / 0.45
            else:
                a, b, k = MID, EDGE, (t - 0.45) / 0.55
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))
    return g.resize((size, size), Image.BICUBIC).convert("RGBA")


def compose(photo, size, fill=0.92, rounded=True):
    S = size * 2
    canvas = background(S)
    scale = min(S * fill / photo.height, S * fill / photo.width)
    w, h = max(1, round(photo.width * scale)), max(1, round(photo.height * scale))
    art = photo.resize((w, h), Image.LANCZOS)
    x, y = (S - w) // 2, (S - h) // 2
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    tint = Image.new("RGBA", (w, h), (60, 10, 0, 0))
    tint.putalpha(art.split()[3].point(lambda v: int(v * 0.45)))
    shadow.paste(tint, (x, y + S // 100), tint)
    canvas = Image.alpha_composite(canvas, shadow.filter(ImageFilter.GaussianBlur(S * 0.015)))
    canvas.alpha_composite(art, (x, y))
    if rounded:
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
        canvas.putalpha(mask)
    return canvas.resize((size, size), Image.LANCZOS)


def main(src, public_dir):
    photo = straighten(src)
    icons = os.path.join(public_dir, "icons")
    os.makedirs(icons, exist_ok=True)
    compose(photo, 1024).save(os.path.join(public_dir, "logo.png"))
    compose(photo, 192).save(os.path.join(icons, "icon-192.png"))
    compose(photo, 512).save(os.path.join(icons, "icon-512.png"))
    # Android may crop maskable icons to a circle: keep the art inside the safe zone.
    compose(photo, 512, fill=0.70, rounded=False).save(os.path.join(icons, "icon-maskable-512.png"))
    compose(photo, 180, rounded=False).convert("RGB").save(os.path.join(icons, "apple-touch-icon.png"))
    compose(photo, 256).save(os.path.join(public_dir, "..", "src", "app", "favicon.ico"),
                             sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print("ok")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
