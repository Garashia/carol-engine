"""Exercise the provider CLI against loopback HTTP and a fake curl for cloud protocols."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from tempfile import TemporaryDirectory
from threading import Thread

cli = str(Path(sys.argv[1]).resolve())
secret = 'unit-test-token-not-a-real-key'
prompt = 'Reply with the single word OK.'
env = {k: v for k, v in os.environ.items() if not k.endswith('_API_KEY')}
env['CAROL_TEST_KEY'] = secret


def run(*args, success=True, extra=None):
    p = subprocess.run([cli, 'ai', 'provider', *args], cwd=root, text=True,
                       env={**env, **(extra or {})}, capture_output=True, timeout=12)
    assert secret not in p.stdout + p.stderr
    assert (p.returncode == 0) == success, (args, p.stdout, p.stderr)
    if success and args[0] == 'test':
        assert p.stdout.strip() == 'OK', p.stdout
    return p


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        requests.append((self.path, self.headers, data))
        self.send_response(status)
        if status == 307:
            self.send_header('Location', f'{base}/redirected')
        self.end_headers()
        self.wfile.write(json.dumps(reply).encode())


with TemporaryDirectory(prefix='.carol-transport-', dir='.') as directory:
    root = Path(directory).resolve()
    requests = []
    with HTTPServer(('127.0.0.1', 0), Handler) as http:
        base = 'http://127.0.0.1:' + str(http.server_port)
        worker = Thread(target=http.serve_forever, daemon=True)
        worker.start()
        try:
            run('add', 'native', 'ollama', 'demo:1b', '--base', base)
            run('add', 'studio', 'openai-local', 'org/demo', '--base', base + '/engines/v1/',
                '--key-env', 'CAROL_TEST_KEY')
            assert not requests
            if shutil.which('curl'):
                status = 200
                reply = {'message': {'content': 'OK'}, 'done_reason': 'stop', 'done': True}
                run('test', 'native')
                path, headers, data = requests.pop()
                assert path == '/api/chat' and headers.get('Authorization') is None
                assert data == {'model': 'demo:1b', 'stream': False,
                                'messages': [{'role': 'user', 'content': prompt}]}
                reply = {'choices': [{'message': {'content': 'OK'}, 'finish_reason': 'stop'}]}
                run('test', 'studio')
                path, headers, data = requests.pop()
                assert path == '/engines/v1/chat/completions'
                assert headers['Authorization'] == 'Bearer ' + secret
                assert data['model'] == 'org/demo' and not data['stream']
                status = 307
                run('test', 'studio', success=False)
                assert len(requests) == 1, 'must not follow redirects'
                status, reply = 401, {'error': secret}
                assert '401' in run('test', 'studio', success=False).stderr
                status, reply = 200, {'choices': []}
                run('test', 'studio', success=False)
                for bad in [secret, '\x1b[2J', '   ', 'x' * (4 * 1024 * 1024)]:
                    reply = {'choices': [{'message': {'content': bad}}]}
                    run('test', 'studio', success=False)
                reply = {'message': {'content': 'OK'}, 'done': False}
                run('test', 'native', success=False)
            else:
                print('SKIP loopback HTTP (curl not installed)')
        finally:
            http.shutdown()
            worker.join()

    for n, args in enumerate([
        ('ollama', 'demo', '--base', 'http://127.0.0.1@host.invalid:11434'),
        ('openai-local', 'demo', '--base', 'http://192.0.2.1:1234/v1'),
        ('openai-local', 'demo', '--base', base + '/v1?q=no'),
        ('openai', 'demo', '--base', 'https://host.invalid'),
        ('anthropic', 'demo', '--key-env', 'a-key-value'),
        ('gemini', '../bad/path'),
        ('openai-compatible', 'demo', '--base', 'https://host.invalid/v1'),
        ('openai-compatible', 'demo', '--base', 'http://host.invalid/v1', '--key-env', 'MY_KEY'),
        ('openai-compatible', 'demo', '--base', 'https://a:b@host.invalid/v1', '--key-env', 'MY_KEY'),
    ]):
        run('add', 'invalid' + str(n), *args, success=False)

    # Isolate the executable search path. Cloud tests cannot use the real curl.
    fake = root / 'curl'
    fake.write_text('#!' + sys.executable + '\n' + r'''
import json, os, sys
assert sys.argv[1] == '-q'
assert '--location' not in sys.argv and '--config' in sys.argv
assert os.environ['EXPECTED_SECRET'] not in ' '.join(sys.argv)
assert os.environ['EXPECTED_PROMPT'] not in ' '.join(sys.argv)
assert sys.argv[sys.argv.index('--url')+1] == os.environ['EXPECTED_URL']
lines = [line.split(' = ', 1) for line in sys.stdin.read().splitlines()]
headers = [json.loads(v) for k,v in lines if k == 'header']
assert os.environ['EXPECTED_HEADER'] in headers
if 'anthropic' in os.environ['EXPECTED_URL']:
    assert 'anthropic-version: 2026-10-21' in headers
data = json.loads(json.loads(dict(lines)['data-binary']))
assert data == json.loads(os.environ['EXPECTED_BODY'])
sys.stdout.write(os.environ['FAKE_REPLY'] + '200')
''')
    fake.chmod(0o700)
    chat = {'model': 'demo', 'stream': False, 'messages': [{'role': 'user', 'content': prompt}]}
    cases = [
        ('openai', 'OPENAI_API_KEY', 'https://api.openai.com/v1/responses',
         {'model': 'demo', 'input': prompt, 'store': False},
         {'status': 'completed', 'output': [{'type': 'reasoning'}, {'type': 'message',
          'content': [{'type': 'output_text', 'text': 'OK'}]}]}),
        ('anthropic', 'ANTHROPIC_API_KEY', 'https://api.anthropic.com/v1/messages',
         {**chat, 'max_tokens': 8192}, {'stop_reason': 'end_turn',
          'content': [{'type': 'thinking'}, {'type': 'text', 'text': 'OK'}]}),
        ('gemini', 'GEMINI_API_KEY',
         'https://generativelanguage.googleapis.com/v1beta/models/demo:generateContent',
         {'contents': [{'role': 'user', 'parts': [{'text': prompt}]}]},
         {'candidates': [{'finishReason': 'STOP', 'content': {'parts': [
          {'thought': True, 'text': 'ignore'}, {'text': 'OK'}]}}]}),
        ('openai-compatible', 'MY_KEY', 'https://host.invalid/v1/chat/completions', chat,
         {'choices': [{'finish_reason': 'stop', 'message': {'content': 'OK'}}]}),
    ]
    for n, (driver, key, url, data, response) in enumerate(cases):
        name = 'remote' + str(n)
        flags = ['--base', 'https://host.invalid/v1', '--key-env', key] if key == 'MY_KEY' else []
        run('add', name, driver, 'demo', *flags)
        header = 'x-goog-api-key: ' if driver == 'gemini' else 'Authorization: Bearer '
        options = dict(PATH=str(root), EXPECTED_URL=url, EXPECTED_HEADER=header + secret,
                       EXPECTED_BODY=json.dumps(data), EXPECTED_PROMPT=prompt,
                       EXPECTED_SECRET=secret, FAKE_REPLY=json.dumps(response))
        run('test', name, extra={**options, key: secret})
        run('test', name, success=False, extra={**options, key: ''})
        run('test', name, success=False, extra={**options, key: secret + '\ninvalid'})
        run('test', name, success=False, extra={**options, key: secret, 'FAKE_REPLY': 'not-json'})
        if driver == 'openai':
            bad = json.dumps({**response, 'status': 'incomplete'})
            run('test', name, success=False, extra={**options, key: secret, 'FAKE_REPLY': bad})
    assert not any(secret.encode() in p.read_bytes() for p in root.rglob('*') if p.is_file())
print('LLM transport: provider protocols, URL limits, error handling and key isolation passed.')
