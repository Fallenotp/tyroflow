// One step to start Tyroflow on this computer. Plain Node, no packages.
// It builds the app the first time, turns on a private address for your phone and tablet if Tailscale is on this computer,
// starts the helper, and opens the app. Nothing about you is written into the code; your plans and passcode stay in the data folder.
import { spawnSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4317);
const SHARE_PORT = Number(process.env.SHARE_PORT || 8443);
const say = (t = '') => console.log(t);
const flags = process.argv.slice(2);

// 1) the app itself: built once, the first time
if (!existsSync(join(APP, 'dist', 'index.html'))) {
  say('First run: getting Tyroflow ready. This takes a few minutes and happens once.');
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  for (const args of [['install', '--no-audit', '--no-fund'], ['run', 'build']]) {
    const r = spawnSync(npm, args, { cwd: APP, stdio: 'inherit' });
    if (r.status !== 0) { say('\nCould not get Tyroflow ready. Check the internet connection and try again.'); process.exit(1); }
  }
}

// 2) a private address for your other devices, through your own Tailscale, if you have it
const tsNames = process.platform === 'win32'
  ? ['tailscale.exe', 'C:\\Program Files\\Tailscale\\tailscale.exe']
  : ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale', '/usr/local/bin/tailscale', '/opt/homebrew/bin/tailscale'];
const run = (bin, args) => { try { const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 15000 }); return r.status === 0 ? r.stdout : ''; } catch { return ''; } };
let address = '';
if (!flags.includes('--no-share') && !process.env.TAILSCALE_OFF) {
  for (const bin of process.env.TAILSCALE_BIN ? [process.env.TAILSCALE_BIN] : tsNames) {
    const out = run(bin, ['status', '--json']); if (!out) continue;
    try {
      const me = JSON.parse(out).Self || {}; const name = String(me.DNSName || '').replace(/\.$/, '');
      if (!name || me.Online === false) break;
      run(bin, ['serve', '--bg', '--https', String(SHARE_PORT), `http://127.0.0.1:${PORT}`]);
      address = `https://${name}:${SHARE_PORT}`;
    } catch {}
    break;
  }
}
if (address) process.env.PUBLIC_URL = address;
process.env.PORT = String(PORT);

// 2b) the voice, if it has been set up beside Tyroflow (voice/setup-voice.sh). It keeps running after this window closes.
const VOICE_HOME = process.env.VOICE_HOME || join(APP, '..', 'voice');
let voiceNote = '';
if (process.platform !== 'win32' && !process.env.VOICE_URL && existsSync(join(VOICE_HOME, '.venv')) && existsSync(join(VOICE_HOME, 'run-voice.sh'))) {
  try { spawn('sh', [join(VOICE_HOME, 'run-voice.sh')], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); voiceNote = 'Voice: starting. The first time it can take several minutes; until then your device\'s own voice is used.'; } catch {}
}

// 3) the helper (Node's own technical notes are kept out of the window: they mean nothing to the person starting it)
process.removeAllListeners('warning'); process.on('warning', () => {});
await import('./server.mjs');
const health = await fetch(`http://127.0.0.1:${PORT}/api/health`).then((r) => r.json()).catch(() => ({}));
say('');
say('  Tyroflow is running.');
say(`  On this computer:        http://127.0.0.1:${PORT}`);
if (address) {
  say(`  On your phone or tablet: ${address}`);
  say(`  Passcode for them:       ${health.code || '(shown in the chat settings)'}`);
  say('  (They must be signed in to the same Tailscale as this computer.)');
} else {
  say('  Phone and tablet: install Tailscale on this computer and on them, sign in, then start Tyroflow again.');
}
if (voiceNote) say(`  ${voiceNote}`);
if (health.latest) say(`\n  A newer Tyroflow is out (${health.latest}). You have ${health.version}.`);
say('\n  Leave this window open while you use Tyroflow. Close it to stop.');

// 4) open it
if (!flags.includes('--no-open') && !process.env.NO_OPEN) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [`http://127.0.0.1:${PORT}`]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', `http://127.0.0.1:${PORT}`]] : ['xdg-open', [`http://127.0.0.1:${PORT}`]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {}
}
