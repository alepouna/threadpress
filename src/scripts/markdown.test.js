import test from 'node:test';
import assert from 'node:assert/strict';
import { marked } from 'marked';

test('renders common Markdown formatting', () => {
  const html = marked.parse('Use **bold**, `code`, and:\n\n- one\n- two');
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /<ul>/);
});
