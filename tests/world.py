"""3D CLI validation, transactional patches, build and 2D compatibility."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

cli = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(dir='.', prefix='.carol-world-') as tmp:
    root = Path(tmp).resolve()/'demo'
    subprocess.run([cli,'new',root,'--3d'],check=True)
    file = root/'web/world.json'
    def run(*args, data=None, error=False):
        r = subprocess.run([cli,*args],cwd=root,input=data,capture_output=True,text=True)
        assert bool(r.returncode)==error, (args,r.stdout,r.stderr)
        return r.stderr if error else r.stdout
    assert 'camera' in json.loads(run('world','schema'))
    assert json.loads(run('world','get','main'))['follow']=='pilot'
    original = file.read_bytes()
    for patch in [{'watch':None},{'main':{'fov':200}},{'monitor':{'model':'../file'}},
                  {'key':{'intensity':-2}},{'pilot':{'unknown':True}},
                  {'watch':{'view':[.6,0,.5,.5]}},{'cam1':{'camera':'pilot'}},
                  {'display':{'feed':'absent'}},{'pilot':None}]:
        assert not json.loads(run('world','patch',json.dumps(patch),error=True))['ok']
        assert file.read_bytes()==original
    change = json.dumps({'main':{'fov':78},'extra':{'type':'camera','screen':False},
                         'display':{'feed':'extra'},'watch':None})
    assert 'extra' in json.loads(run('world','patch','-','--dry-run',data=change))
    assert file.read_bytes()==original
    run('world','patch','-',data=change)
    run('world','check')
    run('check')
    run('build')
    assert (root/'dist/world.json').read_bytes()==file.read_bytes()
    assert (root/'dist/index.html').read_bytes()==(root/'web/world.html').read_bytes()
    run('pack',error=True)
    file.unlink()
    run('build')
    assert not (root/'dist/world.json').exists()
    run('world','init')
    run('world','init',error=True)
print('World CLI passed')
