"""Offline CLI + MCP protocol tests. CAROL_BROWSER_TEST=1 adds real browser integration."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
cli = Path(sys.argv[1]).resolve()

def run(*args, fail=False):
    result=subprocess.run([cli,*args],capture_output=True,text=True,timeout=120)
    assert (result.returncode!=0)==fail, (args,result.stderr,result.stdout[:500])
    return result.stdout

def rpc(proc,method,params=None):
    global seq
    seq+=1
    proc.stdin.write(json.dumps(dict(jsonrpc='2.0',id=seq,method=method,params=params or {}))+'\n')
    proc.stdin.flush()
    reply=json.loads(proc.stdout.readline())
    assert reply['id']==seq and reply['jsonrpc']=='2.0'
    return reply

def call(tool,error=False,**kwargs):
    reply=rpc(mcp,'tools/call',dict(name='carol_'+tool,arguments=kwargs))['result']
    assert reply['isError']==error,reply
    if not error:return json.loads(reply['content'][0]['text'])

seq=0
with tempfile.TemporaryDirectory(dir=Path.cwd(),prefix='.carol-control-') as root:
    project=Path(root)/'game'
    run('new',project,'--3d')
    os.chdir(project)
    assert 'carol brief' in Path('AGENTS.md').read_text()
    assert 'main' in json.loads(run('brief'))['ids']
    tools=json.loads(run('capabilities','--json'))['tools']
    assert 'world/hud.js' in json.loads(run('validate','--all'))['syntax']
    assert 'inspect' in tools and 'patch' in tools and 'generator' not in tools
    assert json.loads(run('schema','camera'))['follow']=='@player'
    assert {'id':'display','field':'feed'} in json.loads(run('references','watch'))
    assert 'passes' in json.loads(run('source','passes'))['code']
    run('source','../private',fail=True)
    run('inspect','all',fail=True)
    with subprocess.Popen([cli,'mcp'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as mcp:
        assert 'error' in rpc(mcp,'tools/list')
        assert 'tools' in rpc(mcp,'initialize',{'protocolVersion':'2025-11-25'})['result']['capabilities']
        mcp.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
        assert len(rpc(mcp,'tools/list')['result']['tools'])==len(tools)
        assert 'error' in rpc(mcp,'tools/call',dict(name='shell'))
        assert not call('brief')['localModels']
        for name in ['delegate','model_discover','model_connect']:
            assert name not in tools
            assert 'error' in rpc(mcp,'tools/call',dict(name='carol_'+name,arguments={}))
        call('scene',True,id='main',target='checkout')
        assert call('schema',type='camera')['fov']=='fov'
        before=call('scene',id='main')['fov']
        patch={'main':{'fov':74}}
        assert call('patch',changes=patch)['preview']['main']['fov']==74
        assert call('scene',id='main')['fov']==before
        call('patch',changes=patch,apply=True)
        assert call('scene',id='main')['fov']==74
        call('patch',True,changes={'pilot':None},apply=True)
        call('patch',True,changes=patch,apply='yes')
        call('source',True,module='../other')
        call('run',True,name='../escape')
        if os.getenv('CAROL_BROWSER_TEST')=='1':
            assert call('play',profile='mobile')['kind']=='3d'
            assert call('inspect',part='camera')['active']=='main'
            call('input',type='click',id='cam1')
            call('input',type='press',code='KeyW',frames=12)
            assert call('inspect',part='player')['position'][2]<4
            snap=call('capture')
            assert Path(snap['file']).read_bytes().startswith(b'\x89PNG')
            call('stop')
        mcp.stdin.close()
        assert mcp.wait(timeout=15)==0
    if os.getenv('CAROL_BROWSER_TEST')=='1':
        for label in ['base','after']:
            args=['benchmark','examples/walk3d.json','--name',label,'--frames','5']
            if label=='after':args+=['--baseline','base']
            report=json.loads(run(*args))
            assert report['passed'] and Path(report['file']).is_file() and report['performance']['drawCalls']>0
        assert report['deltaMs']['baseline']=='base'
        Path('web/world.json').unlink()
        result=json.loads(run('test','examples/walk2d.json'))
        assert result['passed']
        with subprocess.Popen([cli,'play','--headless'],stdout=subprocess.PIPE,text=True) as player:
            try:
                assert json.loads(player.stdout.readline())['ready']
                x=json.loads(run('inspect','player'))['x']
                run('input','press','D','--duration','0.3s')
                assert json.loads(run('inspect','player'))['x']>x
                assert Path(json.loads(run('capture','screenshot'))['file']).is_file()
                run('stop')
                assert player.wait(timeout=55)==0
            finally:
                if player.poll() is None:player.terminate()
print('CLI and MCP passed, browser:',os.getenv('CAROL_BROWSER_TEST')=='1')
