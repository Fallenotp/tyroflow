"""A stand-in voice server for the tests. It speaks the common speech format:
POST /v1/audio/speech returns a short WAV, POST /v1/audio/transcriptions returns words.
Everything it is asked is written to a file so a test can read it back."""
import sys, json, struct, re
from http.server import BaseHTTPRequestHandler, HTTPServer
PORT, OUT = int(sys.argv[1]), sys.argv[2]
SAYS = sys.argv[3] if len(sys.argv) > 3 else "Add a step for refunds"
def wav(seconds, rate=24000):
    n = int(seconds * rate)
    return b"RIFF" + struct.pack("<I", 36 + n * 2) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) + b"data" + struct.pack("<I", n * 2) + b"\0" * (n * 2)
def note(row):
    with open(OUT, "a") as f: f.write(json.dumps(row) + "\n")
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        out = b'{"object":"list","data":[]}'; self.send_response(200); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(out))); self.end_headers(); self.wfile.write(out)
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        if self.path == "/v1/audio/speech":
            j = json.loads(body); note({"say": j.get("input"), "model": j.get("model"), "voice": j.get("voice"), "speed": j.get("speed"), "key": self.headers.get("authorization", "")})
            out = wav(0.4); self.send_response(200); self.send_header("content-type", "audio/wav"); self.send_header("content-length", str(len(out))); self.end_headers(); self.wfile.write(out); return
        if self.path == "/v1/audio/transcriptions":
            at = body.find(b"RIFF"); rate = struct.unpack("<I", body[at + 24:at + 28])[0] if at >= 0 else 0; chans = struct.unpack("<H", body[at + 22:at + 24])[0] if at >= 0 else 0
            size = struct.unpack("<I", body[at + 40:at + 44])[0] if at >= 0 else 0
            m = re.search(rb'name="model"\r\n\r\n([^\r]*)', body)
            note({"hear": True, "rate": rate, "channels": chans, "seconds": size / 2 / rate if rate else 0, "model": m.group(1).decode() if m else ""})
            out = json.dumps({"text": SAYS}).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(out))); self.end_headers(); self.wfile.write(out); return
        self.send_response(404); self.end_headers()
HTTPServer(("127.0.0.1", PORT), H).serve_forever()
