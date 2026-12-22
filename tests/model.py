"""Run from the Carol root. Blender is optional for the direct GLB tests."""
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

cli = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(dir=Path.cwd(), prefix=".carol-model-") as tmp:
    root = Path(tmp)
    shutil.copytree("web", root/"web")
    shutil.rmtree(root/"web/assets/models", ignore_errors=True)
    def run(*args, ok=True, **kwargs):
        p = subprocess.run([cli, *args], cwd=root, capture_output=True, **kwargs)
        assert (p.returncode == 0) == ok, (args, p.stderr)
        return p.stdout

    doc = dict(asset=dict(version="2.0"), buffers=[dict(byteLength=36)],
               bufferViews=[dict(buffer=0, byteLength=36)],
               accessors=[dict(bufferView=0, componentType=5126, count=3,
                               type="VEC3", min=[0,0,0], max=[1,1,0])],
               meshes=[dict(primitives=[dict(attributes=dict(POSITION=0))])])
    def fixture():
        raw = json.dumps(doc).encode()
        raw += b' '*(-len(raw)%4)
        return (struct.pack('<4sIII4s', b'glTF', 2, 64+len(raw), len(raw), b'JSON')+
                raw+struct.pack('<I4s9f',36,b'BIN\0',0,0,0,1,0,0,0,1,0))
    source = root/'my tower.glb'
    source.write_bytes(fixture())
    cmd = ('import', source, '--name', 'tower')
    dest = root/'web/assets/models/tower.glb'
    assert run(*cmd).strip() == b'web/assets/models/tower.glb'
    run(*cmd, ok=False)
    run('import', source, '--name', '../escape', ok=False)
    original = dest.read_bytes()
    assert original == fixture()
    doc['images'] = [dict(uri='missing.png')]
    source.write_bytes(fixture())
    run(*cmd, '--replace', ok=False)
    source.write_bytes(original[:-1])
    run(*cmd, '--replace', ok=False)
    blend = root/'tower.blend'
    blend.touch()
    run('import', blend, '--replace', env=dict(os.environ, PATH=''), ok=False)
    assert dest.read_bytes() == original
    assert not list(root.glob('.carol-blender-*'))
    if shutil.which('blender'):
        subprocess.run(['blender','-b','--factory-startup','--python-exit-code','1',
                        '--python-expr', "import bpy; bpy.ops.wm.save_as_mainfile(filepath="+repr(str(blend))+")"],
                       cwd=root, check=True)
        run('import', blend, '--replace')
        assert dest.read_bytes().startswith(b'glTF') and dest.read_bytes()!=original
    run('build')
    assert (root/'dist/assets/models/tower.glb').read_bytes()==dest.read_bytes()
print('Model import OK')
