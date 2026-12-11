// Send only an activity flag. Never forward thought content or tool arguments.
export function chatEvents(write) {
  let started = false;
  return (message) => {
    if (message?.type !== 'stream_event' || message.parent_tool_use_id) return;
    const { delta, content_block: block } = message.event ?? {};
    if (delta?.type === 'text_delta' && typeof delta.text === 'string' && delta.text) {
      started = true;
      write({ type: 'text', text: delta.text });
    } else if (!started && (block?.type === 'thinking' || block?.type === 'tool_use' || delta?.type === 'thinking_delta')) {
      started = true;
      write({ type: 'activity' });
    }
  };
}
