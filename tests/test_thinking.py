# Plain-code check, no AI: the planning steps carry the owner's thinking questions,
# each at the one step where it belongs, so they cost tokens only at that step.
import re
src=open("app/src/planning.ts").read()
tell={(9 if n == "DESIGN_STEP" else int(n)):t for n,t in re.findall(r"\{ n: (\d+|DESIGN_STEP),[^}]*?tell: '((?:[^'\\]|\\.)*)'",src)}
need={
 3:[("first principles","really trying to achieve"),("assumption auditing","assumption")],
 5:[("reuse first","ready-made")],
 9:[("deterministic first","code that already exists"),("deterministic first","plain script"),("AI only when needed","only where nothing else will do"),
    ("architecture rationalization","merged or dropped"),("right-sizing","simplest version"),("value engineering","worth what it costs"),
    ("scaled to size","short path")],
 13:[("dependency analysis","finished before what"),("parallelization","same time")],
 15:[("parallelization","do not wait on each other"),("value engineering","drop any task that adds little")],
}
ok=0; total=0
for n,items in need.items():
    for name,phrase in items:
        total+=1
        if phrase in tell.get(n,""): ok+=1
        else: print(f"FAIL step {n} is missing {name} ('{phrase}')")
# the questions must not be in the rules sent with every message
rules=open("app/src/rules.js").read(); total+=1
if "worth what it costs" in rules or "plain script" in rules: print("FAIL the thinking questions leaked into the every-message rules")
else: ok+=1
print(f"{ok}/{total} passed")
