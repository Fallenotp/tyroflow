import { constants as fs } from 'node:fs';
import { lstat, mkdir, mkdtemp, open, readdir, rename, rm } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

async function directory(path, create, recursive = false) {
  if (create) await mkdir(path, { recursive, mode: 0o700 }).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  if (!(await lstat(path)).isDirectory()) throw new Error('Expected a real directory');
}

async function parent(root, file, create = false) {
  const parts = relative(resolve(root), resolve(file)).split(sep);
  if (!parts[0] || parts[0] === '..' || isAbsolute(parts.join(sep))) throw new Error('Outside the allowed folder');
  let here = resolve(root);
  await directory(here, create, true);
  for (const part of parts.slice(0, -1)) {
    here = join(here, part);
    await directory(here, create);
  }
}

const noFollow = (fs.O_NOFOLLOW || 0) | (fs.O_NONBLOCK || 0);
async function regular(file, flags) {
  const entry = await lstat(file).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  if (entry && (!entry.isFile() || entry.nlink !== 1)) throw new Error('Expected a regular file');
  const handle = await open(file, flags | noFollow, 0o600);
  const st = await handle.stat().catch(async (e) => { await handle.close(); throw e; });
  if (st.isFile() && st.nlink === 1) return handle;
  await handle.close();
  throw new Error('Expected a regular file');
}

export async function readOwn(root, file, { encoding = 'utf8', limit, privateFile = false } = {}) {
  await parent(root, file);
  const handle = await regular(file, fs.O_RDONLY);
  try {
    if (privateFile && process.platform !== 'win32') await handle.chmod(0o600);
    if (!limit) return await handle.readFile({ encoding });
    const buffer = Buffer.alloc(limit);
    const { bytesRead } = await handle.read(buffer, 0, limit, 0);
    return buffer.toString(encoding, 0, bytesRead);
  } finally { await handle.close(); }
}

export async function appendOwn(root, file, text) {
  await parent(root, file, true);
  const handle = await regular(file, fs.O_WRONLY | fs.O_APPEND | fs.O_CREAT);
  try { await handle.appendFile(text); } finally { await handle.close(); }
}

export async function cutOwn(root, file, bytes) {
  await parent(root, file); const handle = await regular(file, fs.O_RDWR);
  try { await handle.truncate(bytes); } finally { await handle.close(); }
}

// Comes back when the file is really on the disk, and, the first time, its name in the folder too. No file yet: nothing to wait for.
const inFolder = new Set();
export async function settleOwn(root, file) {
  let handle; try { await parent(root, file); handle = await regular(file, fs.O_RDWR); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
  try { await handle.sync(); } finally { await handle.close(); }
  if (inFolder.has(file) || process.platform === 'win32') return;
  const folder = await open(dirname(file), fs.O_RDONLY); try { await folder.sync(); } finally { await folder.close(); } inFolder.add(file);
}

export async function writeOwn(root, file, text) {
  await parent(root, file, true);
  const entry = await lstat(file).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  if (entry && (!entry.isFile() || entry.nlink !== 1)) throw new Error('Expected a regular file');
  const temp = await mkdtemp(join(dirname(file), '.tyroflow-'));
  try {
    const pending = join(temp, 'pending');
    const handle = await open(pending, 'wx', 0o600);
    try { await handle.writeFile(text); } finally { await handle.close(); }
    await rename(pending, file);
  } finally { await rm(temp, { recursive: true, force: true }); }
}

export async function listOwn(root, dir, options) {
  if (resolve(root) !== resolve(dir)) await parent(root, join(dir, 'entry'));
  else await directory(resolve(root));
  return readdir(dir, options);
}
