import assert from 'node:assert/strict';
import { chatInput, credentialTransport, hideKey, serviceUrl } from '../app/helper/service-config.mjs';

assert(credentialTransport('https://models.example/v1', 'sample'));
assert(credentialTransport('http://localhost:4476/v1', 'sample'));
assert(credentialTransport('http://127.0.0.1:4476/v1', 'sample'));
assert(credentialTransport('http://[::1]:4476/v1', 'sample'));
assert(credentialTransport('http://models.example/v1', ''));
assert(!credentialTransport('http://models.example/v1', 'sample'));
assert.equal(serviceUrl('https://models.example/v1/'), 'https://models.example/v1');
assert.equal(hideKey('The transcript is ready.', 'sample'), 'The transcript is ready.');
assert.equal(hideKey('sample sample', 'sample'), '[hidden] [hidden]');
const input = chatInput({ message: 'Summarize the plan.', source: { text: 'Tea and cakes' },
  soul: 'Template heading', settings: { theme: 'light' }, model: 'example-model' });
assert.equal(input.message, 'Summarize the plan.');
assert.equal(input.source.text, 'Tea and cakes');
assert.equal(input.model, 'example-model');
assert.equal(Object.hasOwn(input, 'soul'), false);
assert.equal(Object.hasOwn(input, 'settings'), false);
console.log('PASS credential transport, scoped chat input and reply redaction');
