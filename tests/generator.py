"""Blender script tracking and GLB regeneration in a disposable project."""
from pathlib import Path
import json
import shutil
import subprocess
import sys
import tempfile

cli = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix=".carol-generator-",dir=".") as work:
    root = Path(work).resolve()
    web = root / "web"
    shutil.copytree("web", web)
    def call(*args, cwd=root, fail=False):
        p = subprocess.run([cli,*args],cwd=cwd,text=True,capture_output=True,timeout=90)
        assert (p.returncode != 0) == fail, (args,p.stdout,p.stderr)
        return p.stdout.strip()
    assets = web / "assets"
    py = root / "work.py"
    py.write_text("import bpy\nbpy.ops.mesh.primitive_cube_add(size=3)\n")
    call("generator","add","../outside","work.py",fail=True)
    call("generator","add","station","work.py")
    assert (root / "generators/station.py").read_bytes()==py.read_bytes()
    py.unlink()
    py.write_text("raise RuntimeError('source is a separate copy')")
    link = root / "generators/unsafe.py"
    link.symlink_to(py)
    call("generator","run","unsafe",fail=True)
    call("generator","add","station","work.py",fail=True)
    assert json.loads(call("generator","list"))==["station"]
    (assets / "models/station.glb").unlink(missing_ok=True)
    if shutil.which("blender"):
        call("generator","run","station")
        target = assets / "models/station.glb"
        saved = target.read_bytes()
        assert saved.startswith(b"glTF")
        call("generator","run","station",fail=True)
        (root / "generators/station.py").write_text("raise RuntimeError('stop')")
        call("generator","run","station","--replace",fail=True)
        assert saved == target.read_bytes()
    assert not list((root / ".carol").glob("stage-*"))
    call("build")
    assert not (root / "dist/generators").exists()
print("Blender generator checks passed")
