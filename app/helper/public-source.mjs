import { lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

const nonPublic = new BlockList();
for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) nonPublic.addSubnet(address, bits, 'ipv4');
for (const [address, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) nonPublic.addSubnet(address, bits, 'ipv6');
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function publicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !nonPublic.check(address, 'ipv4');
  return family === 6 && globalV6.check(address, 'ipv6') && !nonPublic.check(address, 'ipv6');
}

const allowLocal = process.env.SOURCES_ALLOW_LOCAL === '1';
const notPublic = () => new Error('not a public web address');
const lookupPublic = (host, options, callback) => lookup(host, options, (error, address, family) => {
  if (error) return callback(error);
  const addresses = Array.isArray(address) ? address.map((result) => result.address) : [address];
  if (!addresses.length || addresses.some((ip) => !publicAddress(ip))) return callback(notPublic());
  callback(null, address, family);
});

export async function publicPage(url, wantsQuote) {
  const signal = AbortSignal.timeout(12000);
  let next = new URL(url);
  for (let hop = 0; hop <= 5; hop++) {
    const host = next.hostname.replace(/^\[|\]$/g, '');
    if (!['http:', 'https:'].includes(next.protocol) || next.username || next.password ||
        (!allowLocal && (isIP(host) ? !publicAddress(host) : /(^|\.)(localhost|local|internal)\.?$/i.test(host)))) throw notPublic();
    const transport = next.protocol === 'https:' ? https : http;
    const res = await new Promise((resolve, reject) => {
      const request = transport.get(next, { signal, agent: false, autoSelectFamily: true, lookup: allowLocal ? lookup : lookupPublic,
        headers: { 'user-agent': 'Mozilla/5.0 (Tyroflow source check)', accept: 'text/html,*/*' } }, resolve);
      request.on('error', reject);
    });
    const status = res.statusCode;
    if (status >= 300 && status < 400 && res.headers.location) {
      res.destroy();
      next = new URL(res.headers.location, next);
      continue;
    }
    if (status < 200 || status >= 300 || !wantsQuote) { res.destroy(); return { status, text: '' }; }
    const limit = 3 * 1024 * 1024;
    let size = 0;
    const chunks = [];
    for await (const chunk of res) {
      const part = chunk.subarray(0, limit - size);
      chunks.push(part); size += part.length;
      if (size >= limit) break;
    }
    return { status, text: Buffer.concat(chunks).toString('utf8') };
  }
  throw new Error('too many redirects');
}
