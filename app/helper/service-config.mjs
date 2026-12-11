export function serviceUrl(value) {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Invalid service address');
  }
  return url.href.replace(/\/+$/, '');
}

export function credentialTransport(address, key) {
  if (!key) return true;
  const url = new URL(address);
  return url.protocol === 'https:' || (
    url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  );
}

export function hideKey(text, key) {
  return key ? text.replaceAll(key, '[hidden]') : text;
}

export function chatInput({ message, source, context, history, image, bare, plan, step, memory, model }) {
  return { message, source, context, history, image, bare, plan, step, memory, model };
}
