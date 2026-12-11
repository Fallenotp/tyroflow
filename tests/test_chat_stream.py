"""The helper can show Claude's words while keeping chart changes in the final turn."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
url = 'http://127.0.0.1:4411'
mime = 'application/x-ndjson'
fixture = r'''
import json
from pathlib import Path
import sys
import time

message = sys.stdin.read().splitlines()[-1]
prefix = 'I added a step for packing the crates.'
paper = 'PAPER rules:\nKeep it on paper.\nEND PAPER'
chart = 'CHART: [{"op":"add_box","id":"pack_crates","name":"Pack crates","proof":"A volunteer counts the crates."}]'
result = {
    'type': 'result', 'is_error': False, 'result': prefix + '\n\n' + paper + '\n\n' + chart,
    'session_id': 'test-turn', 'usage': {'output_tokens': 42},
    'modelUsage': {'claude-example': {'outputTokens': 42}},
}
if message == 'Check unused stdin':
    assert sys.stdin.read() == ''
    result['result'] = 'The input is closed.'

def send(event):
    print(json.dumps(event), flush=True)

def text(delta, parent=None):
    send({'type': 'stream_event', 'parent_tool_use_id': parent,
          'event': {'delta': {'type': 'text_delta', 'text': delta}}})

if 'stream-json' in sys.argv and message != 'JSON from a shim':
    if message == 'Long wait':
        send({'type': 'stream_event','event': {'delta': {'type':'thinking_delta','thinking':'private'}}})
    time.sleep(.45)
    text('This came from a child agent.', 'child-tool')
    text(prefix + '\n\nPA')
    time.sleep(.5)
    text('PER rules:\nKeep it on paper.')
    time.sleep(.4)
    text('\nEND PAPER\n\n' + chart)
    if message in ('Draw a packing step', 'Stop before the result in the browser'):
        release = Path(__file__).with_name(message)
        deadline = time.monotonic() + 30
        while not release.exists() and time.monotonic() < deadline:
            time.sleep(.05)
    if message.startswith('Stop before the result'):
        sys.exit(1)
send(result)
'''


def chat(message, stream=False, timeout=10, **fields):
    headers = {'Content-Type': 'application/json'}
    if stream:
        headers['Accept'] = mime
    data = json.dumps(dict(message=message, **fields)).encode()
    return urlopen(Request(f'{url}/api/chat', data=data, headers=headers), timeout=timeout)


def run(folder):
    fake = folder / 'claude'
    fake.write_text(f'#!{sys.executable}\n' + fixture)
    fake.chmod(0o700)
    record = folder / 'record.ndjson'
    env = dict(os.environ, PORT='4411', HOST='127.0.0.1', CLAUDE_BIN=str(fake),
               LOG_FILE=str(record), BACKEND_LOG=str(folder / 'backend.ndjson'),
               UPDATE_URL=f'{url}/unused', TMPDIR=str(folder))
    with subprocess.Popen(['node', 'app/helper/server.mjs'], cwd=root, env=env,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) as helper:
        try:
            for line in helper.stdout:
                if f'Tyroflow on {url}' in line:
                    break
                assert 'could not listen' not in line, line
            assert helper.poll() is None

            with chat('Check unused stdin', timeout=3) as res:
                assert json.load(res)['text'] == 'The input is closed.'
            with chat('Legacy JSON') as res:
                assert res.headers.get_content_type() == 'application/json'
                assert json.load(res)['tokens']['out'] == 42
            with chat('JSON from a shim', stream=True) as res:
                assert res.headers.get_content_type() == mime, res.headers.get_content_type()
                shim = [json.loads(line) for line in res]
                assert len(shim) == 1 and shim[0]['answer']['by'] == 'claude-example'
            with chat('Long wait', stream=True) as res:
                events = [json.loads(line) for line in res]
                assert events[0] == {'type': 'activity'}, events
                assert 'private' not in str(events)
            with chat('Stop before the result', stream=True) as res:
                events = [json.loads(line) for line in res]
                assert all('child agent' not in e.get('text', '') for e in events)
                assert events[0]['type'] == 'text' and not events[-1]['answer']['ok']
            with chat('Use my connected tools', stream=True, connections=True) as res:
                assert res.headers.get_content_type() == 'application/json'
                assert json.load(res)['ok']
            print('PASS legacy JSON, final-only shim, broken stream, and connected tools')

            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(env=env)
                page = browser.new_page(viewport={'width': 1400, 'height': 850})
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                page.goto(url)
                def t(name):
                    return page.get_by_test_id(name)
                expect(t('chat-input')).to_be_enabled()
                def say(words):
                    t('chat-input').fill(words)
                    t('chat-send').click()
                draw = 'Draw a packing step'
                reply = 'I added a step for packing the crates.'
                say(draw)
                expect(t('wait-word')).to_be_visible()
                expect(t('streaming')).to_have_text(reply, timeout=20000)
                expect(t('wait-word')).to_have_count(0)
                expect(t('box-Pack crates')).to_have_count(0)
                expect(t('msg-ai')).to_have_count(0)
                expect(t('chat-send')).to_be_disabled()
                if os.environ.get('CHAT_STREAM_SCREENSHOT'):
                    page.screenshot(path=os.environ['CHAT_STREAM_SCREENSHOT'])
                (folder / draw).touch()
                expect(t('box-Pack crates')).to_have_count(1)
                expect(t('msg-ai')).to_have_text(reply)
                expect(t('streaming')).to_have_count(0)
                stop = 'Stop before the result in the browser'
                say(stop)
                expect(t('streaming')).to_have_text(reply, timeout=20000)
                (folder / stop).touch()
                expect(t('msg-problem')).to_contain_text('That did not go through.')
                expect(t('streaming')).to_have_count(0)
                expect(t('msg-ai')).to_have_count(1)
                expect(t('box-Pack crates')).to_have_count(1)
                browser.close()
                assert not errors, errors
            deadline = time.monotonic() + 3
            while time.monotonic() < deadline:
                rows = [json.loads(line) for line in record.read_text().splitlines()]
                if any(row.get('who') == 'problem' for row in rows):
                    break
                time.sleep(.05)
            assert sum(row['type'] == 'paper.set' for row in rows) == 1
            assert sum(row['type'] == 'chart.op' for row in rows) == 1
            assert sum(row.get('who') == 'ai' for row in rows) == 1
            print('PASS words arrive before chart changes, and an interrupted reply saves no changes')
        finally:
            helper.terminate()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='.chat-stream-', dir=root) as temp:
        run(Path(temp))
    print("2/2 passed")
