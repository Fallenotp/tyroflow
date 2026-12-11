# Hide-and-seek, version 1. The lines of text act like a backdrop the muse hides behind.
import os, sys, math, cairocffi as cairo
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from rig2 import *
import rig2; rig2.MUSE[0] = "frog"
W, H, FPS = 720, 405, 24; FS = 24; S = 1.7
out = os.path.join(os.path.dirname(__file__), "frames", "peek"); os.makedirs(out, exist_ok=True)
for fn in os.listdir(out): os.remove(os.path.join(out, fn))
LINES = ["Here is how the book swap works. People",
         "list the books they are done with, and the",
         "site finds someone nearby who wants one.",
         "Both get a short message to set up a time",
         "and a place to meet and trade."]
X0, Y0, LH = 60, 120, 46
probe = cairo.Context(cairo.ImageSurface(cairo.FORMAT_RGB24, 10, 10)); probe.select_font_face("Inter", 0, 0); probe.set_font_size(FS)
rows = []
for i, t in enumerate(LINES):
    y = Y0 + i * LH; w = probe.text_extents(t)[4]
    rows.append(dict(t=t, base=y, top=y - FS * 0.95, bot=y + FS * 0.32, x0=X0 - 4, x1=X0 + w + 4))

STAND = dict(toes=0, hh=1.96, hx=0, lum=2, tho=2, cer=0, feet=((-3, 0), (4, 0)), hands=((-3, 18), (4, 18)))

def text(c):
    c.select_font_face("Inter", 0, 0); c.set_font_size(FS); c.set_source_rgb(0.62, 0.62, 0.66)
    for r in rows: c.move_to(X0, r["base"]); c.show_text(r["t"])

def layer():
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); return s, cairo.Context(s)

def hide(c, rects):                      # wipe the parts of the muse that are behind the text
    c.save(); c.set_operator(cairo.OPERATOR_CLEAR)
    for x0, y0, x1, y1 in rects: c.rectangle(x0, y0, x1 - x0, y1 - y0); c.fill()
    c.restore()

def ease(u): u = max(0.0, min(1.0, u)); return u * u * (3 - 2 * u)
def snap(u): u = max(0.0, min(1.0, u)); return 1 - (1 - u) ** 3     # fast start, soft stop
def span(f, a, b): return (f - a) / (b - a)

FIG_H = 1.96 * 11 * S + 9 * S + 10 * S + 6 * S + 7 * S * 2          # feet to top of head, roughly
T = 260
for f in range(T):
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); c = cairo.Context(s); c.set_source_rgb(*BG); c.paint(); text(c)
    fl, fc = layer()

    # 1. 10-60: the top of the head rises slowly above line 2, holds a long stare, snaps down
    if 10 <= f < 60:
        r = rows[1]; x = 300
        if f < 26: up = ease(span(f, 10, 26)) * 0.62
        elif f < 50: up = 0.62 + 0.03 * math.sin((f - 26) * 0.5)          # tiny breath while it stares
        else: up = 0.62 * (1 - snap(span(f, 50, 53)))
        feet = r["top"] + FIG_H - up * 14 * S                              # how much of the head clears the edge
        draw(fc, x, feet, STAND, S=S)
        hide(fc, [(r["x0"], r["top"], r["x1"], H)])

    # 2. 72-128: slides out from the end of line 3, head and one hand only, double-take, ducks back fast
    if 72 <= f < 128:
        r = rows[2]; edge = r["x1"]
        if f < 84: out_ = ease(span(f, 72, 84))
        elif f < 96: out_ = 1
        elif f < 99: out_ = 1 - snap(span(f, 96, 99)) * 0.7               # looks away (pulls in a bit)
        elif f < 104: out_ = 0.3
        elif f < 106: out_ = 0.3 + snap(span(f, 104, 106)) * 0.8           # snaps back out, further
        elif f < 120: out_ = 1.1
        else: out_ = 1.1 * (1 - snap(span(f, 120, 123)))
        lean = 26 * out_
        p = dict(STAND, lum=lean * 0.4, tho=lean * 0.5, cer=-lean * 0.35, hands=((-3, 18), (14, 2 - 4 * out_)))
        x = edge - 14 + 0 * out_
        draw(fc, x, r["base"] + LH * 1.2, p, S=S)
        hide(fc, [(r["x0"], r["top"] - 60, edge, H), (0, r["bot"], W, H)])

    # 3. 140-200: hangs upside down from under line 1, swings, whips back up
    if 140 <= f < 200:
        r = rows[4]; px = 300; pivot_y = r["bot"]
        if f < 150: drop = ease(span(f, 140, 150))
        elif f < 188: drop = 1
        else: drop = 1 - snap(span(f, 188, 191))
        swing = math.sin((f - 140) * 0.32) * 7 * (1 if 150 <= f < 188 else 0)
        hang = dict(STAND, lum=0, tho=0, cer=0, hands=((-11, -19), (12, -19)))   # arms up, so they hang down when upside down
        fc.save(); fc.translate(px, pivot_y); fc.rotate(math.radians(swing)); fc.scale(1, -1)
        draw(fc, 0, drop * 14 * S - 4, hang, S=S)
        fc.restore()
        hide(fc, [(r["x0"], 0, r["x1"], r["bot"])])

    # 4. 214-252: rises behind line 4, waves with an open hand, ducks; the hand waves once more, then goes
    if 214 <= f < 252:
        r = rows[0]; x = 230
        if f < 222: up = snap(span(f, 214, 222))
        elif f < 236: up = 1
        else: up = 1 - ease(span(f, 236, 242))
        wav = math.sin((f - 222) * 0.9) * 8
        p = dict(hh=1.97, feet=((-5, 0), (5, 0)), hands=((-2, 18), (10 + wav * 0.3, -15)), hand=("mitten", "open"))
        feet = r["top"] + FIG_H - up * 23 * S
        draw(fc, x, feet, p, S=S, face=0)
        if f >= 242:                                                       # only the hand, waving above the edge, then sinking
            k = 1 - ease(span(f, 246, 252))
            hand_open_front(fc, (x + 14 * S + wav * 0.6, r["top"] + 18 - 26 * k), 1, 4.2 * S / 1.35 * 1.05, INK)
        hide(fc, [(r["x0"], r["top"], r["x1"], H)])

    c.set_source_surface(fl, 0, 0); c.paint()
    s.write_to_png(f"{out}/{f:04d}.png")
print("ok")
