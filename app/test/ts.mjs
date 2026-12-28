// Lets node load the app's TypeScript the way the app's builder does: imports without ".ts".
import { registerHooks } from 'node:module';
registerHooks({ resolve(spec, ctx, next) {
  try { return next(spec, ctx); } catch (e) { if (!spec.startsWith('.')) throw e; return next(spec + '.ts', ctx); }
} });
// record.ts expects a browser. These stand-ins stop it looking for a helper or saving anywhere.
// shortcut: this takes fetch away in the test process; a test that needs the helper keeps its own copy (stand-in.mjs).
globalThis.window = { addEventListener() {} };
globalThis.document = { addEventListener() {} };
globalThis.__get = globalThis.fetch;
globalThis.fetch = undefined;
