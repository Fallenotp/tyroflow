# stand-in for a local model server (the common chat format), for tests only
import json, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers['content-length'])))
        open('/tmp/fake_model_req.json','w').write(json.dumps({'path':self.path,'auth':self.headers.get('authorization'),'body':body}))
        out=json.dumps({'choices':[{'message':{'content':'Local model here. Sounds good.'}}],'usage':{'prompt_tokens':321,'completion_tokens':7}}).encode()
        self.send_response(200); self.send_header('content-type','application/json'); self.end_headers(); self.wfile.write(out)
HTTPServer(('127.0.0.1',int(sys.argv[1])),H).serve_forever()
