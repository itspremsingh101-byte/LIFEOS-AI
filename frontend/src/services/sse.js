export async function readEventStream(response, onEvent) {
  if (!response.ok || !response.body) {
    throw new Error(`Unable to open execution trace (${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchFrame = (frame) => {
    let eventName = 'message';
    let data = '';
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) data += `${line.slice(5).trimStart()}\n`;
    }
    if (data) onEvent(eventName, data.trimEnd());
  };

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() || '';
    for (const frame of frames) dispatchFrame(frame);
    if (done) break;
  }

  if (buffer.trim()) dispatchFrame(buffer);
}
