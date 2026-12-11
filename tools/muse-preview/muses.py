# The owner's muse heads, drawn with cairo. Head code is the same drawing as the approved more-muses picture.
import math
_c = None
def _rgb(col): return tuple(v / 255 if v > 1 else v for v in col)
def E(x, y, rx, ry, col, **kw):
    _c.save(); _c.translate(x, y); _c.scale(max(rx, 0.01), max(ry, 0.01)); _c.arc(0, 0, 1, 0, 6.2832); _c.restore()
    _c.set_source_rgb(*_rgb(col)); _c.fill()
def line(pts, w, col=(232, 232, 236)):
    _c.set_source_rgb(*_rgb(col)); _c.set_line_width(w); _c.set_line_cap(1); _c.set_line_join(1)
    _c.move_to(*pts[0]); [_c.line_to(*p) for p in pts[1:]]; _c.stroke()
def R(x0, y0, x1, y1, r, col, out=None, w=0):
    r = min(r, (x1 - x0) / 2, (y1 - y0) / 2); _c.new_sub_path()
    _c.arc(x1 - r, y0 + r, r, -1.5708, 0); _c.arc(x1 - r, y1 - r, r, 0, 1.5708); _c.arc(x0 + r, y1 - r, r, 1.5708, 3.1416); _c.arc(x0 + r, y0 + r, r, 3.1416, 4.7124); _c.close_path()
    _c.set_source_rgb(*_rgb(col)); _c.fill()
def P(pts): return pts
class _D:
    def polygon(self, pts, fill):
        _c.move_to(*pts[0]); [_c.line_to(*p) for p in pts[1:]]; _c.close_path(); _c.set_source_rgb(*_rgb(fill)); _c.fill()
d = _D()
def eyes(hx, cy, k, gap=2.3, col=(14, 14, 18), r=0.95):
    for e in (-gap, gap): E(hx + e * k, cy, r * k, r * k, col)
def head(kind,hx,ny,k):
    cy=ny-5.2*k
    if kind=="cyclops":
        G=(96,214,150); E(hx,cy,5.6*k,5.2*k,G); line([(hx-2*k,cy-4.6*k),(hx-3.2*k,cy-7.4*k)],0.6*k,G); line([(hx+2*k,cy-4.6*k),(hx+3.2*k,cy-7.4*k)],0.6*k,G); E(hx-3.2*k,cy-7.6*k,0.9*k,0.9*k,G); E(hx+3.2*k,cy-7.6*k,0.9*k,0.9*k,G)
        E(hx,cy-0.4*k,2.6*k,2.6*k,(250,250,250)); E(hx+0.4*k,cy-0.2*k,1.2*k,1.2*k,(14,14,18)); line([(hx-1.6*k,cy+3.2*k),(hx,cy+3.8*k),(hx+1.6*k,cy+3.2*k)],0.4*k,(20,70,45))
    elif kind=="imp":
        C=(240,96,86); d.polygon(P([(hx-4.6*k,cy-2.6*k),(hx-6.4*k,cy-7.6*k),(hx-1.8*k,cy-4.4*k)]),fill=(250,224,170)); d.polygon(P([(hx+4.6*k,cy-2.6*k),(hx+6.4*k,cy-7.6*k),(hx+1.8*k,cy-4.4*k)]),fill=(250,224,170))
        R(hx-5.8*k,cy-4.6*k,hx+5.8*k,cy+4.8*k,3.2*k,C); eyes(hx,cy-0.8*k,k,2.4,(250,250,250),1.3); eyes(hx,cy-0.6*k,k,2.4,(14,14,18),0.6)
        d.polygon(P([(hx-2.4*k,cy+2*k),(hx+2.4*k,cy+2*k),(hx+1.2*k,cy+3.6*k),(hx,cy+2.4*k),(hx-1.2*k,cy+3.6*k)]),fill=(250,250,250))
    elif kind=="astro":
        E(hx,cy,6.2*k,6.0*k,(222,230,244)); R(hx-4.4*k,cy-3.2*k,hx+4.4*k,cy+2.6*k,2.6*k,(26,40,70)); line([(hx-3*k,cy-1.8*k),(hx-1.2*k,cy-2.4*k)],0.5*k,(120,170,255)); eyes(hx,cy,k,1.9,(250,250,250),0.7)
        line([(hx+5.4*k,cy-3.4*k),(hx+7*k,cy-6.4*k)],0.5*k,(222,230,244)); E(hx+7*k,cy-6.8*k,0.9*k,0.9*k,(255,90,80))
    elif kind=="ninja":
        E(hx,cy,5.6*k,5.4*k,(58,64,86)); R(hx-4.8*k,cy-2.2*k,hx+4.8*k,cy+0.6*k,1.3*k,(236,206,176)); eyes(hx,cy-0.8*k,k,2.1,(14,14,18),0.75)
        d.polygon(P([(hx+4.6*k,cy-3*k),(hx+9.4*k,cy-5.6*k),(hx+8*k,cy-2.6*k)]),fill=(214,60,60)); d.polygon(P([(hx+4.6*k,cy-2.6*k),(hx+9.8*k,cy-1.4*k),(hx+7.6*k,cy+0.2*k)]),fill=(214,60,60)); R(hx-5.5*k,cy-3.6*k,hx+5.5*k,cy-2.3*k,0.5*k,(214,60,60))
    elif kind=="owl":
        B=(176,128,84); d.polygon(P([(hx-5.4*k,cy-3*k),(hx-5.8*k,cy-7.2*k),(hx-2*k,cy-4.6*k)]),fill=B); d.polygon(P([(hx+5.4*k,cy-3*k),(hx+5.8*k,cy-7.2*k),(hx+2*k,cy-4.6*k)]),fill=B)
        E(hx,cy,5.8*k,5.4*k,B); E(hx-2.5*k,cy-0.8*k,2.5*k,2.5*k,(250,244,228)); E(hx+2.5*k,cy-0.8*k,2.5*k,2.5*k,(250,244,228)); eyes(hx,cy-0.8*k,k,2.5,(14,14,18),1.1)
        d.polygon(P([(hx-1.1*k,cy+0.9*k),(hx+1.1*k,cy+0.9*k),(hx,cy+3*k)]),fill=(250,180,60))
    elif kind=="frog":
        G=(120,200,90); E(hx-3.2*k,cy-3.8*k,2.5*k,2.5*k,G); E(hx+3.2*k,cy-3.8*k,2.5*k,2.5*k,G); E(hx,cy+0.4*k,6.4*k,4.6*k,G); E(hx-3.2*k,cy-3.9*k,1.5*k,1.5*k,(250,250,250)); E(hx+3.2*k,cy-3.9*k,1.5*k,1.5*k,(250,250,250)); eyes(hx,cy-3.9*k,k,3.2,(14,14,18),0.75)
        line([(hx-3.4*k,cy+1.4*k),(hx,cy+2.6*k),(hx+3.4*k,cy+1.4*k)],0.45*k,(30,80,30))
    elif kind=="fox":
        O=(244,140,60); d.polygon(P([(hx-5.6*k,cy-1.6*k),(hx-5.4*k,cy-8*k),(hx-1.2*k,cy-4*k)]),fill=O); d.polygon(P([(hx+5.6*k,cy-1.6*k),(hx+5.4*k,cy-8*k),(hx+1.2*k,cy-4*k)]),fill=O)
        d.polygon(P([(hx-6.4*k,cy-2*k),(hx+6.4*k,cy-2*k),(hx,cy+5.4*k)]),fill=O); E(hx,cy-2*k,6.4*k,3.4*k,O); d.polygon(P([(hx-3.4*k,cy+1*k),(hx+3.4*k,cy+1*k),(hx,cy+5.4*k)]),fill=(252,244,232)); eyes(hx,cy-1.4*k,k,2.6,(14,14,18),0.85); E(hx,cy+4.6*k,0.9*k,0.75*k,(14,14,18))
    elif kind=="wizard":
        Pp=(120,96,220); d.polygon(P([(hx-6.6*k,cy-2.4*k),(hx+6.6*k,cy-2.4*k),(hx+1.4*k,cy-12*k)]),fill=Pp); R(hx-7.8*k,cy-3.2*k,hx+7.8*k,cy-1.6*k,0.8*k,Pp); E(hx+0.6*k,cy-6.4*k,0.9*k,0.9*k,(250,214,70))
        E(hx,cy+0.6*k,4.8*k,4.4*k,(236,206,176)); eyes(hx,cy-0.2*k,k,2.0,(14,14,18),0.75); d.polygon(P([(hx-4.6*k,cy+1.6*k),(hx+4.6*k,cy+1.6*k),(hx,cy+9*k)]),fill=(244,244,248))

def _ringed(x0,y0,x1,y1,r,fill,out,w):
    R(x0-w/2,y0-w/2,x1+w/2,y1+w/2,r+w/2,out); R(x0+w/2,y0+w/2,x1-w/2,y1-w/2,max(r-w/2,0.1),fill)
def head2(kind,hx,ny,k):
    cy=ny-5*k; ow=0.9*k
    if kind=="block":
        _ringed(hx-6.5*k,cy-4.6*k,hx+6.5*k,cy+4.6*k,2.6*k,(22,34,52),(52,152,255),ow); eyes(hx,cy-0.4*k,k,2.4,(232,232,236),0.9)
    elif kind=="bot":
        V=(196,120,255); _ringed(hx-6*k,cy-4*k,hx+6*k,cy+4.4*k,1.6*k,(44,26,52),V,ow)
        line([(hx,cy-4*k),(hx,cy-7*k)],0.6*k,V); E(hx,cy-7.3*k,1.1*k,1.1*k,V)
        R(hx-4*k,cy-1.6*k,hx+4*k,cy+0.8*k,1.2*k,V); eyes(hx,cy-0.4*k,k,2.0,(44,26,52),0.7)

def draw_head(c, kind, center, R_):
    """center and radius of the plain head; the muse head is drawn in the same place and size."""
    global _c; _c = c; k = R_ / 5.6
    if kind in ("block","bot"): head2(kind, center[0], center[1] + 5 * k, k)
    else: head(kind, center[0], center[1] + 5.2 * k, k)
