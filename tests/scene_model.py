"""Offline serial jobs with two HTTP profiles. Never contact an external model."""
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread

if not shutil.which('curl'):
    print('SKIP HTTP scene jobs (curl not installed)')
    sys.exit(0)

cli = str(Path(sys.argv[1]).resolve())
plan = 'studio edit ランタンでジャンプを強化\nplanner review ジャンプ設定を確認'
patch = [{'id': 'camp', 'on': {'activate': [{'target': 'fox', 'jump': 460}]}}]
edit = {'report': 'private-edit-result', 'patch': patch}
review = {'report': 'checked-the-scene'}
calls = []


class Model(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        calls.append((self.path, request))
        answer = reply if isinstance(reply, str) else json.dumps(reply, ensure_ascii=False)
        message = {'role': 'assistant', 'content': answer}
        if self.path == '/api/chat':
            body = {'message': message, 'done': True}
        elif self.path == '/v1/chat/completions':
            body = {'choices': [{'message': message, 'finish_reason': 'stop'}]}
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())


def run(*args, fail=False):
    p = subprocess.run(args, cwd=repo, env=env, text=True, capture_output=True, timeout=15)
    assert (p.returncode != 0) == fail, (args, p.returncode, p.stdout[-300:], p.stderr)
    return p.stdout.strip()


def ai(*args, fail=False):
    return run(cli, 'ai', *args, fail=fail)


def status(phase):
    job = json.loads(ai('status'))
    assert job['phase'] == phase and job['localOnly'], job
    return job


def prompt(index, path, model):
    endpoint, request = calls[index]
    assert endpoint == path and request['model'] == model
    assert not request['stream'] and 'tools' not in request
    text = request['messages'][0]['content']
    assert 'shared-rule' in text and 'camp' in text and 'do-not-send-js' not in text
    return text


def unchanged(job):
    assert run('git', 'rev-parse', job['branch']) == original
    for key in ('checkout', 'worktree'):
        assert (repo / job[key] / 'web/scene.json').read_bytes() == scene


def check_jobs():
    global reply
    ai('provider', 'add', 'planner', 'ollama', 'demo:1b', '--base', base)
    ai('provider', 'add', 'studio', 'openai-local', 'demo-2', '--base', base + '/v1')
    ai('provider', 'add', 'cloud', 'openai', 'example')
    ai('memory', 'set', 'rules', 'shared-rule')
    ai('memory', 'add', 'task', 'planner', 'planner-only')
    ai('memory', 'add', 'task', 'studio', 'studio-only')
    ai('memory', 'add', 'decision', 'all', 'private-decision')
    ai('scope', 'studio', 'web/scene.json')
    for name in ['chatgpt', 'cloud']:
        ai('run', 'blocked', '--local-only', '--manual', '--lead', name, fail=True)
        ai('run', 'blocked', '--local-only', '--manual', '--step', name, 'edit', 'test', fail=True)
    ai('run', 'short roster', '--manual', '--local-only', '--stages', '3', fail=True)
    assert not calls

    reply = plan
    ai('run', '復帰を快適にする', '--local-only', '--stages', '2', '--live', '--lead', 'planner', '--pause')
    job = status('proposed')
    assert job['stages'] == 2 and job['pause'] and ai('proposal') == plan
    assert {s['provider'] for s in job['steps']} == {'planner', 'studio'}
    planning = prompt(0, '/api/chat', 'demo:1b')
    assert all(marker not in planning for marker in ('planner-only', 'studio-only', 'private-decision'))
    unchanged(job)
    ai('resume', '--live', fail=True)
    ai('approve')
    job = status('manual')
    assert job['stage'] == 'studio' and job['steps'][0]['scope'] == ['web/scene.json']
    assert len(calls) == 1

    reply = edit
    ai('resume', '--live')
    job = status('manual')
    assert job['stage'] == 'planner' and len(calls) == 2
    editing = prompt(1, '/v1/chat/completions', 'demo-2')
    assert 'studio-only' in editing and 'private-decision' in editing and 'planner-only' not in editing
    expected = json.loads(scene)
    next(e for e in expected['entities'] if e['id'] == 'camp').update(patch[0])
    assert json.loads((repo / job['worktree'] / 'web/scene.json').read_bytes()) == expected
    first = job['head']

    # A reviewer cannot return edits, even if the patch itself is valid.
    reply = {'report': 'illegal', 'patch': [{'id': 'fox', 'jump': 350}]}
    ai('resume', '--live', fail=True)
    assert status('failed')['head'] == first
    reviewing = prompt(2, '/api/chat', 'demo:1b')
    assert 'planner-only' in reviewing and '460' in reviewing
    assert all(marker not in reviewing for marker in ('studio-only', 'private-edit-result', 'private-decision'))
    reply = review
    ai('resume', '--live')
    job = status('done')
    branch = job['branch']
    assert run('git', 'rev-list', '--count', 'main..' + branch) == '2'
    assert json.loads(run('git', 'show', branch + ':web/scene.json')) == expected
    handoff = f"handoff/{job['id']}/"
    changed = run('git', 'diff', '--name-only', 'main', branch).splitlines()
    assert set(changed) == {'web/scene.json', handoff + 'studio.md', handoff + 'planner.md'}
    assert run('git', 'show', branch + ':' + handoff + 'planner.md') == review['report']

    # Start with no assigned roles and choose a local alias after seeing the job.
    before = len(calls)
    ai('run', 'choose later', '--manual', '--local-only', '--stages', '1')
    assert status('unassigned')['stages'] == 1
    ai('assign', 'claude', 'edit', 'test', fail=True)
    ai('assign', 'cloud', 'edit', 'test', fail=True)
    ai('assign', 'studio', 'edit', '試す')
    assert status('manual')['stage'] == 'studio' and len(calls) == before
    # Changing an alias after assignment cannot silently route a saved job elsewhere.
    ai('provider', 'remove', 'studio')
    ai('provider', 'add', 'studio', 'openai-local', 'new-model', '--base', base + '/v1')
    ai('resume', '--live', fail=True)
    unchanged(status('failed'))
    assert len(calls) == before
    ai('provider', 'remove', 'studio')
    ai('provider', 'add', 'studio', 'openai-local', 'demo-2', '--base', base + '/v1')
    # One invalid change rejects the entire patch and leaves the view intact.
    reply = {'report': 'bad bounds', 'patch': patch + [{'id': 'fox', 'x': -1}]}
    ai('resume', '--live', fail=True)
    unchanged(status('failed'))
    # Attempts to run tools or write arbitrary files are never accepted.
    reply = {'report': 'bad write', 'files': {'web/game.js': 'overwrite'}}
    ai('resume', '--live', fail=True)
    unchanged(status('failed'))
    assert len(calls) == before + 2
    reply = edit
    ai('resume', '--live')
    job = status('done')
    assert run('git', 'rev-list', '--count', 'main..' + job['branch']) == '1'

    ai('scope', 'studio', 'web/game.js')
    ai('run', 'limited', '--local-only', '--stages', '1', '--live',
       '--step', 'studio', 'edit', 'test scope', fail=True)
    unchanged(status('failed'))
    ai('abandon')

    # HTTP profiles support only scene changes, even in a manual handoff.
    ai('run', 'narrow edits', '--manual', '--stages', '1', '--local-only',
       '--step', 'planner', 'edit', 'inspect')
    view = repo / status('manual')['worktree']
    (view / 'web/fixture.js').write_text('unauthorized edit')
    (view / 'REPORT.md').write_text('test')
    ai('resume', '--manual', fail=True)
    assert status('failed')['head'] == original
    ai('abandon')

    # Longer jobs can interleave built-in and HTTP aliases in any order.
    n = len(calls)
    order = ['studio', 'claude', 'planner', 'chatgpt']
    ai('run', 'mixed', '--stages', '4', '--manual')
    for name in order:
        ai('assign', name, 'review', 'inspect')
        j = json.loads(ai('status'))
        assert j['stage'] == name and j['stages'] == 4 and len(j['alternatives']) == 2
        (repo / j['worktree'] / 'REPORT.md').write_text('checked')
        ai('resume', '--manual')
    j = json.loads(ai('status'))
    assert j['phase'] == 'done' and len(calls) == n
    assert run('git', 'rev-list', '--count', 'main..' + j['branch']) == '4'

    # A proposal cannot bring a nonlocal model into an offline roster.
    reply = 'cloud edit not-allowed'
    ai('run', 'bad plan', '--live', '--lead', 'planner', '--local-only', fail=True)
    unchanged(status('failed'))
    ai('approve', fail=True)
    ai('abandon')
    assert run('git', 'rev-parse', 'HEAD') == original and not run('git', 'status', '--porcelain')
    assert (repo / 'web/scene.json').read_bytes() == scene


with TemporaryDirectory(prefix='.carol-model-', dir='.') as tmp:
    repo = Path(tmp).resolve() / 'game'
    env = {'HOME': str(repo.parent), 'PATH': os.environ['PATH'], 'GIT_CONFIG_NOSYSTEM': '1'}
    shutil.copytree('web', repo / 'web')
    shutil.copy('.gitignore', repo)
    (repo / 'web/fixture.js').write_text('// do-not-send-js\n')
    scene = (repo / 'web/scene.json').read_bytes()
    run('git', 'init', '-q', '-b', 'main')
    run('git', 'config', 'user.name', 'Carol test')
    run('git', 'config', 'user.email', 'carol@example.invalid')
    run('git', 'add', '.')
    run('git', 'commit', '-qm', 'base')
    original = run('git', 'rev-parse', 'HEAD')
    with HTTPServer(('127.0.0.1', 0), Model) as server:
        base = 'http://127.0.0.1:' + str(server.server_port)
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            check_jobs()
            shutil.copy('examples/world.json', repo/'web/world.json')
            run('git','add','web/world.json')
            run('git','commit','-qm','enable world')
            reply = {'report':'change camera', 'patch':{'main':{'fov':77}}}
            ai('scope','studio','web/world.json')
            ai('run','3D world','--stages','1','--live','--local-only','--step','studio','edit','camera')
            job = json.loads(ai('status'))
            assert job['phase']=='done'
            assert json.loads(run('git','show',job['branch']+':web/world.json'))['main']['fov']==77
            assert 'Carol 3D' in str(calls[-1]) and 'do-not-send-js' not in str(calls[-1])
        finally:
            server.shutdown()
            worker.join()
print('HTTP scene jobs: local roster, planning, patch, review, memory and scope passed.')
