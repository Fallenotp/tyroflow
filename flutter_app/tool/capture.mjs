import { writeFile, mkdir } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';

const [target, out, ready, settle = "4500"] = process.argv.slice(2);
const settleMs = Number(settle);
if (!target || !out || !ready || !Number.isFinite(settleMs) || settleMs < 0) {
  throw new Error('Usage: node capture.mjs <app URL> <output folder> <ready selector> [settle milliseconds]');
}
await mkdir(out, { recursive: true });
const chrome = process.env.TYROFLOW_CHROME_CDP || 'http://127.0.0.1:4483';
for (const [name, width, height] of [['phone', 390, 844], ['tablet', 800, 1024], ['desktop', 1440, 900]]) {
  const tab = await fetch(chrome + '/json/new?about:blank', { method: 'PUT', signal: AbortSignal.timeout(30000) }).then(r => r.json());
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data);
    const resolve = pending.get(reply.id);
    if (resolve) resolve(reply);
  });
  async function send(method, params = {}) {
    const key = ++id;
    try {
      return await Promise.race([
        new Promise((resolve, reject) => {
          pending.set(key, (reply) => reply.error ? reject(new Error(JSON.stringify(reply.error))) : resolve(reply.result));
          ws.send(JSON.stringify({ id: key, method, params }));
        }),
        setTimeout(45000, undefined, { ref: false }).then(() => { throw new Error(method + ' timed out'); }),
      ]);
    } finally {
      pending.delete(key);
    }
  }
  try {
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.navigate', { url: target });
    const { result } = await send('Runtime.evaluate', {
      returnByValue: true,
      awaitPromise: true,
      expression: `new Promise((resolve) => {
        const started = performance.now();
        const timer = setInterval(async () => {
          if (document.querySelector(${JSON.stringify(ready)})) {
            clearInterval(timer);
            await document.fonts.ready;
            setTimeout(() => resolve(true), ${settleMs});
          } else if (performance.now() - started > 20000) {
            clearInterval(timer);
            resolve(false);
          }
        }, 100);
      })`,
    });
    if (!result.value) throw new Error('Screen did not render: ' + name);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(out + '/' + name + '.png', Buffer.from(shot.data, 'base64'));
    process.stdout.write(name + ' ' + width + '×' + height + '\n');
  } finally {
    ws.close();
    await fetch(chrome + '/json/close/' + tab.id);
  }
}
