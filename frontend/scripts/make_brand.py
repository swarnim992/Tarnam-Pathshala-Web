"""Build the Taranam Pathshala logo + app icons from the owner's PNG.
The source PNG is pasted unchanged (only scaled), centred on a Jain-themed medallion.
Usage: python make_brand.py SOURCE_PNG PUBLIC_DIR
"""
import math, sys, os
from PIL import Image, ImageDraw, ImageFilter

IVORY = (255, 248, 236); CREAM = (250, 230, 196); SAFFRON = (232, 115, 26)
MAROON = (122, 31, 31); GOLD = (201, 150, 43); GOLD_SOFT = (233, 196, 106)

def radial(size, inner, outer):
    w = h = size
    img = Image.new("RGB", (w, h), outer)
    px = img.load(); c = (w - 1) / 2; rmax = math.hypot(c, c)
    for y in range(h):
        for x in range(w):
            t = min(1.0, math.hypot(x - c, y - c) / rmax)
            t = t ** 1.6
            px[x, y] = tuple(int(inner[i] + (outer[i] - inner[i]) * t) for i in range(3))
    return img

def lotus_ring(draw, c, r, petals, plen, pwid, fill):
    for i in range(petals):
        a = 2 * math.pi * i / petals
        cx, cy = c + r * math.cos(a), c + r * math.sin(a)
        pts = []
        for k in range(24):
            t = 2 * math.pi * k / 24
            ex, ey = plen / 2 * math.cos(t), pwid / 2 * math.sin(t)
            pts.append((cx + ex * math.cos(a) - ey * math.sin(a), cy + ex * math.sin(a) + ey * math.cos(a)))
        draw.polygon(pts, fill=fill)

def medallion(size, tile=MAROON, rounded=True, pad=0.0):
    """Square badge: maroon tile, gold rings, lotus-petal ring, ivory radial centre."""
    S = size * 4  # supersample
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rad = int(S * 0.2) if rounded else 0
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=rad, fill=tile + (255,))
    c = S / 2
    R = S / 2 * (1 - pad)
    d.ellipse([c - R * 0.96, c - R * 0.96, c + R * 0.96, c + R * 0.96], outline=GOLD + (255,), width=max(2, int(S * 0.012)))
    for i in range(48):
        a = 2 * math.pi * i / 48; rr = R * 0.9; dr = S * 0.008
        x, y = c + rr * math.cos(a), c + rr * math.sin(a)
        d.ellipse([x - dr, y - dr, x + dr, y + dr], fill=GOLD_SOFT + (255,))
    lotus_ring(d, c, R * 0.78, 16, R * 0.16, R * 0.07, SAFFRON + (255,))
    ri = R * 0.70
    centre = radial(int(2 * ri), IVORY, CREAM).convert("RGBA")
    mask = Image.new("L", centre.size, 0); ImageDraw.Draw(mask).ellipse([0, 0, centre.size[0] - 1, centre.size[1] - 1], fill=255)
    img.paste(centre, (int(c - ri), int(c - ri)), mask)
    d.ellipse([c - ri, c - ri, c + ri, c + ri], outline=GOLD + (255,), width=max(2, int(S * 0.01)))
    return img, ri / S

def place_logo(badge, logo, inner_frac, fill=0.86):
    S = badge.size[0]
    box = 2 * inner_frac * S * fill / math.sqrt(2) * 1.25
    ratio = min(box / logo.width, (2 * inner_frac * S * fill) / logo.height)
    lw, lh = max(1, int(logo.width * ratio)), max(1, int(logo.height * ratio))
    scaled = logo.resize((lw, lh), Image.LANCZOS)
    sh = Image.new("RGBA", badge.size, (0, 0, 0, 0))
    alpha = scaled.split()[3].point(lambda v: v * 0.35)
    shadow = Image.new("RGBA", scaled.size, (90, 40, 10, 0)); shadow.putalpha(alpha)
    ox, oy = (S - lw) // 2, (S - lh) // 2
    sh.paste(shadow, (ox + S // 120, oy + S // 80), shadow)
    sh = sh.filter(ImageFilter.GaussianBlur(S / 160))
    out = Image.alpha_composite(badge, sh)
    out.alpha_composite(scaled, (ox, oy))
    return out

def build(src, outdir):
    logo = Image.open(src).convert("RGBA")
    bbox = logo.getbbox()
    if bbox: logo = logo.crop(bbox)
    os.makedirs(os.path.join(outdir, "icons"), exist_ok=True)
    def make(size, pad=0.0, rounded=True):
        b, inner = medallion(size, rounded=rounded, pad=pad)
        return place_logo(b, logo, inner).resize((size, size), Image.LANCZOS)
    make(1024).save(os.path.join(outdir, "logo.png"))
    make(192).save(os.path.join(outdir, "icons", "icon-192.png"))
    make(512).save(os.path.join(outdir, "icons", "icon-512.png"))
    make(512, pad=0.18, rounded=False).save(os.path.join(outdir, "icons", "icon-maskable-512.png"))
    make(180, rounded=False).convert("RGB").save(os.path.join(outdir, "icons", "apple-touch-icon.png"))
    fav = make(256)
    fav.save(os.path.join(outdir, "..", "src", "app", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print("ok", sorted(os.listdir(os.path.join(outdir, "icons"))))

if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2])
