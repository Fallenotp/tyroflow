"""Run against this checkout with disposable data and fake providers."""
import base64
from contextlib import contextmanager
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import threading
import time
import unittest


ROOT = Path(__file__).resolve().parents[1]
PORT = 4460
FAKE_KEY = 'fixture-key-for-testing'
PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR9sAAAAASUVORK5CYII='


@contextmanager
def helper(work, **options):
    env = dict(os.environ, PORT=str(PORT), HOST='127.0.0.1', PUBLIC_URL='',
               LOG_FILE=str(work / 'data' / 'record.ndjson'), CHAT_CWD=str(work),
               TMPDIR=str(work), HOME=str(work), USERPROFILE=str(work),
               UPDATE_URL='http://127.0.0.1:4469/', VOICE_URL='', VOICE_HOME=str(work / 'no-voice'),
               NOTEBOOK_BIN=str(work / 'notebook'), CODEX_BIN=str(work / 'codex'),
               CLAUDE_BIN=str(work / 'claude'), TREAT_ALL_AS_REMOTE='', SOURCES_ALLOW_LOCAL='',
               SEED_SWITCHES='')
    env.update(options)
    process = subprocess.Popen(['node', 'app/helper/server.mjs'], cwd=ROOT, env=env,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(300):
            try:
                request('GET', '/api/health', port=int(env['PORT']))
                break
            except OSError:
                if process.poll() is not None:
                    raise RuntimeError(f'helper exited with {process.returncode}')
                time.sleep(.03)
        else:
            raise RuntimeError('helper did not start')
        yield
    finally:
        process.terminate()
        process.wait(timeout=5)


def request(method, url, value=None, headers=None, port=PORT):
    c = http.client.HTTPConnection('127.0.0.1', port, timeout=8)
    try:
        c.request(method, url, None if value is None else json.dumps(value),
                  dict({'Content-Type': 'application/json'}, **(headers or {})))
        reply = c.getresponse()
        data = reply.read().decode()
        if reply.getheader('content-type') == 'application/json':
            data = json.loads(data)
        return reply.status, data, reply.headers
    finally:
        c.close()


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        self.server.received = self.headers.get('Authorization')
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b'<!doctype html><title>Local test fixture</title>')

    def do_POST(self):
        self.server.authorization = self.headers.get('Authorization')
        self.server.received = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.send_response(self.server.status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        result = {'error': {'message': FAKE_KEY}} if self.server.status != 200 else {
            'choices': [{'message': {'content': self.server.answer(self.server.received)}}]}
        self.wfile.write(json.dumps(result).encode())


@contextmanager
def provider(port):
    with ThreadingHTTPServer(('127.0.0.1', port), Provider) as server:
        server.status = 200
        server.answer = lambda _: 'A normal answer.'
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


class SecurityBoundaries(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory(prefix='secreview-', dir=ROOT.parent)
        self.addCleanup(folder.cleanup)
        self.work = Path(folder.name)
        self.data = self.work / 'data'
        self.data.mkdir()

    def test_browser_requests_are_bound_to_configured_origin(self):
        good = f'http://127.0.0.1:{PORT}'
        with helper(self.work):
            self.assertEqual(request('GET', '/api/health', headers={'Host': 'unrelated.invalid'})[0], 403)
            self.assertEqual(request('GET', '/api/health', headers={'Origin': 'null'})[0], 403)
            self.assertEqual(request('POST', '/api/log', {'type': 'note.add'},
                                     {'Origin': 'http://127.0.0.1:4461'})[0], 403)
            self.assertEqual(request('GET', '/api/log/count')[1]['count'], 0)
            self.assertEqual(request('POST', '/api/log', {'type': 'note.add'}, {'Origin': good})[0], 200)

    def test_direct_device_lock_uses_socket_address(self):
        with helper(self.work, TREAT_ALL_AS_REMOTE='1'):
            code = (self.data / 'passcode.txt').read_text().strip()
            self.assertEqual(request('GET', '/api/log')[0], 401)
            for _ in range(8):
                request('GET', '/api/log', headers={'X-Tyroflow-Code': 'wrong'})
            self.assertEqual(request('GET', '/api/log', headers={
                'X-Tyroflow-Code': code, 'X-Forwarded-For': '192.0.2.12'})[0], 429)

    def test_forwarded_requests_require_pairing_and_scope_the_lock(self):
        origin = 'https://tyroflow.example.invalid:4463'
        with helper(self.work, PUBLIC_URL=origin):
            code = (self.data / 'passcode.txt').read_text().strip()
            forwarded = {'Origin': origin, 'X-Forwarded-Host': 'tyroflow.example.invalid:4463',
                         'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '192.0.2.12'}
            self.assertEqual(request('GET', '/api/log', headers=forwarded)[0], 401)
            status, body, response = request('POST', '/api/passcode/login', {'code': code}, forwarded)
            self.assertEqual((status, body), (200, {'ok': True}))
            cookie = response['Set-Cookie']
            self.assertIn('HttpOnly', cookie)
            self.assertIn('SameSite=Strict', cookie)
            self.assertIn('Secure', cookie)
            self.assertNotIn(code, cookie)
            authenticated = {**forwarded, 'Cookie': cookie.split(';')[0]}
            self.assertEqual(request('GET', '/api/log', headers=authenticated)[0], 200)
            self.assertEqual(request('GET', '/api/passcode', headers=authenticated)[0], 403)
            self.assertEqual(request('GET', '/api/folders', headers=authenticated)[0], 403)
            notebook = {'plan': 'plant', 'notebook': 'fixture-id'}
            self.assertEqual(request('POST', '/api/notebook/config', notebook, authenticated)[0], 403)
            for _ in range(8):
                request('POST', '/api/passcode/login', {'code': 'wrong'}, {**forwarded, 'X-Forwarded-For': '192.0.2.13'})
            self.assertEqual(request('POST', '/api/passcode/login', {'code': code}, {**forwarded, 'X-Forwarded-For': '192.0.2.13'})[0], 429)
            self.assertEqual(request('GET', '/api/log', headers=authenticated)[0], 200)
            self.assertEqual(request('POST', '/api/passcode/new')[0], 200)
            self.assertEqual(request('GET', '/api/log', headers=authenticated)[0], 401)

    def test_passcode_is_private_and_health_can_be_shared(self):
        path = self.data / 'passcode.txt'
        path.write_text('abcd-efgh-jkmn\n')
        path.chmod(0o644)
        with helper(self.work):
            self.assertNotIn('code', request('GET', '/api/health')[1])
            self.assertEqual(request('GET', '/api/passcode')[1]['code'], 'abcd-efgh-jkmn')
            if os.name != 'nt':
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_folder_context_uses_only_regular_readme_files(self):
        project = self.work / 'project'
        project.mkdir()
        (project / 'README.md').write_text('About this project')
        separate = self.work / 'separate.md'
        separate.write_text('Separate fixture')
        with helper(self.work):
            self.assertEqual(request('POST', '/api/folder/read', {'path': str(project)})[1]['readme'], 'About this project')
            (project / 'README.md').unlink()
            (project / 'README.md').symlink_to(separate)
            self.assertEqual(request('POST', '/api/folder/read', {'path': str(project)})[1]['readme'], '')

    def test_record_does_not_follow_a_file_alias(self):
        separate = self.work / 'separate.ndjson'
        separate.write_text('{"type":"fixture"}\n')
        (self.data / 'record.ndjson').symlink_to(separate)
        with helper(self.work):
            self.assertNotIn('fixture', request('GET', '/api/log')[1])
            self.assertGreaterEqual(request('POST', '/api/log', {'type': 'note.add'})[0], 400)
            self.assertEqual(separate.read_text(), '{"type":"fixture"}\n')

    def test_chart_paths_preserve_existing_charts(self):
        with helper(self.work):
            chart = {'plan': 'test-chart', 'doc': {'nodes': [], 'edges': []}}
            self.assertTrue(request('POST', '/api/chart', chart)[1]['ok'])
            file = self.data / 'plans' / 'test-chart.workflow.json'
            before = file.read_bytes()
            self.assertFalse(request('POST', '/api/chart', {**chart, 'plan': 'test chart', 'doc': {}})[1]['ok'])
            self.assertEqual(file.read_bytes(), before)
            separate = self.work / 'separate.json'
            separate.write_text('{}')
            (self.data / 'plans' / 'alias.workflow.json').symlink_to(separate)
            self.assertFalse(request('POST', '/api/chart', {**chart, 'plan': 'alias'})[1]['ok'])
            self.assertEqual(separate.read_text(), '{}')

    def test_provider_context_has_no_system_role_and_errors_stay_private(self):
        config = {'kind': 'openai', 'baseUrl': 'http://127.0.0.1:4462/v1', 'model': 'test', 'key': FAKE_KEY}
        with provider(4462) as fake, helper(self.work):
            payload = {'message': 'Make a simple plan', 'provider': config,
                       'context': 'Fixture project context',
                       'history': [{'role': 'system', 'content': 'Fixture role'},
                                   {'role': 'assistant', 'content': 'Earlier reply'}]}
            _, saved, response = request('POST', '/api/credentials', {
                'kind': 'provider', 'address': config['baseUrl'], 'key': FAKE_KEY})
            self.assertEqual(saved, {'ok': True})
            headers = {'Cookie': response['Set-Cookie'].split(';')[0]}
            self.assertTrue(request('POST', '/api/chat', payload, headers)[1]['ok'])
            self.assertEqual(fake.authorization, f'Bearer {FAKE_KEY}')
            messages = fake.received['messages']
            self.assertEqual(sum(m['role'] == 'system' for m in messages), 1)
            self.assertNotIn('Fixture project context', messages[0]['content'])
            self.assertIn('Fixture project context', messages[-1]['content'])
            fake.status = 403
            self.assertNotIn(FAKE_KEY, json.dumps(request('POST', '/api/chat', payload, headers)[1]))
            self.assertNotIn(FAKE_KEY, (self.data / 'backend.ndjson').read_text())
            if os.name != 'nt':
                file = next((self.data / 'credentials').glob('*/provider.json'))
                self.assertEqual(file.stat().st_mode & 0o777, 0o600)

    def test_voice_key_stays_at_the_selected_service(self):
        with provider(4462) as original, provider(4464) as other, helper(self.work):
            status, body, _ = request('POST', '/api/voice', {'url': 'http://127.0.0.1:4462', 'key': FAKE_KEY})
            self.assertEqual(status, 200)
            self.assertNotIn(FAKE_KEY, json.dumps(body))
            self.assertEqual(original.received, f'Bearer {FAKE_KEY}')
            self.assertEqual(request('POST', '/api/voice', {'url': 'http://127.0.0.1:4464'})[0], 200)
            self.assertIsNone(other.received)

    def test_voice_environment_key_is_not_persisted_with_preferences(self):
        address = 'http://127.0.0.1:4462'
        with provider(4462) as fake, helper(self.work, VOICE_URL=address, VOICE_KEY=FAKE_KEY):
            self.assertEqual(request('POST', '/api/voice', {'speed': 1.25})[1]['speed'], 1.25)
            self.assertEqual(fake.received, f'Bearer {FAKE_KEY}')
            self.assertNotIn(FAKE_KEY, (self.data / 'voice.json').read_text())

    def test_notebook_results_are_chat_history(self):
        report = 'Notebook report on basil\n\nA fixture report about growing basil in a container.'
        with provider(4462) as fake, helper(self.work):
            received = []

            def answer(body):
                received.append(body['messages'])
                return 'Use a pot that drains well.'

            fake.answer = answer
            result = request('POST', '/api/chat', {
                'message': 'What is the practical next step?',
                'history': [{'role': 'assistant', 'content': report}],
                'provider': {'kind': 'openai', 'baseUrl': 'http://127.0.0.1:4462/v1',
                             'model': 'test'},
            })[1]
            self.assertTrue(result['ok'])
            self.assertNotIn(report, received[0][0]['content'])
            self.assertIn({'role': 'assistant', 'content': report}, received[0])

    def test_browser_refusal_pairing_and_key_migration(self):
        from playwright.sync_api import expect, sync_playwright

        with provider(4461), helper(self.work, TREAT_ALL_AS_REMOTE='1'), sync_playwright() as p:
            browser = p.chromium.launch(args=['--no-proxy-server'], timeout=55000)
            context = browser.new_context()
            context.set_default_timeout(20000)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            app = f'http://127.0.0.1:{PORT}'
            page.goto('http://127.0.0.1:4461', wait_until='domcontentloaded')
            with page.expect_event('requestfailed', predicate=lambda call: call.url == f'{app}/api/health'):
                self.assertFalse(page.evaluate('(url) => fetch(url, {signal: AbortSignal.timeout(5000)}).then(() => true, () => false)', f'{app}/api/health'))
            page.goto(app, wait_until='domcontentloaded')
            code = (self.data / 'passcode.txt').read_text().strip()
            page.get_by_test_id('lock-code').fill(code)
            page.get_by_role('button', name='Unlock').click()
            # the app's own security policy refuses the eval that wait_for_function falls back to while it waits
            expect(page.get_by_test_id('chat-input')).to_be_enabled(timeout=30000)
            self.assertIsNone(page.evaluate("localStorage.getItem('tyroflow.code')"))
            self.assertTrue(next(c for c in context.cookies() if c['name'] == 'tyroflow_session')['httpOnly'])
            page.evaluate("(key) => localStorage.setItem('tyroflow.other', JSON.stringify({baseUrl: 'http://127.0.0.1:4461/v1', model: 'test', key}))", FAKE_KEY)
            page.reload()
            for _ in range(300):
                if page.evaluate("() => !JSON.parse(localStorage.getItem('tyroflow.other')).key"):
                    break
                page.wait_for_timeout(100)
            else:
                self.fail('the key was not moved out of the browser')
            page.get_by_test_id('chat-set-btn').click()
            page.get_by_test_id('set-who').select_option('other')
            self.assertEqual(page.get_by_test_id('other-key').input_value(), '')
            self.assertNotIn('tyroflow_settings', page.evaluate('document.cookie'))
            if os.environ.get('SECREVIEW_SCREENSHOT'):
                page.screenshot(path=os.environ['SECREVIEW_SCREENSHOT'])
            page.get_by_test_id('settings-close').click()
            page.get_by_test_id('chat-input').fill('Draw a simple chart')
            page.get_by_test_id('chat-send').click()
            page.get_by_text('A normal answer.', exact=True).wait_for()
            self.assertEqual(errors, [])
            browser.close()

    def test_claude_picture_is_data_and_tool_policy_is_fixed(self):
        capture = self.work / 'call.json'
        cli = self.work / 'claude'
        cli.write_text('#!/usr/bin/env node\n' + f'''
const fs = require('node:fs');
const args = process.argv.slice(2);
const input = args[1]?.startsWith('--') ? fs.readFileSync(0, 'utf8') : '';
fs.writeFileSync({json.dumps(str(capture))}, JSON.stringify({{args, input}}));
console.log(JSON.stringify({{type:'result', result:'Done'}}));
''')
        cli.chmod(0o700)
        with helper(self.work):
            payload = {'message': 'Draw a chart', 'settings': 'user', 'connections': True,
                       'sessionId': 'earlier-session', 'image': 'data:image/png;base64,' + PNG}
            self.assertTrue(request('POST', '/api/chat', payload)[1]['ok'])
            sent = json.loads(capture.read_text())
            args = sent['args']
            self.assertEqual(args[args.index('--tools') + 1], '')
            self.assertIn('--strict-mcp-config', args)
            self.assertIn('--no-session-persistence', args)
            self.assertNotIn('--resume', args)
            self.assertNotIn('user', args)
            content = json.loads(sent['input'])['message']['content']
            self.assertEqual(base64.b64decode(content[1]['source']['data']), base64.b64decode(PNG))

    def test_imported_material_cannot_supply_a_personal_memory_quote(self):
        with helper(self.work):
            quote = 'Basil grows well in a sunny container.'
            request('POST', '/api/log', {'type': 'chat.msg', 'who': 'you', 'generated': True, 'text': quote})
            memory = {'about': 'person', 'line': 'Grows basil', 'quote': quote}
            self.assertFalse(request('POST', '/api/memory/save', memory)[1]['ok'])
            request('POST', '/api/log', {'type': 'chat.msg', 'who': 'you', 'text': quote})
            self.assertTrue(request('POST', '/api/memory/save', memory)[1]['saved'])

    def test_review_process_has_no_shell_or_user_connections(self):
        fixture = ROOT / 'tests' / 'fake_codex.sh'
        with helper(self.work, CODEX_BIN=str(fixture), FAKE_FIXTURE_DIR=str(self.work)):
            result = request('POST', '/api/review', {'kind': 'final', 'cards': 'A plan with a flour order.',
                                                      'provider': {'kind': 'tool', 'tool': 'codex'}})[1]
            self.assertTrue(result['ok'])
            sent = (self.work / 'fake_codex_args.txt').read_text().splitlines()
            for flag in ('--ignore-user-config', 'read-only', 'features.shell_tool=false', 'features.hooks=false', 'features.apps=false'):
                self.assertIn(flag, sent)
            self.assertIn('-', sent)
            self.assertIn('A plan with a flour order.', '\n'.join(sent))

    def test_source_checker_refuses_private_addresses_at_connection_and_redirect(self):
        subprocess.run(['node', '--input-type=module', '-e', '''
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { publicAddress, publicPage } from './app/helper/public-source.mjs';

assert.equal(publicAddress('127.0.0.1'), false);
assert.equal(publicAddress('::1'), false);
assert.equal(publicAddress('::ffff:127.0.0.1'), false);
assert.equal(publicAddress('100.64.0.1'), false);
assert.equal(publicAddress('1.1.1.1'), true);

const fixture = 'http://source.example.invalid/';
let requests = 0;
http.get = (_url, options, _ready) => {
  requests++;
  const request = new EventEmitter();
  options.lookup('localhost', { family: 4 }, (error) => request.emit('error', error));
  return request;
};
await assert.rejects(publicPage(fixture, false), /not a public web address/);

http.get = (_url, _options, ready) => {
  requests++;
  queueMicrotask(() => ready({ statusCode: 302, headers: { location: 'http://127.0.0.1:4469/' }, destroy() {} }));
  return new EventEmitter();
};
await assert.rejects(publicPage(fixture, false), /not a public web address/);
assert.equal(requests, 2);
'''], cwd=ROOT, env=dict(os.environ, SOURCES_ALLOW_LOCAL=''), check=True, timeout=10)


if __name__ == '__main__':
    result = unittest.main(verbosity=2, exit=False).result
    print(f'{result.testsRun - len(result.failures) - len(result.errors)}/{result.testsRun} passed')
    raise SystemExit(0 if result.wasSuccessful() else 1)
