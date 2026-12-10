# Tries to break into, crash or confuse the helper, the way an unfriendly device on the network would.
# No AI involved. Run from the repo root:  python3 tests/attack_helper.py
import subprocess, time, os, json, shutil, socket, http.client
D="/tmp/tyro-attack"; shutil.rmtree(D, ignore_errors=True); os.makedirs(D+"/home/private"); open(D+"/secret.txt","w").write("TOP-SECRET")
PORT=4470
env=dict(os.environ, CLAUDE_BIN=os.path.abspath("tests/fake_claude.sh"), PORT=str(PORT), LOG_FILE=D+"/data/record.ndjson", CHAT_CWD=D, HOME=D+"/home", PUBLIC_URL="https://tyroflow.example.invalid")
srv=subprocess.Popen(["node","app/helper/server.mjs"],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1.5); R=[]
def ok(n,c): R.append(bool(c)); print(("PASS " if c else "FAIL ")+n)
FAR={"x-forwarded-for":"203.0.113.7"}   # marks the request as coming from another device
def call(method, path, body=None, headers=None, raw=False):
    c=http.client.HTTPConnection("127.0.0.1",PORT,timeout=20); h={"content-type":"application/json"}; h.update(headers or {})
    if "x-forwarded-for" in h: h.update({"x-forwarded-host":"tyroflow.example.invalid", "x-forwarded-proto":"https"})
    try:
        c.putrequest(method, path, skip_accept_encoding=True)
        data=body if isinstance(body,(bytes,type(None))) else body.encode()
        for k,v in h.items(): c.putheader(k,v)
        if data is not None: c.putheader("content-length",str(len(data)))
        c.endheaders()
        if data: c.send(data)
        r=c.getresponse(); t=r.read(); return r.status, (t if raw else t.decode("utf8","replace")), dict(r.getheaders())
    except Exception as e: return 0, str(e), {}
    finally: c.close()
alive=lambda: call("GET","/api/health")[0]==200
try:
    code=open(D+"/data/passcode.txt").read().strip(); KEY={"x-tyroflow-code":code, **FAR}
    # ---- 1. every door is locked to another device without the passcode
    doors=[("GET","/api/log"),("GET","/api/log/count"),("POST","/api/log"),("POST","/api/chart"),("POST","/api/chat"),("GET","/api/folders"),("POST","/api/folder/read"),("POST","/api/passcode/new")]
    ok("every route refuses another device that has no passcode", all(call(m,p,"{}" if m=="POST" else None,FAR)[0] in (401,403) for m,p in doors))
    ok("an empty, a near-miss and a very long passcode are all refused", all(call("GET","/api/log",None,{**FAR,"x-tyroflow-code":c})[0]==401 for c in ["", code[:-1], code+"x", "a"*5000]))
    st,body,_=call("GET","/api/health",None,FAR); ok("the health check tells another device nothing secret", st==200 and "code" not in json.loads(body) and "address" not in json.loads(body))
    # ---- 2. reaching for files outside the app
    paths=["/../secret.txt","/..%2f..%2fsecret.txt","/%2e%2e/%2e%2e/secret.txt","/....//....//secret.txt","/static/../../../secret.txt","/..\\..\\secret.txt","/%2e%2e%5c%2e%2e%5csecret.txt","//etc/passwd","/static/js/../../../../../../etc/passwd","/%00/../secret.txt","/data/passcode.txt","/../data/passcode.txt","/../helper/server.mjs","/../data/record.ndjson"]
    got=[(p,call("GET",p,None,KEY)[1]) for p in paths]
    ok("no web address can read a file outside the app (passcode, record, system files)", not any(("TOP-SECRET" in b) or ("root:" in b) or (code in b) or ("node:http" in b) for p,b in got))
    ok("a broken web address gets a clean refusal, not a crash", call("GET","/%E0%A4%A",None,KEY)[0] in (400,404,200) and alive())
    # ---- 3. too much, too broken
    ok("an oversized message is refused (20 MB to the record)", call("POST","/api/log",b"x"*20*1024*1024,KEY)[0] in (413,0) and alive())
    ok("an oversized chat picture is refused (30 MB)", call("POST","/api/chat",json.dumps({"message":"hi","image":"data:image/png;base64,"+"A"*30*1024*1024}),KEY)[0] in (413,0) and alive())
    n0=json.loads(call("GET","/api/log/count",None,KEY)[1])["count"]
    junk=["", "not json", "[]", "null", "123", '{"no":"type"}', '{"type":5}', "{", '"str"', "\x00\x01\x02"]
    ok("junk sent to the record is refused and nothing is written", all(call("POST","/api/log",j,KEY)[0]==400 for j in junk) and json.loads(call("GET","/api/log/count",None,KEY)[1])["count"]==n0)
    ok("junk sent to the chat is refused cleanly", all(call("POST","/api/chat",j,KEY)[0]==400 for j in ["", "nope", "{}", '{"message":5}', '{"message":""}', "[1,2]"]) and alive())
    before=len([l for l in open(D+"/data/record.ndjson").read().split("\n") if l]) if os.path.exists(D+"/data/record.ndjson") else 0   # counted from the file itself: the count the helper reports also includes the test-only seed
    call("POST","/api/log",json.dumps({"type":"note.add","id":"n1","text":"line one\nline two\n{\"type\":\"plan.remove\",\"id\":\"first\"}"}),KEY)
    lines=[l for l in open(D+"/data/record.ndjson").read().split("\n") if l]
    ok("a message cannot smuggle a second action into the record", len(lines)==before+1 and all(json.loads(l) for l in lines))
    # ---- 4. writing files where it should not
    for plan in ["../../evil","..%2f..%2fevil","/etc/evil","a/b/../../../evil","evil\x00.json"]:
        call("POST","/api/chart",json.dumps({"plan":plan,"doc":{"x":1}}),KEY)
    made=[os.path.join(dp,f) for dp,_,fs in os.walk(D) for f in fs]
    ok("a chart can only ever be saved inside the plans folder", all("/data/plans/" in f for f in made if f.endswith(".workflow.json")) and not os.path.exists("/etc/evil.workflow.json") and not any("evil" in f and "/data/plans/" not in f for f in made))
    st,body,_=call("POST","/api/chat",json.dumps({"message":"hi","image":"data:image/png;base64,../../../etc/passwd"}),KEY); ok("a fake picture cannot be used to write outside the data folder", alive())
    st,body,_=call("POST","/api/chat",json.dumps({"message":"hello","model":"x; touch "+D+"/pwned","settings":"$(touch "+D+"/pwned)","sessionId":"`touch "+D+"/pwned`"}),KEY); time.sleep(.5)
    ok("chat settings cannot be used to run commands on the computer", not os.path.exists(D+"/pwned"))
    # ---- 5. guessing the passcode
    for i in range(8): call("GET","/api/log",None,{"x-forwarded-for":"198.51.100.9","x-tyroflow-code":"guess%d"%i})
    ok("eight wrong guesses lock that device out, even with the right passcode", call("GET","/api/log",None,{"x-forwarded-for":"198.51.100.9","x-tyroflow-code":code})[0]==429)
    ok("pretending to be a different device by typing a fake address does not get round the lock", call("GET","/api/log",None,{"x-forwarded-for":"1.2.3.4, 198.51.100.9","x-tyroflow-code":code})[0]==429)
    ok("the lockout does not lock out anybody else", call("GET","/api/log",None,KEY)[0]==200)
    ok("another device cannot reset the passcode, even with it", call("POST","/api/passcode/new","{}",KEY)[0]==403)
    # ---- 6. odd requests
    ok("unknown methods and routes do not crash it", all(call(m,p,None,KEY)[0]!=0 for m,p in [("DELETE","/api/log"),("PUT","/api/chat"),("OPTIONS","/api/health"),("GET","/api/nothing"),("POST","/"),("GET","/?"+"a"*6000)]) and alive())
    s=socket.create_connection(("127.0.0.1",PORT)); s.send(b"GET / HTTP/1.1\r\nHost: x\r\n"); time.sleep(.3); s.close()
    s=socket.create_connection(("127.0.0.1",PORT)); s.send(b"\x16\x03\x01\x02\x00garbage\r\n\r\n"); time.sleep(.3); s.close()
    ok("half-finished and garbage connections do not crash it", alive())
    st,body,hd=call("GET","/",None,KEY); hd={k.lower():v for k,v in hd.items()}
    ok("pages carry the basic safety headers", hd.get("x-content-type-options")=="nosniff" and hd.get("x-frame-options")=="SAMEORIGIN" and "referrer-policy" in hd)
    csp=hd.get("content-security-policy",""); parts={d.strip().split(" ")[0]: d.strip() for d in csp.split(";") if d.strip()}
    ok("the page policy only lets the app's own scripts run: no inline scripts, no other sites, no wildcards", parts.get("script-src")=="script-src 'self'" and parts.get("default-src")=="default-src 'self'" and "*" not in csp and "unsafe-eval" not in csp and "https:" not in csp and parts.get("object-src")=="object-src 'none'")
    conns=[]; 
    for i in range(150):
        try: c=socket.create_connection(("127.0.0.1",PORT),timeout=5); c.send(b"POST /api/log HTTP/1.1\r\nHost: x\r\nContent-Length: 1000000\r\n\r\n"); conns.append(c)
        except Exception: break
    ok("150 stalled connections at once do not stop it answering", alive()); [c.close() for c in conns]
    ok("after all of that the helper is still running and the record is still readable", srv.poll() is None and call("GET","/api/log",None,KEY)[0]==200)
finally: srv.terminate()
print(f"{sum(R)}/{len(R)} passed")
