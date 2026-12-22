"""Local model lifecycle with a disposable loopback health stub. No model downloads."""
import json
import os
from pathlib import Path
import socket
import struct
import subprocess
import sys
import tempfile

cli = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(dir=".",prefix=".carol-llama-") as tmp:
    root = Path(tmp).resolve()
    model = root / "my model.gguf"
    server = root / "test-server"
    server.write_text("#!" + sys.executable + "\n" + """
from http.server import BaseHTTPRequestHandler,HTTPServer
import sys, os
def arg(name):
    return sys.argv[sys.argv.index(name)+1]
assert arg('--host')=='127.0.0.1'
assert arg('-a')=='carol-local' and '--offline' in sys.argv
assert arg('-m').endswith('/my model.gguf') and '--no-webui' in sys.argv
assert 'CAROL_FAKE_SECRET' not in os.environ
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200 if self.path=='/health' else 404)
        self.end_headers()
HTTPServer((arg('--host'),int(arg('--port'))),Handler).serve_forever()
""")
    server.chmod(0o700)
    env = dict(os.environ,CAROL_LLAMA_SERVER=str(server),CAROL_FAKE_SECRET="do-not-share")
    def command(*args,fail=False):
        r = subprocess.run([cli,"model",*args],cwd=root,capture_output=True,text=True,
                           env=env,timeout=12)
        assert bool(r.returncode)==fail, (args,r.stdout,r.stderr)
        return json.loads(r.stderr if fail else r.stdout)

    assert not command("status")["running"]
    model.write_bytes(b"bad")
    command("inspect",model,fail=True)
    model.write_bytes(struct.pack("<4sIQQ",b"GGUF",3,1,1)+bytes(128))
    assert command("inspect",model)["tensors"]==1
    (root/"link.gguf").symlink_to(model)
    command("start","link.gguf",fail=True)
    command("start",model,"--context","-1",fail=True)
    with socket.socket() as busy:
        busy.bind(("127.0.0.1",0))
        command("start",model,"--port",str(busy.getsockname()[1]),fail=True)
    try:
        started = command("start",model,"--context","4096")
        assert started["base"]=="http://127.0.0.1:%d/v1"%started["port"]
        assert started["file"]==str(model) and started["context"]==4096
        assert started["running"] and command("status")==started
        command("start",model,fail=True)
    finally:
        assert not command("stop")["running"]
    assert not command("status")["running"]
    assert not command("stop")["running"]
print("Local model lifecycle OK")
