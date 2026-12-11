import cairocffi as cairo, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..")); import rig2, muses
# body colour = the main colour of each mask; astronaut nudged off the plain white so no two match
MUSES = [("Plain", None, (232,232,236)), ("Blockhead","block",(52,152,255)), ("Robot","bot",(196,120,255)),
 ("One-eyed visitor","cyclops",(96,214,150)), ("Little monster","imp",(240,96,86)), ("Astronaut","astro",(222,230,244)),
 ("Ninja","ninja",(58,64,86)), ("Owl","owl",(176,128,84)), ("Frog","frog",(120,200,90)), ("Fox","fox",(244,140,60)), ("Wizard","wizard",(120,96,220))]
W,H=1320,620; sf=cairo.ImageSurface(cairo.FORMAT_RGB24,W,H); c=cairo.Context(sf)
c.set_source_rgb(0.07,0.07,0.08); c.paint()
c.select_font_face("DejaVu Sans",0,1)
c.set_font_size(26); c.set_source_rgb(.95,.95,.97); c.move_to(30,46); c.show_text("Each muse's body is the colour of its mask")
STAND=dict(hh=1.96,feet=((-5,0),(5,0)),hands=((-4,18),(4,18)),hand=("mitten","mitten"))
for i,(name,kind,col) in enumerate(MUSES):
    r,cc=divmod(i,6); x=90+cc*215; g=290+r*290
    rgb=tuple(v/255 for v in col); far=tuple(v*0.62 for v in rgb)
    rig2.MUSE[0]=kind; rig2.draw(c,x,g,STAND,S=2.3,face=0,col=rgb,far=far)
    c.set_font_size(17); c.set_source_rgb(.85,.85,.88); te=c.text_extents(name); c.move_to(x-te[2]/2,g+34); c.show_text(name)
sf.write_to_png(os.path.join(os.path.dirname(__file__), "approved", "muse-colours.png")); print("ok")
