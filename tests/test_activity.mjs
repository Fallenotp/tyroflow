import assert from 'node:assert/strict';
import { chatEvents } from '../app/helper/chat-events.mjs';
const thinking = {delta:{type:'thinking_delta',thinking:'private'}};
const use = {content_block:{type:'tool_use'}};
const text = {delta:{type:'text_delta',text:'Hello'}};
function run(...events) {
  const received = [];
  const take = chatEvents(event => received.push(event));
  for (const event of events) take({type:'stream_event',event});
  return received;
}
assert.deepEqual(run(text,thinking,use), [{type:'text',text:'Hello'}]);
for (const first of [thinking,use,{content_block:{type:'thinking'}}]) {
  assert.deepEqual(run(first,thinking,use,text), [{type:'activity'},{type:'text',text:'Hello'}]);
}
const take = chatEvents(() => assert.fail('nested event escaped'));
take({type:'stream_event',parent_tool_use_id:'child',event:thinking});
console.log('PASS early activity once, no thought content, no late or nested signals');
