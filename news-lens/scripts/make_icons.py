"""Draws the News Lens app icons and the share card (run once; the PNGs are committed).
   python3 scripts/make_icons.py   (needs: pip install cairocffi)"""
import math, re, sys
from pathlib import Path
import cairocffi as cairo

HERE = Path(__file__).resolve().parent.parent
LAND = re.search(r'LAND = "([^"]+)"', (HERE / "src" / "land.ts").read_text()).group(1)
OUT = HERE / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

MINT, INK, SEA, LANDC, MARKER, RED = (0xB9, 0xF2, 0xE4), (0x1C, 0x12, 0x59), (0x58, 0xC7, 0xF3), (0x19, 0xC9, 0x8A), (0xFF, 0xE2, 0x34), (0xF0, 0x24, 0x6E)
rgb = lambda c, a=1: (c[0] / 255, c[1] / 255, c[2] / 255, a)

def land_path(ctx):
    for cmd, x, y in re.findall(r"([MLZ])\s*(-?[\d.]+)?,?(-?[\d.]+)?", LAND):
        if cmd == "M": ctx.move_to(float(x), float(y))
        elif cmd == "L": ctx.line_to(float(x), float(y))
        else: ctx.close_path()

def globe(ctx, cx, cy, r, shadow=True):
    s = r / 46.0                      # the web edition's globe: circle r 46 in a -8..108 box
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(math.radians(-12)); ctx.scale(s, s); ctx.translate(-50, -50)
    if shadow:
        ctx.save(); ctx.translate(56, 108); ctx.scale(30, 5); ctx.arc(0, 0, 1, 0, 2 * math.pi); ctx.restore()
        ctx.set_source_rgba(*rgb(INK, .28)); ctx.fill()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND); ctx.set_source_rgba(*rgb(INK)); ctx.set_line_width(3)
    for y0, y1 in ((-6, 4), (96, 106)): ctx.move_to(50, y0); ctx.line_to(50, y1); ctx.stroke()
    ctx.arc(50, 50, 46, 0, 2 * math.pi); ctx.set_source_rgba(*rgb(SEA)); ctx.fill_preserve()
    ctx.save(); ctx.clip()
    ctx.save(); ctx.translate(-62, 14); ctx.scale(.5556, .5556); land_path(ctx)
    ctx.set_source_rgba(*rgb(LANDC)); ctx.fill_preserve(); ctx.restore()
    ctx.set_source_rgba(*rgb(INK)); ctx.set_line_width(.7); ctx.stroke()
    g = cairo.RadialGradient(34, 30, 0, 34, 30, 75)
    g.add_color_stop_rgba(0, 1, 1, 1, .5); g.add_color_stop_rgba(.45, 1, 1, 1, 0); g.add_color_stop_rgba(1, .078, .039, .275, .42)
    ctx.arc(50, 50, 46, 0, 2 * math.pi); ctx.set_source(g); ctx.fill()
    ctx.restore()
    ctx.arc(50, 50, 46, 0, 2 * math.pi); ctx.set_source_rgba(*rgb(INK)); ctx.set_line_width(3); ctx.stroke()
    ctx.restore()

def icon(size, radius_frac, name, shadow=True):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size); ctx = cairo.Context(surf)
    ctx.set_source_rgba(*rgb(MINT)); ctx.paint()
    globe(ctx, size * .5, size * .47, size * radius_frac, shadow)
    surf.write_to_png(str(OUT / name))

def badge(size, name):
    # Android shows the small notification icon as a white silhouette: a plain globe outline.
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size); ctx = cairo.Context(surf)
    r = size * .4; ctx.set_source_rgba(1, 1, 1, 1); ctx.set_line_width(size * .07)
    ctx.arc(size / 2, size / 2, r, 0, 2 * math.pi); ctx.stroke()
    ctx.save(); ctx.translate(size / 2, size / 2); ctx.scale(r * .45, r); ctx.arc(0, 0, 1, 0, 2 * math.pi); ctx.restore(); ctx.stroke()
    ctx.move_to(size / 2 - r, size / 2); ctx.line_to(size / 2 + r, size / 2); ctx.stroke()
    surf.write_to_png(str(OUT / name))

def share_card():
    W, H = 1200, 630
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); ctx = cairo.Context(surf)
    ctx.set_source_rgba(*rgb(MINT)); ctx.paint()
    globe(ctx, 290, 300, 190)
    ctx.select_font_face("Archivo Black"); ctx.set_font_size(104)
    x, y = 560, 270
    ctx.set_source_rgba(*rgb(INK)); ctx.move_to(x, y); ctx.show_text("News")
    w = ctx.text_extents("News ")[4]
    lw = ctx.text_extents("Lens")[4]
    ctx.rectangle(x + w - 8, y - 86, lw + 16, 104); ctx.set_source_rgba(*rgb(MARKER)); ctx.fill()
    ctx.set_source_rgba(*rgb(INK)); ctx.move_to(x + w, y); ctx.show_text("Lens")
    ctx.select_font_face("Inter", cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); ctx.set_font_size(44)
    ctx.move_to(x, y + 80); ctx.show_text("Spin the Globe")
    ctx.select_font_face("Inter"); ctx.set_font_size(32); ctx.set_source_rgba(*rgb(INK, .85))
    for i, line in enumerate(["Same news, different countries.", "Can you tell who wrote what?"]):
        ctx.move_to(x, y + 140 + i * 44); ctx.show_text(line)
    ctx.set_source_rgba(*rgb(RED)); ctx.rectangle(0, H - 18, W, 18); ctx.fill()
    surf.write_to_png(str(OUT / "share-card.png"))

icon(512, .34, "icon-512.png")
icon(192, .34, "icon-192.png")
icon(512, .27, "icon-maskable-512.png")
icon(180, .34, "apple-touch-icon.png")
badge(96, "badge-96.png")
share_card()
print(sorted(p.name for p in OUT.iterdir()))

# The Google Play wrapper (../android): launcher icons and the splash picture.
RES = HERE.parent / "android" / "app" / "src" / "main" / "res"
if RES.exists():
    for folder, px in (("mipmap-mdpi", 48), ("mipmap-hdpi", 72), ("mipmap-xhdpi", 96), ("mipmap-xxhdpi", 144), ("mipmap-xxxhdpi", 192)):
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, px, px); ctx = cairo.Context(surf)
        ctx.arc(px / 2, px / 2, px / 2, 0, 2 * math.pi); ctx.set_source_rgba(*rgb(MINT)); ctx.fill()
        globe(ctx, px * .5, px * .47, px * .3, shadow=False)
        surf.write_to_png(str(RES / folder / "ic_launcher.png"))
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, 432, 432); ctx = cairo.Context(surf)
    globe(ctx, 216, 205, 150)
    surf.write_to_png(str(RES / "drawable-nodpi" / "splash.png"))
    print("android icons written")
