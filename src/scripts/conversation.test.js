import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationToMarkdown, parseConversation } from './conversation.js';

test('parses Unsloth messages JSONL', () => {
  const result = parseConversation('{"messages":[{"role":"user","content":"Hello"},{"role":"assistant","content":"Hi!"}]}');
  assert.deepEqual(result[0].messages, [
    { role: 'user', content: 'Hello', isTool: false },
    { role: 'assistant', content: 'Hi!', isTool: false },
  ]);
});

test('parses ShareGPT conversations', () => {
  const result = parseConversation('{"conversations":[{"from":"human","value":"Hello"},{"from":"gpt","value":"Hi!"}]}');
  assert.equal(result[0].messages[0].role, 'user');
  assert.equal(result[0].messages[1].role, 'assistant');
});

test('parses multiple JSONL records and chat templates', () => {
  const input = [
    JSON.stringify({ prompt: 'One?', response: 'One.' }),
    JSON.stringify({ text: '<|im_start|>user\nTwo?<|im_end|><|im_start|>assistant\nTwo.<|im_end|>' }),
  ].join('\n');
  const result = parseConversation(input);
  assert.equal(result.length, 2);
  assert.equal(result[1].messages[1].content, 'Two.');
});

test('reports the original line number for invalid JSONL', () => {
  assert.throws(() => parseConversation('{"role":"user","content":"Hello"}\n\nnot json'), /Line 3 is not valid JSON/);
});

test('groups JSONL message rows into one thread', () => {
  const input = '{"role":"user","content":"Hello"}\n{"role":"assistant","content":"Hi!"}';
  const result = parseConversation(input);
  assert.equal(result.length, 1);
  assert.equal(result[0].messages.length, 2);
});

test('exports markdown', () => {
  const markdown = conversationToMarkdown({ title: 'Test', messages: [{ role: 'user', content: 'Hello' }] });
  assert.match(markdown, /^# Test/);
  assert.match(markdown, /## User\n\nHello/);
});

test('exports document metadata above messages', () => {
  const markdown = conversationToMarkdown({
    title: 'Test',
    metadata: ['example-model'],
    messages: [{ role: 'user', content: 'Hello' }],
  });
  assert.match(markdown, /# Test\n\n\*example-model\*/);
  assert.doesNotMatch(markdown, /## User\n\n\*example-model\*/);
});

test('exports a tool-hidden remark when requested', () => {
  const markdown = conversationToMarkdown({
    title: 'Test',
    hiddenToolCount: 2,
    messages: [{ role: 'user', content: 'Hello' }],
  });
  assert.match(markdown, /2 tool calls hidden/);
});

test('exports the Threadpress credit footer', () => {
  const markdown = conversationToMarkdown({ title: 'Test', messages: [{ role: 'user', content: 'Hello' }] });
  assert.match(markdown, /github\.com\/alepouna\/threadpress/);
  assert.match(markdown, /Export your AI chats elegantly/);
  assert.doesNotMatch(markdown, /alepouna\.net/);
});

test('identifies tool messages and assistant tool calls', () => {
  const input = JSON.stringify({ messages: [
    { role: 'assistant', tool_calls: [{ function: { name: 'search', arguments: '{}' } }] },
    { role: 'tool', content: '{"result":"done"}' },
  ] });
  const result = parseConversation(input);
  assert.equal(result[0].messages[0].isTool, true);
  assert.match(result[0].messages[0].content, /search/);
  assert.equal(result[0].messages[1].isTool, true);
});

test('identifies structured tool content parts', () => {
  const input = JSON.stringify({ messages: [{
    role: 'assistant',
    content: [{ type: 'tool_use', name: 'lookup', input: { id: 42 } }],
  }] });
  const message = parseConversation(input)[0].messages[0];
  assert.equal(message.isTool, true);
  assert.match(message.content, /lookup/);
});

test('identifies serialized tool-call content', () => {
  const content = JSON.stringify([{ type: 'function', function: { name: 'web_search', arguments: '{}' } }]);
  const message = parseConversation(JSON.stringify({ messages: [{ role: 'assistant', content }] }))[0].messages[0];
  assert.equal(message.isTool, true);
});

test('extracts model and timestamp metadata', () => {
  const input = JSON.stringify({
    model: 'example-model',
    messages: [{ role: 'user', content: 'Hello', created_at: '2026-07-20T12:00:00Z' }],
  });
  const conversation = parseConversation(input)[0];
  assert.equal(conversation.model, 'example-model');
  assert.equal(conversation.messages[0].timestamp, '2026-07-20T12:00:00Z');
});
