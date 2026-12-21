"""Offline end-to-end CLI and loopback tests. Always work on a project copy."""
import json
import os
from pathlib import Path
from http.client import HTTPConnection
import socket
import subprocess
import sys
import tempfile
import time

cli = Path(sys.argv[1]).resolve()


def run(*args, fail=False):
    p = subprocess.run([cli, *args], text=True, capture_output=True, timeout=15)
    assert (p.returncode != 0) == fail, (args, p.stdout, p.stderr)
    return p.stdout


def server(mode):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    process = subprocess.Popen([cli, mode, str(port)], stdout=subprocess.PIPE)

    def request(route, method="GET", data=None, **headers):
        conn = HTTPConnection("127.0.0.1", port, timeout=4)
        if method == "PUT":
            headers.setdefault("Origin", origin)
            headers.setdefault("Content-Type", "application/json")
        conn.request(method, route, data, headers)
        resp = conn.getresponse()
        result = (resp.status, resp.read(), dict(resp.getheaders()))
        conn.close()
        return result

    try:
        for _ in range(100):
            assert process.poll() is None
            try:
                home = request("/")
                break
            except ConnectionRefusedError:
                time.sleep(.02)
        else:
            raise TimeoutError("server did not start")
        assert home[0] == 200 and b"<canvas" in home[1]
        assert request("/game.js?version=1")[2]["Content-Type"] == "text/javascript"
        assert request("/%2e%2e/README.md")[0] == 403
        assert request("//etc/passwd")[0] == 403
        assert request("/", Host="invalid.test")[0] == 403
        assert request("/.git/config")[0] == 403
        if mode == "preview":
            assert b"editor.js" not in home[1]
            assert request("/editor.js")[0] == 404
            assert request("/api/pipeline")[0] == 404
            assert request("/api/scene", "PUT", b"{}")[0] == 405
            return
        assert request("/missing.js")[0] == 404
        Path("web/link").symlink_to("../README.md")
        assert request("/link")[0] == 403
        Path("web/link").unlink()
        run("ai", "scope", "gemini", "web/scene.json", "web/assets/")
        run("ai", "memory", "add", "failure", "chatgpt", "PRIVATE_NOTE")
        stage_data = request("/api/pipeline")[1]
        assert b"PRIVATE_NOTE" not in stage_data
        stages = json.loads(stage_data)["steps"]
        assert sorted(s["provider"] for s in stages) == ["ChatGPT", "Claude", "Gemini"]
        assert all(s["mode"] == "unassigned" and not s["role"] for s in stages)
        assert next(s for s in stages if s["provider"] == "Gemini")["scope"] == ["web/scene.json", "web/assets/"]
        assert request("/api/pipeline", "PUT", b"{}")[0] == 405
        _, body, meta = request("/scene.json")
        tag = meta["ETag"]
        assert request("/api/scene", "PUT", body, Origin="https://wrong.test")[0] == 403
        for bad in [b'{"entities": []}', b'{"a":1,"a":2}', b'{"x":1e999}', b'['*99, b'"\\ud800"', b'\xff']:
            assert request("/api/scene", "PUT", bad)[0] == 422
            assert Path("web/scene.json").read_bytes() == body
        doc = json.loads(body)
        doc["name"] = "テスト🌙"
        ok, _, updated = request("/api/scene", "PUT", json.dumps(doc, ensure_ascii=False).encode(), **{"If-Match":tag})
        assert ok == 200 and updated["ETag"] != tag
        assert request("/api/scene", "PUT", body, **{"If-Match":tag})[0] == 412
        assert json.loads(Path("web/scene.json").read_bytes()) == doc
    finally:
        process.terminate()
        process.wait(timeout=5)


with tempfile.TemporaryDirectory(dir=Path.cwd(), prefix=".carol-test-") as tmp:
    target = Path(tmp) / "sample"
    run("new", target)
    run("new", target, fail=True)
    os.chdir(target)
    run("check")
    entity = '{"id":"tester","name":"星","type":"shard","x":12,"y":30,"w":8,"h":8}'
    run("scene", "add", entity)
    run("scene", "add", entity, fail=True)
    run("scene", "move", "tester", "19.5", "45")
    run("scene", "set", "tester", "name", "月🌙")
    item = json.loads(run("scene", "get", "tester"))
    assert item["x"] == 19.5 and item["name"] == "月🌙"
    run("scene", "set", "tester", "w", "-4", fail=True)
    run("scene", "move", "tester", "500", "-5", fail=True)
    run("scene", "remove", "tester")
    run("scene", "remove", "tester", fail=True)
    server("serve")
    Path("dist").mkdir()
    sentinel = Path("dist/keep")
    sentinel.write_text("user data")
    run("build", fail=True)
    assert sentinel.read_text() == "user data"
    sentinel.unlink()
    run("build")
    assert Path("dist/index.html").read_bytes() == Path("web/play.html").read_bytes()
    assert not Path("dist/editor.js").exists()
    Path("web/assets").mkdir()
    Path("web/assets/link").symlink_to("../../README.md")
    run("build", fail=True)
    Path("web/assets/link").unlink()
    Path("web/assets").rmdir()
    server("preview")
    run("pack")
    for name in ("Studio", "Game"):
        html = Path(f"build/Carol-{name}.html").read_text()
        assert html.count("</script>") == 1 and "テスト🌙" in html
        script = html.split('<script type="module">')[1].split("</script>")[0]
        subprocess.run(["node", "--check", "--input-type=module"], input=script, text=True, check=True)
print("Carol core: scene, save conflict, local HTTP, export and HTML bundle checks passed")
