import test from 'node:test';
import assert from 'node:assert/strict';
import { readEventStream } from '../src/services/sse.js';

test('SSE reader parses events split across chunks and CRLF boundaries', async () => {
  const chunks = [
    'event: snapshot\r\ndata: {"run',
    'Id":"abc"}\r\n\r\nevent: step\ndata: {"stepNumber":1}\n\n',
  ];
  const stream = new ReadableStream({
    pull(controller) {
      const chunk = chunks.shift();
      if (chunk === undefined) controller.close();
      else controller.enqueue(new TextEncoder().encode(chunk));
    },
  });
  const events = [];

  await readEventStream({ ok: true, status: 200, body: stream }, (name, data) => {
    events.push([name, JSON.parse(data)]);
  });

  assert.deepEqual(events, [
    ['snapshot', { runId: 'abc' }],
    ['step', { stepNumber: 1 }],
  ]);
});

test('SSE reader rejects unsuccessful responses', async () => {
  await assert.rejects(
    readEventStream({ ok: false, status: 401, body: null }, () => {}),
    /401/
  );
});
