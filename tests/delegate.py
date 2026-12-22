"""Local-only delegation against fake OpenAI-compatible and Ollama servers."""
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread


if not shutil.which('curl'):
    print('SKIP delegate (curl not installed)')
    sys.exit(0)

cli = str(Path(sys.argv[1]).resolve())
calls = []
models = ['demo', 'also-available']
answer = {}


class Server(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, data):
        encoded = json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        calls.append((self.path, None))
        if self.path == '/v1/models':
            self.send({'object': 'list', 'data': [{'id': n, 'object': 'model'} for n in models]})
        elif self.path == '/api/tags':
            self.send({'models': [{'name': n} for n in models]})
        else:
            self.send_error(404)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        calls.append((self.path, body))
        msg = {'role': 'assistant', 'content': json.dumps(answer)}
        if self.path == '/v1/chat/completions':
            self.send({'choices': [{'finish_reason': 'stop', 'message': msg}]})
        elif self.path == '/api/chat':
            self.send({'message': msg, 'done': True})
        else:
            self.send_error(404)


def run(*args, fail=False, environ=None):
    result = subprocess.run(args, cwd=repo, env=environ or env, text=True,
                            capture_output=True, timeout=20)
    assert (result.returncode != 0) == fail, (args, result.stdout[-300:], result.stderr)
    return result.stdout.strip()


def status(phase):
    job = json.loads(run(cli, 'ai', 'status'))
    assert job['localOnly'] and job['phase'] == phase, job
    return job


def world(ref):
    return json.loads(run('git', 'show', ref + ':web/world.json'))


def edits():
    return [(url, body) for url, body in calls if body is not None]


def exercise(base):
    global answer
    root = run('git', 'rev-parse', 'HEAD')
    original = world('HEAD')
    task = 'Change the main camera field of view to 75 degrees'
    expect = ('--expect', '{"main":{"fov":75}}')

    # Reject remote endpoints before invoking curl. Guard this negative case
    # with a stub so the test cannot contact an external service on regression.
    stub = repo.parent/'curl'
    stub.write_text('#!/bin/sh\ntouch "$HOME/attempted"\nexit 1\n')
    stub.chmod(0o755)
    guarded = dict(env, PATH=str(repo.parent) + os.pathsep + env['PATH'])
    run(cli, 'delegate', task, '--base', 'https://example.invalid/v1',
        '--model', 'demo', fail=True, environ=guarded)
    assert not (repo.parent/'attempted').exists()
    run(cli, 'delegate', task, '--base', base + '/v1', fail=True)
    assert ('/v1/models', None) in calls and not edits(), calls
    models.remove('also-available')
    listing = json.loads(run(cli,'model','discover','--base',base+'/v1'))
    assert [row['model'] for row in listing['models']] == ['demo'] and not edits()

    # A plausible patch can pass the field validator and still miss the task.
    answer = {'report': 'Adjusted', 'patch': {'main': {'fov': 65}}}
    run(cli, 'delegate', task, '--base', base + '/v1', '--model', 'demo', *expect, fail=True)
    failed = status('failed')
    assert failed['head'] == root == run('git', 'rev-parse', failed['branch'])
    assert world(failed['branch']) == original
    assert len(edits()) == 1
    path, payload = edits()[0]
    assert path == '/v1/chat/completions' and payload['model'] == 'demo'
    fmt = payload['response_format']
    assert fmt['type'] == 'json_schema'
    prompt = payload['messages'][0]['content']
    assert 'CAROL  /  03' not in prompt and '"fov": 62' in prompt
    assert '75' not in json.dumps(fmt)
    schema = fmt['json_schema']['schema']
    assert schema['type'] == 'object' and {'report', 'patch'} <= set(schema['properties'])
    alias = failed['steps'][0]['provider']
    assert alias in json.loads((repo/'.carol/providers.json').read_text())

    # Retry the same job, keeping its branch and committing exactly once.
    answer['patch']['main']['fov'] = 75
    run(cli, 'delegate', task, '--continue', '--provider', alias, *expect)
    success = status('done')
    assert success['id'] == failed['id'] and success['stages'] == 1
    branch = success['branch']
    assert run('git', 'rev-list', '--count', root + '..' + branch) == '1'
    assert world(branch)['main']['fov'] == 75

    # A second provider joins an already completed job. Ollama's format is
    # the schema object itself. Review never accepts a patch, even in plain mode.
    connected = json.loads(run(cli, 'model', 'connect', 'second', 'demo', '--base', base, '--driver', 'ollama'))
    assert connected['driver'] == 'ollama' and not connected['reused']
    answer = {'report': 'Adjusted exposure', 'patch': {'main': {'exposure': 1.25}}}
    run(cli, 'delegate', 'Set exposure', '--continue', '--provider', 'second')
    after = status('done')
    assert after['id'] == failed['id'] and after['stages'] == 2
    assert world(branch)['main']['exposure'] == 1.25
    path, payload = edits()[-1]
    assert path == '/api/chat' and payload['format']['type'] == 'object'
    assert {'report', 'patch'} <= set(payload['format']['properties'])
    before = world(branch)
    review = ('delegate', 'Review the camera', '--continue', '--provider', alias, '--review', '--plain')
    answer = {'report': 'Attempted edit', 'patch': {'main': {'fov': 90}}}
    run(cli, *review, fail=True)
    assert status('failed')['head'] == after['head']
    assert 'response_format' not in edits()[-1][1]
    answer = {'report': 'Checked camera'}
    result = json.loads(run(cli, *review))
    assert result['report'] == 'Checked camera'
    assert result['sceneValidated'] and not result['reportVerified']
    assert status('done')['stages'] == 3
    assert world(branch) == before
    assert run('git', 'rev-parse', 'HEAD') == root and not run('git', 'status', '--porcelain')

    # Drive a full local handoff from a tool-capable client. No path, process
    # control, cloud provider or arbitrary command is accepted over this API.
    with subprocess.Popen([cli,'mcp','--local-models'], cwd=repo, env=env, text=True,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
        def rpc(method, **params):
            proc.stdin.write(json.dumps(dict(jsonrpc='2.0', id=1, method=method, params=params))+'\n')
            proc.stdin.flush()
            return json.loads(proc.stdout.readline())['result']

        def call(tool, error=False, **args):
            result = rpc('tools/call', name='carol_'+tool, arguments=args)
            assert result['isError'] == error, result
            if not error:
                return json.loads(result['content'][0]['text'])

        rpc('initialize')
        names = {t['name'] for t in rpc('tools/list')['tools']}
        assert {'carol_delegate','carol_model_connect','carol_model_discover'} <= names
        assert call('brief')['localModels']
        assert call('scene', target='checkout', id='main')['fov'] == 75
        assert call('scene', id='main')['fov'] == original['main']['fov']
        call('delegate', error=True, task='Edit', gguf='/tmp/ineligible.gguf')
        call('delegate', error=True, task='Edit', provider='chatgpt', **{'continue':True})
        assert call('model_discover', base=base+'/v1')['models'][0]['model'] == 'demo'
        assert call('model_connect', name='mcp', base=base+'/v1', model='demo')['ok']
        answer = {'report':'Camera restored', 'patch':{'main':{'fov':70}}}
        resp = call('delegate', task='Change FOV to 70', provider='mcp', expect=answer['patch'], **{'continue':True})
        assert resp['expectationChecked'] and resp['job'] == failed['id']
        assert call('scene', id='main', target='checkout')['fov'] == 70
        answer = {'report':'The main camera fov is 76 degrees.'}
        review = call('delegate', task='Review camera', provider='mcp', review=True, focus='main', **{'continue':True})
        assert not review['reportVerified'] and review['observed'] == {'main':world(branch)['main']}
        assert review['observed']['main']['fov'] == 70 and '76' in review['report']
        assert '"eyes"' not in edits()[-1][1]['messages'][0]['content']
        call('delegate', error=True, task='Edit', focus='main', provider='mcp')
        proc.stdin.close()
        assert proc.wait(timeout=5) == 0

    # Independent 2D job with exact array patches and explicit catalogue URL.
    (repo/'web/world.json').unlink()
    run('git','commit','-qam','Switch to 2D')
    answer = {'report':'Increased speed', 'patch':[{'id':'fox','speed':192}]}
    run(cli, 'delegate', 'Change fox speed to 192', '--base', base+'/v1',
        '--expect', json.dumps(answer['patch']))
    scene = json.loads(run('git','show',status('done')['branch']+':web/scene.json'))
    assert next(e for e in scene['entities'] if e['id']=='fox')['speed'] == 192


with TemporaryDirectory(prefix='.carol-delegate-', dir='.') as tmp:
    repo = Path(tmp).resolve()/'game'
    env = {'HOME': str(repo.parent), 'GIT_CONFIG_NOSYSTEM': '1', 'PATH': os.environ['PATH']}
    shutil.copytree('web', repo/'web')
    shutil.copytree('tools', repo/'tools')
    shutil.copy('examples/world.json', repo/'web/world.json')
    shutil.copy('.gitignore', repo)
    run('git', 'init', '-q', '-b', 'main')
    run('git', 'config', 'user.name', 'Carol test')
    run('git', 'config', 'user.email', 'carol@example.invalid')
    run('git', 'add', '.')
    run('git', 'commit', '-qm', 'base')
    with HTTPServer(('127.0.0.1', 0), Server) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            exercise('http://127.0.0.1:' + str(server.server_port))
        finally:
            server.shutdown()
            worker.join()
print('Local delegate passed: selection, schemas, expectation, retry, handoff and review.')
