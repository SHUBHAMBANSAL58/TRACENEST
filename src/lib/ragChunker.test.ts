import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkDocumentText,
  formatChunksForPrompt,
  retrieveRelevantChunks,
} from './ragChunker';

test('chunkDocumentText splits structured headings and enforces bounded chunk length', () => {
  const doc = [
    '# Executive Overview',
    'AeraHome AP-400 purifier compliance dossier covering EU CRA and BIS thermal limits.',
    '',
    '# Part List & Thermal Limits',
    '| Part | Limit |',
    '| --- | --- |',
    '| NTC-10K | 105C |',
    '',
    '# Detailed Clause Notes',
    'Long compliance clause body '.repeat(60),
  ].join('\n');

  const chunks = chunkDocumentText(doc, { maxChunkChars: 450, overlapChars: 60 });
  assert.ok(chunks.length >= 4);
  assert.equal(chunks[0].id, 'chunk-01');
  assert.ok(chunks.every((c) => c.charCount <= 450));
});

test('retrieveRelevantChunks ranks sections matching operator query and formats citation headers', () => {
  const sections = [
    '# Marketing Cover\nBrand brochure copy and retail packaging dimensions.',
    '# Logistics Shipping\nPallet weight 140kg and warehouse dock hours.',
    '# Lithium Cell UN38.3 Thermal Test\nOvercharge fault cutoff measured at 340ms for VG-10K-SLIM battery pack.',
    '# Warranty Terms\nStandard 24 month consumer warranty conditions.',
    '# Regional Distributors\nList of domestic service centers.',
  ].join('\n\n');

  const chunks = chunkDocumentText(sections, { maxChunkChars: 400, overlapChars: 40 });
  const top = retrieveRelevantChunks(chunks, 'What was the UN38.3 thermal fault cutoff for VG-10K-SLIM?', 2);

  assert.equal(top.length, 2);
  assert.ok(top.some((c) => c.text.includes('340ms') && c.title.includes('UN38.3')));
  const promptText = formatChunksForPrompt(top);
  assert.ok(promptText.includes('[chunk-'));
});
