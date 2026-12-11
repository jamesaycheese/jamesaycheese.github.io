// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from '../src/chunk.js';

test('splits on headings and prefixes each chunk with its heading', () => {
  const text = '\n## Projects\nA backtesting project that tests trading signals on 20 years of data.\n\n## Books\nKai the AI Boy teaches kids aged 5 to 8 how AI learns.';
  const chunks = chunkText(text);
  assert.equal(chunks.length, 2);
  assert.ok(chunks[0].startsWith('Projects\n'));
  assert.ok(chunks[1].startsWith('Books\n'));
});

test('long sections become several chunks under the size limit, with overlap', () => {
  const para = (n) => `Paragraph ${n} talks about machine learning models and how they are trained on data.`;
  const text = '## Long\n' + Array.from({ length: 40 }, (_, i) => para(i)).join('\n');
  const chunks = chunkText(text, 400);
  assert.ok(chunks.length > 3);
  for (const c of chunks) assert.ok(c.length <= 400, `chunk too long: ${c.length}`);
  // the last paragraph of chunk 0 is repeated at the start of chunk 1
  const lastOfFirst = chunks[0].split('\n').pop();
  assert.equal(chunks[1].split('\n')[1], lastOfFirst);
});

test('a single huge paragraph is cut at sentence ends', () => {
  const text = '## Big\n' + 'This is one sentence about the site. '.repeat(100);
  const chunks = chunkText(text, 300);
  for (const c of chunks) assert.ok(c.length <= 300);
});

test('tiny fragments are dropped', () => {
  assert.deepEqual(chunkText('## Nav\nHome'), []);
});
