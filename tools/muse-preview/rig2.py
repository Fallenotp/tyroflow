# Bendy figure with a three-part spine (lower back, upper back, neck). Plain cairo.
import math, cairocffi as cairo
BG = (0.07, 0.07, 0.08); INK = (0.95, 0.95, 0.97); FAR = (0.55, 0.55, 0.6)

def P(x, y, a, L): r = math.radians(a); return (x + math.sin(r) * L, y - math.cos(r) * L)   # a: degrees from straight UP, + leans forward (+x)

def ik(a, b, L, bend):
    if bend == "down":
        k1, e = ik(a, b, L, 1); k2, _ = ik(a, b, L, -1)
        return (k1 if k1[1] >= k2[1] else k2), e
    dx, dy = b[0] - a[0], b[1] - a[1]; D = math.hypot(dx, dy) or 0.01; d = min(D, 2 * L - 0.01)
    ux, uy = dx / D, dy / D; b = (a[0] + ux * d, a[1] + uy * d); h = math.sqrt(max(0, L * L - d * d / 4))
    nx, ny = -uy, ux
    if nx * bend < 0: nx, ny = -nx, -ny
    return ((a[0] + b[0]) / 2 + nx * h, (a[1] + b[1]) / 2 + ny * h), b

def smooth(c, pts):
    c.move_to(*pts[0])
    for i in range(len(pts) - 1):
        p0 = pts[max(0, i - 1)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[min(len(pts) - 1, i + 2)]
        c.curve_to(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, *p2)

def stroke(c, pts, w, col):
    c.set_source_rgb(*col); c.set_line_width(w); c.set_line_cap(1); c.set_line_join(1); smooth(c, pts); c.stroke()

def dot(c, p, r, col): c.set_source_rgb(*col); c.arc(*p, r, 0, 6.3); c.fill()

def limb(c, a, m, b, w, col):                     # rubbery: a smooth curve through the joint
    k = (m[0] * 1.15 - (a[0] + b[0]) * 0.075, m[1] * 1.15 - (a[1] + b[1]) * 0.075)
    stroke(c, [a, k, b], w, col)


def outline_fill(c, col, edge):            # fill with col, then a thin dark edge so stacked parts read apart
    c.set_source_rgb(*col); c.fill_preserve(); c.set_source_rgb(*BG); c.set_line_width(edge); c.stroke()

def bar(c, a, b, w, col, e):               # a round-ended finger with a thin dark edge
    for ww, cc in ((w + 2 * e, BG), (w, col)):
        c.set_source_rgb(*cc); c.set_line_width(ww); c.set_line_cap(1); c.move_to(*a); c.line_to(*b); c.stroke()

def capsule(c, a, b, w0, w1):
    dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy) or 1; nx, ny = -dy / L, dx / L
    c.new_path(); c.move_to(a[0] + nx * w0 / 2, a[1] + ny * w0 / 2); c.line_to(b[0] + nx * w1 / 2, b[1] + ny * w1 / 2)
    c.arc(b[0], b[1], w1 / 2, math.atan2(ny, nx), math.atan2(ny, nx) + math.pi)
    c.line_to(a[0] - nx * w0 / 2, a[1] - ny * w0 / 2); c.arc(a[0], a[1], w0 / 2, math.atan2(-ny, -nx), math.atan2(-ny, -nx) + math.pi); c.close_path()

def ellipse(c, cx, cy, rx, ry):
    c.new_path(); c.save(); c.translate(cx, cy); c.scale(rx, ry); c.arc(0, 0, 1, 0, 6.2832); c.restore(); c.close_path()

def hand_point(c, wrist, d, u, col):
    """Side view. One white silhouette: back of the hand, index finger straight out, the other three fingers
    curled under it as small rolls, the thumb folded on top. Thin dark creases only where parts meet."""
    c.save(); c.translate(*wrist); c.rotate(math.atan2(d[1], d[0]))
    if d[0] < 0: c.scale(1, -1)
    c.scale(u, u); c.set_source_rgb(*col); c.set_line_cap(1)
    c.new_path(); c.move_to(-0.1, -0.45); c.line_to(0.95, -0.55); c.curve_to(1.15, -0.1, 1.1, 0.6, 0.8, 0.95)
    c.line_to(-0.1, 0.55); c.close_path(); c.fill()                                           # back of the hand
    c.set_line_width(0.5); c.move_to(0.9, -0.3); c.line_to(2.55, -0.32); c.stroke()            # index finger
    rolls = ((1.12, 0.14, 0.38, 0.26), (1.0, 0.6, 0.34, 0.25))
    for x, y, rx, ry in rolls: ellipse(c, x, y, rx, ry); c.fill()
    c.set_line_width(0.4); c.move_to(0.35, -0.5); c.curve_to(0.7, -0.75, 0.95, -0.72, 1.2, -0.6); c.stroke()   # thumb folded on top
    c.set_source_rgb(*BG); c.set_line_width(0.07)
    c.new_path(); c.move_to(1.0, -0.06); c.line_to(1.45, -0.07); c.stroke()                   # under the index finger
    for x, y, rx, ry in rolls[:-1]:
        c.new_path(); c.save(); c.translate(x, y); c.scale(rx, ry); c.arc(0, 0, 1, math.radians(-20), math.radians(80)); c.restore(); c.stroke()
    c.new_path(); c.move_to(0.75, -0.48); c.curve_to(0.95, -0.52, 1.1, -0.5, 1.2, -0.46); c.stroke()   # thumb against the knuckles
    c.restore()

def hand_thumb_front(c, hd, side, u, col):
    """Facing the viewer, fist seen from its side. One white silhouette: back of the hand toward the outside,
    four curled finger rolls sticking out toward the body's middle (middle finger furthest), the thumb rising
    from the top of the back of the hand, thick at the base, tip leaning back a touch. Thin dark creases only
    between the rolls, so it reads as fingers and not as a coil."""
    c.save(); c.translate(*hd); c.scale(side * u, u)   # local units: +x = back of the hand (outside), -x = toward the body
    c.set_source_rgb(*col)
    c.new_path(); c.move_to(-0.2, -0.55); c.line_to(0.85, -0.55); c.curve_to(1.0, 0.2, 0.95, 1.3, 0.7, 1.9)
    c.line_to(-0.35, 1.9); c.line_to(-0.35, -0.55); c.close_path(); c.fill()               # back of the hand and wrist
    rolls = ((-0.12, 0.72, 0.42), (0.55, 0.8, 0.4), (1.2, 0.66, 0.36))  # three curled fingers, the middle one furthest out
    for y, rx, ry in rolls: ellipse(c, -0.45, y, rx, ry); c.fill()
    c.set_line_cap(1)
    for w, cc in ((0.0, col),):
        pass
    c.set_line_width(0.92); c.move_to(0.38, -0.45); c.curve_to(0.33, -1.0, 0.33, -1.35, 0.48, -1.8); c.stroke()   # the thumb
    c.set_source_rgb(*BG); c.set_line_width(0.09)
    for (y0, rx0, ry0), (y1, _, _) in zip(rolls, rolls[1:]):                                # creases between the rolls
        c.new_path(); c.save(); c.translate(-0.45, y0); c.scale(rx0, ry0); c.arc(0, 0, 1, math.radians(100), math.radians(195)); c.restore(); c.stroke()
    c.restore()

def hand_open_front(c, hd, side, u, col):
    """Facing the viewer, palm out: a rounded palm, three fingers spread up, the thumb out to the body's side.
    Small dark notches where the fingers meet the palm, deepest at the last finger."""
    c.save(); c.translate(*hd); c.scale(side * u, u); c.set_source_rgb(*col); c.set_line_cap(1)
    ellipse(c, 0.0, -0.55, 0.82, 0.78); c.fill()                                     # palm
    c.set_line_width(0.6); c.move_to(0, 0.25); c.line_to(0, -0.3); c.stroke()        # wrist into the palm
    c.set_line_width(0.5)
    for bx, ang, L in ((-0.42, -0.32, 1.15), (0.0, 0.0, 1.3), (0.42, 0.3, 1.1)):     # three fingers
        x0, y0 = bx, -1.05; c.move_to(x0, y0); c.line_to(x0 + math.sin(ang) * L, y0 - math.cos(ang) * L); c.stroke()
    c.set_line_width(0.52); c.move_to(-0.55, -0.45); c.line_to(-1.35, -0.95); c.stroke()   # thumb, toward the body
    c.set_source_rgb(*BG); c.set_line_width(0.08)
    for x, top, deep, tilt in ((-0.21, -1.42, -1.12, -0.06), (0.21, -1.42, -0.98, 0.06)):   # notches where fingers part; the last one deepest
        c.move_to(x + tilt - 0.07, top - 0.1); c.line_to(x + tilt + 0.07, top - 0.1); c.line_to(x, deep); c.close_path(); c.fill()
    c.restore()

def draw_front(c, x, ground, p, S, col):
    L = 11 * S; A = 9.5 * S; R = 7 * S; w = 4.6 * (S / 1.35)
    hip = (x, ground - p["hh"] * L); sh = (x, hip[1] - 19 * S); nk = (x, sh[1] - 6 * S); head = (x + p.get("tilt", 0) * S, nk[1] - R)
    stroke(c, [hip, sh, nk], w * 1.1, col); stroke(c, [(x - 6 * S, sh[1] + 1 * S), (x + 6 * S, sh[1] + 1 * S)], w, col)
    for side, (fx, fy) in zip((-1, 1), p["feet"]):
        hp = (x + side * 3 * S, hip[1]); kn, ft = ik(hp, (x + fx * S, ground - fy * S), L, side)
        limb(c, hp, kn, ft, w, col); dot(c, (ft[0] + side * 1.5 * S, ft[1] - 1.2 * S), 3.2 * S / 1.35, col)
    stroke(c, [(x - 3 * S, hip[1]), (x + 3 * S, hip[1])], w, col)
    out = []
    for side, (hx, hy), kind in zip((-1, 1), p["hands"], p.get("hand", ("mitten", "mitten"))):
        s0 = (x + side * 6 * S, sh[1] + 1 * S); el, hd = ik(s0, (s0[0] + hx * S, s0[1] + hy * S), A, "down")
        limb(c, s0, el, hd, w * 0.95, col); r = 4.2 * S / 1.35
        if kind == "thumb": hand_thumb_front(c, hd, side, r * 1.05, col)
        elif kind == "open": hand_open_front(c, hd, side, r * 1.05, col)
        else: dot(c, hd, r, col)
        out.append(hd)
    headdot(c, head, R, col)
    return {"head": head, "sh": sh, "hip": hip, "hands": out}

MUSE = [None]
def headdot(c, head, R, col):
    if MUSE[0]:
        import muses; muses.draw_head(c, MUSE[0], head, R)
    else:
        dot(c, head, R, col)
        for ex in (-0.36, 0.36): dot(c, (head[0] + ex * R, head[1] - 0.05 * R), 0.17 * R, (0.08, 0.08, 0.1))

def draw(c, x, ground, p, S=1.0, face=1, col=INK, far=FAR):
    if face == 0: return draw_front(c, x, ground, p, S, col)
    """p: hh (hip height in leg lengths), hx, lum, tho, cer (spine angles, deg from up, each ADDED to the last),
    feet ((dx, dy), (dx, dy)) from x/ground, hands ((dx, dy), (dx, dy)) from the shoulders, in units of S."""
    L = 11 * S; A = 9.5 * S; R = 7 * S; w = 4.6 * (S / 1.35)
    X = lambda v: v * face
    hip = (x + X(p.get("hx", 0)) * S, ground - p["hh"] * L)
    a1 = p["lum"]; a2 = a1 + p["tho"]; a3 = a2 + p["cer"]
    mid = P(*hip, X(a1), 9 * S); sh = P(*mid, X(a2), 10 * S); nk = P(*sh, X(a3), 6 * S); head = P(*nk, X(a3), R)
    legs = []
    for i, (fx, fy) in enumerate(p["feet"]):
        kn, ft = ik(hip, (x + X(fx) * S, ground - fy * S), L, X(1)); legs.append((hip, kn, ft, i == 0))
    arms = []
    for i, (hx, hy) in enumerate(p["hands"]):
        el, hd = ik(sh, (sh[0] + X(hx) * S, sh[1] + hy * S), A, "down"); arms.append((sh, el, hd, i == 0))
    def legd(a, m, b, cl):
        limb(c, a, m, b, w, cl); c.save(); c.translate(*b); c.rotate(math.radians(p.get("toes", 0)) * face); c.scale(1.7 * face, 1); dot(c, (1.6, -1.2 * S * (0 if p.get("toes", 0) else 1)), 3.4 * S / 1.35, cl); c.restore()
    hands_kind = p.get("hand", ("mitten", "mitten"))
    def armd(a, m, b, cl, kind):
        limb(c, a, m, b, w * 0.95, cl); r = 4.2 * S / 1.35
        dx, dy = b[0] - m[0], b[1] - m[1]; n = math.hypot(dx, dy) or 1; ux, uy = dx / n, dy / n
        if kind == "mitten": dot(c, b, r, cl); return
        if kind == "point": hand_point(c, b, (ux, uy), r * 1.2, cl); return
        pr = r * 1.35; pc = (b[0] + ux * pr * 0.5, b[1] + uy * pr * 0.5); dot(c, pc, pr, cl)   # bigger rounded palm
        def finger(ax, ay, L, wd): stroke(c, [pc, (pc[0] + ax * L, pc[1] + ay * L)], wd, cl)
        if kind == "thumb": finger(0, -1, pr * 1.55, pr * 0.95)
        elif kind == "point": hand_point(c, b, (ux, uy), r * 0.95, cl)
        elif kind == "peace":
            for ang in (-0.32, 0.32):
                ca, sa = math.cos(ang), math.sin(ang); finger(ux * ca - uy * sa, ux * sa + uy * ca, pr * 1.8, pr * 0.7)
        elif kind == "open":
            for ang in (-0.75, -0.25, 0.25, 0.75):
                ca, sa = math.cos(ang), math.sin(ang); finger(ux * ca - uy * sa, ux * sa + uy * ca, pr * 1.5, pr * 0.55)
    for i, (a, m, b, f) in enumerate(arms):
        if f: armd(a, m, b, far, hands_kind[i])
    stroke(c, [hip, mid, sh, nk], w * 1.1, col)
    for a, m, b, f in legs:
        if not f: legd(a, m, b, col)
    headdot(c, head, R, col)
    for i, (a, m, b, f) in enumerate(arms):
        if not f: armd(a, m, b, col, hands_kind[i])
    return {"head": head, "sh": sh, "hip": hip, "hands": [arms[0][2], arms[1][2]]}

def mix(a, b, u):
    if isinstance(a, str): return a if u < 0.5 else b
    if isinstance(a, (int, float)): return a + (b - a) * u
    if isinstance(a, dict): return {k: mix(a[k], b[k], u) for k in a}
    return tuple(mix(x, y, u) for x, y in zip(a, b))

def ease(u): u = max(0.0, min(1.0, u)); return u * u * (3 - 2 * u)

def keyed(keys, f):
    """keys: list of (frame, pose, curve) ; curve 'ease' | 'out' | 'in' | 'lin' into that key."""
    for (f0, p0, _), (f1, p1, cv) in zip(keys, keys[1:]):
        if f0 <= f < f1:
            u = (f - f0) / (f1 - f0)
            u = {"ease": ease(u), "out": 1 - (1 - u) ** 3, "in": u ** 3, "lin": u}[cv]
            return mix(p0, p1, u)
    return keys[-1][1]
