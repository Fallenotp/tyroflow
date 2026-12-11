const fields = ['ms', 'errors', 'inputTokens', 'cacheWriteTokens', 'cacheReadTokens', 'outputTokens'];
const maxBytes = 512;

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/usage') return new Response(null, { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return new Response(null, { status: 415 });
    }

    let values;
    try {
      const reader = request.body?.getReader();
      if (!reader) return new Response(null, { status: 400 });
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let bytes = 0;
      let body = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxBytes) {
          await reader.cancel();
          return new Response(null, { status: 413 });
        }
        body += decoder.decode(value, { stream: true });
      }
      const report = JSON.parse(body + decoder.decode());
      if (!report || typeof report !== 'object' || Array.isArray(report) || Object.keys(report).length !== fields.length) {
        return new Response(null, { status: 400 });
      }
      values = fields.map((field) => report[field]);
      if (values.some((n) => !Number.isSafeInteger(n) || n < 0) || report.errors > 1) {
        return new Response(null, { status: 400 });
      }
    } catch {
      return new Response(null, { status: 400 });
    }

    try {
      const { success } = await env.USAGE_RATE_LIMITER.limit({ key: '/usage' });
      if (!success) return new Response(null, { status: 429 });
      await env.USAGE_DB.prepare(
        'INSERT INTO usage (ms, errors, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens) VALUES (?, ?, ?, ?, ?, ?)',
      ).bind(...values).run();
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};
