# Draws the banner and info cards used at the top of the README, in a dark and a light version.
#   python3 docs/make-art.py
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=os.path.join(ROOT,"assets","readme"); os.makedirs(OUT, exist_ok=True)
FONT="-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif"
P={"dark": dict(bg="#000000", card="#1c1c1e", edge="#2c2c2e", text="#f2f2f7", muted="#98989f", faint="#48484a", accent="#0a84ff", dot="#1a1a1c"),
   "light":dict(bg="#ffffff", card="#f4f5f7", edge="#e2e5ea", text="#111827", muted="#5b6474", faint="#c4c9d2", accent="#0891b2", dot="#eceef2")}
GREEN,AMBER,RED,TEAL="#34c759","#f0a83a","#ff5a52","#30b0c7"
def esc(t): return t.replace("&","&amp;").replace("<","&lt;")
def frame(w,h,c,body,label):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" font-family="{FONT}" role="img" aria-label="{esc(label)}">'
            f'<defs><pattern id="d" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="{c["dot"]}"/></pattern></defs>'
            f'<rect x="0.5" y="0.5" width="{w-1}" height="{h-1}" rx="20" fill="{c["bg"]}" stroke="{c["edge"]}"/><rect x="1" y="1" width="{w-2}" height="{h-2}" rx="20" fill="url(#d)"/>{body}</svg>')
def text(x,y,t,size,fill,weight=400,anchor="start"): return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{esc(t)}</text>'
def box(x,y,w,h,name,sub,tint,c,delay):
    return (f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{delay}s" dur="0.5s" fill="freeze"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{tint}" fill-opacity="0.16" stroke="{tint}" stroke-opacity="0.7" stroke-width="1.5"/>'
            f'{text(x+w/2,y+h/2-2,name,17,c["text"],700,"middle")}{text(x+w/2,y+h/2+19,sub,13,c["muted"],400,"middle")}</g>')
def arrow(x1,y1,x2,y2,col,delay,dash=""):
    return (f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{delay}s" dur="0.4s" fill="freeze"/>'
            f'<path d="M{x1} {y1} L{x2} {y2}" stroke="{col}" stroke-width="2" fill="none" {dash}/><path d="M{x2} {y2} l-9 -5 v10 z" fill="{col}"/></g>')

def banner(c):
    b=text(64,96,"Tyroflow",64,c["text"],800)
    b+=text(64,148,"Talk it through. Watch it become a plan.",27,c["text"],600)
    for i,t in enumerate(["Tell your own AI what you want. It draws the flowchart","as you talk, explains every step in plain English,","and writes the plan an agent can run."]): b+=text(64,190+i*26,t,18,c["muted"])
    b+=f'<rect x="64" y="276" width="418" height="36" rx="18" fill="{c["card"]}" stroke="{c["edge"]}"/><circle cx="84" cy="294" r="5" fill="{GREEN}"><animate attributeName="opacity" values="1;0.3;1" dur="2s" repeatCount="indefinite"/></circle>'+text(98,299,"Runs on your computer · uses the AI you already have",14,c["muted"])
    # chat bubble, then the chart it turns into
    b+='<g transform="translate(34,6)">'
    b+=f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="0.3s" dur="0.5s" fill="freeze"/><rect x="640" y="48" width="330" height="46" rx="23" fill="{c["accent"]}"/>'+text(805,77,"I want a simple site for my shop",16,"#ffffff",600,"middle")+'</g>'
    y=140
    b+=box(640,y,140,70,"Your idea","What you want","#8e8e93",c,0.9)+arrow(782,y+35,812,y+35,c["muted"],1.2)
    b+=box(814,y,140,70,"Questions","AI asks you",TEAL,c,1.4)+arrow(956,y+35,986,y+35,c["muted"],1.7)
    b+=box(988,y,140,70,"Steps","In order",GREEN,c,1.9)
    y2=258
    b+=arrow(1058,y+72,1058,y2-4,AMBER,2.2).replace("l-9 -5 v10 z","l-5 -9 h10 z")
    b+=box(988,y2,140,70,"Build a step","One at a time",GREEN,c,2.4)+arrow(986,y2+35,958,y2+35,c["muted"],2.7).replace("l-9 -5 v10 z","l9 -5 v10 z")
    b+=box(814,y2,140,70,"Check it","Does it pass?",RED,c,2.9)+arrow(812,y2+35,784,y2+35,c["muted"],3.2).replace("l-9 -5 v10 z","l9 -5 v10 z")
    b+=box(640,y2,140,70,"Working app","All passed",AMBER,c,3.4)
    b+=f'<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="3.8s" dur="0.5s" fill="freeze"/><path d="M884 {y2+72} v22 h174 v-20" stroke="{RED}" stroke-width="2" fill="none" stroke-dasharray="5 4"/><path d="M1058 {y2+72} l-5 9 h10 z" fill="{RED}"/>'+text(971,y2+114,"goes back if it fails",12,RED,600,"middle")+'</g>'
    b+='</g>'
    return frame(1200,400,c,b,"Tyroflow: talk it through, watch it become a plan. Animated: a chat message turns into a flowchart of six steps, with a red line that goes back if a check fails.")

def tiles(c,items,label,h=170):
    n=len(items); w=(1200-64*2-20*(n-1))/n; b=""
    for i,(big,small,col) in enumerate(items):
        x=64+i*(w+20)
        b+=f'<rect x="{x}" y="34" width="{w}" height="{h-68}" rx="16" fill="{c["card"]}" stroke="{c["edge"]}"/>'+text(x+w/2,84,big,34,col or c["text"],800,"middle")
        for k,line in enumerate(small.split("|")): b+=text(x+w/2,110+k*19,line,14,c["muted"],400,"middle")
    return frame(1200,h,c,b,label)

def steps(c):
    items=[("1","Talk","Say what you want, in your own words.|Type it, speak it, or show a picture.",c["accent"]),
           ("2","Click into it","Every box and every line opens.|Read it, hear it, or change it.",GREEN),
           ("3","Hand it over","The plan writes itself as you go.|Copy it or save it for an agent to run.",AMBER)]
    w=(1200-128-40)/3; b=text(64,62,"How it works",26,c["text"],800)
    for i,(n,t,s,col) in enumerate(items):
        x=64+i*(w+20)
        b+=f'<rect x="{x}" y="88" width="{w}" height="172" rx="18" fill="{c["card"]}" stroke="{c["edge"]}"/><circle cx="{x+40}" cy="128" r="18" fill="{col}"/>'+text(x+40,134,n,17,"#ffffff",800,"middle")+text(x+70,135,t,22,c["text"],700)
        for k,line in enumerate(s.split("|")): b+=text(x+24,182+k*24,line,15.5,c["muted"])
        if i<2: b+=f'<path d="M{x+w+4} 174 h12" stroke="{c["faint"]}" stroke-width="2"/>'
    return frame(1200,300,c,b,"How it works. 1 Talk: say what you want in your own words; type it, speak it, or show a picture. 2 Click into it: every box and every line opens; read it, hear it, or change it. 3 Hand it over: the plan writes itself as you go; copy it or save it for an agent to run.")

def cheat(c):
    rows=[("Tap the ? on a box","A plain-English explanation of that step"),("Tap the words on a line","What one step gives the next, and the rules for it"),
          ("Double-tap or hold a box or a line","Edit it"),("Hold on empty space, then drag","Select several boxes and move them together"),
          ("Tap the speaker","Hear it read out loud"),("Tap the picture button","Show the AI a sketch or a screenshot"),
          ("Tap the list button","Every step in order, with what is done"),("Open Plan","The written plan, ready to copy or save")]
    b=text(64,62,"Everything is one tap away",26,c["text"],800)
    for i,(a,d) in enumerate(rows):
        col=i%2; r=i//2; x=64+col*546; y=92+r*74
        b+=f'<rect x="{x}" y="{y}" width="526" height="62" rx="14" fill="{c["card"]}" stroke="{c["edge"]}"/>'+text(x+20,y+27,a,16,c["text"],700)+text(x+20,y+48,d,14,c["muted"])
    return frame(1200,410,c,b,"Everything is one tap away. "+" ".join(f"{a}: {d}." for a,d in rows))

def start(c):
    b=text(64,62,"Start it in one step",26,c["text"],800)
    b+=f'<rect x="64" y="88" width="1072" height="212" rx="16" fill="{c["card"]}" stroke="{c["edge"]}"/>'
    for i,col in enumerate([RED,AMBER,GREEN]): b+=f'<circle cx="{92+i*20}" cy="112" r="6" fill="{col}"/>'
    lines=[("Tyroflow is running.",c["text"],700,0.4),("On this computer:        http://127.0.0.1:4317",c["muted"],400,1.0),
           ("On your phone or tablet: https://your-computer.your-tailnet.ts.net:8443",c["muted"],400,1.6),("Passcode for them:       k7pd-m3xq-9hwt",GREEN,600,2.2),
           ("Leave this window open while you use Tyroflow.",c["faint"],400,2.8)]
    for i,(t,col,wt,d) in enumerate(lines):
        b+=f'<text x="92" y="{158+i*28}" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="15.5" font-weight="{wt}" fill="{col}" xml:space="preserve" opacity="0"><animate attributeName="opacity" from="0" to="1" begin="{d}s" dur="0.4s" fill="freeze"/>{esc(t)}</text>'
    return frame(1200,330,c,b,"Start it in one step. Double-click Start Tyroflow; a window shows: Tyroflow is running, the address on this computer, the address for your phone or tablet, and the passcode for them.")

for name,c in P.items():
    open(f"{OUT}/banner-{name}.svg","w").write(banner(c))
    open(f"{OUT}/stats-{name}.svg","w").write(tiles(c,[("0","accounts to create|keys to paste, or stores to visit",c["accent"]),("1","double-click to start|on Mac, Windows or Linux",GREEN),("3","screens, one plan|computer, tablet and phone",AMBER),("1.3 MB","to load on a phone or tablet|nothing to install",c["text"])],"0 accounts to create, keys to paste, or stores to visit. 1 double-click to start on Mac, Windows or Linux. 3 screens, one plan: computer, tablet and phone. 1.3 MB to load on a phone or tablet, nothing to install."))
    open(f"{OUT}/steps-{name}.svg","w").write(steps(c)); open(f"{OUT}/cheat-{name}.svg","w").write(cheat(c)); open(f"{OUT}/start-{name}.svg","w").write(start(c))
open(f"{OUT}/line.svg","w").write('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="4" viewBox="0 0 1200 4"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#0a84ff" stop-opacity="0"/><stop offset="0.5" stop-color="#0a84ff" stop-opacity="0.7"/><stop offset="1" stop-color="#0a84ff" stop-opacity="0"/></linearGradient></defs><rect width="1200" height="2" y="1" fill="url(#g)"/></svg>')
print(sorted(os.listdir(OUT)))
