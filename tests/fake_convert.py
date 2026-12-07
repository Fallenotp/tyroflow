"""Stand-in for the two PDF-to-Markdown services, for tests. Records what it was sent."""
import json, sys, re
from http.server import BaseHTTPRequestHandler, HTTPServer
PORT=int(sys.argv[1]); LOG=sys.argv[2]
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def out(self,code,obj):
        b=json.dumps(obj).encode(); self.send_response(code); self.send_header("content-type","application/json"); self.send_header("content-length",str(len(b))); self.end_headers(); self.wfile.write(b)
    def note(self,**k): open(LOG,"a").write(json.dumps(k)+"\n")
    def do_POST(self):
        body=self.rfile.read(int(self.headers.get("content-length",0)))
        if self.path=="/api/v1/convert":
            key=self.headers.get("X-API-Key",""); self.note(service="datalab",key=key,pdf=b"%PDF-" in body,mode=b"accurate" in body,markdown=b"markdown" in body)
            if key!="good-key": return self.out(401,{"success":False,"error":"bad key"})
            return self.out(200,{"success":True,"request_id":"r1","request_check_url":f"http://127.0.0.1:{PORT}/api/v1/convert/r1"})
        if self.path=="/v1/ocr":
            j=json.loads(body); key=self.headers.get("authorization",""); self.note(service="mistral",key=key,model=j.get("model"),pdf=j["document"]["document_url"].startswith("data:application/pdf;base64,"))
            if key!="Bearer good-key": return self.out(401,{"message":"Unauthorized"})
            return self.out(200,{"pages":[{"index":0,"markdown":"# Mistral page one\n\n| A | B |\n|---|---|\n| 1 | 2 |"},{"index":1,"markdown":"Page two MISTRAL-MARK."}],"model":"mistral-ocr-latest"})
        self.out(404,{})
    def do_GET(self):
        if self.path=="/api/v1/convert/r1": return self.out(200,{"status":"complete","success":True,"page_count":2,"markdown":"# Quarterly plan\n\n| Month | Goal |\n|---|---|\n| March | Open the shop DATALAB-MARK |"})
        self.out(404,{})
HTTPServer(("127.0.0.1",PORT),H).serve_forever()
