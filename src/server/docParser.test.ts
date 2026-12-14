import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  extractDocxTextFromXml,
  extractPptxSlideTextFromXml,
  extractXlsxSharedStrings,
  extractXlsxSheetRowsFromXml,
  parseDocumentBuffer,
} from './docParser';
import { cosineSimilarity } from './geminiFeatures';

test('extractDocxTextFromXml decodes entities and groups paragraphs', () => {
  const xml = `
    <w:document><w:body>
      <w:p><w:r><w:t>TRACENEST &amp; Co</w:t></w:r></w:p>
      <w:p><w:r><w:t>Model VG-9000</w:t></w:r></w:p>
    </w:body></w:document>
  `;
  const text = extractDocxTextFromXml(xml);
  assert.equal(text, 'TRACENEST & Co\nModel VG-9000');
});

test('extractPptxSlideTextFromXml extracts slide paragraphs accurately', () => {
  const xml = `
    <p:sld><p:cSld><p:spTree><p:sp><p:txBody>
      <a:p><a:r><a:t>Battery</a:t></a:r><a:r><a:t>Recall</a:t></a:r></a:p>
      <a:p><a:r><a:t>Lot 2026-A</a:t></a:r></a:p>
    </p:txBody></p:sp></p:spTree></p:cSld></p:sld>
  `;
  const text = extractPptxSlideTextFromXml(xml);
  assert.equal(text, 'Battery Recall\nLot 2026-A');
});

test('extractXlsxSharedStrings and extractXlsxSheetRowsFromXml parse spreadsheet tables', () => {
  const sharedXml = '<sst><si><t>Brand</t></si><si><t>VoltaGrid</t></si></sst>';
  const shared = extractXlsxSharedStrings(sharedXml);
  assert.deepEqual(shared, ['Brand', 'VoltaGrid']);

  const sheetXml = `
    <worksheet><sheetData>
      <row><c t="s"><v>0</v></c><c t="inlineStr"><t>Price</t></c></row>
      <row><c t="s"><v>1</v></c><c><v>199</v></c></row>
    </sheetData></worksheet>
  `;
  const rows = extractXlsxSheetRowsFromXml(sheetXml, shared);
  assert.deepEqual(rows, [
    ['Brand', 'Price'],
    ['VoltaGrid', '199'],
  ]);
});

test('parseDocumentBuffer extracts full DOCX archive contents cleanly', async () => {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    '<w:document><w:body><w:p><w:r><w:t>Safety Audit Passed</w:t></w:r></w:p></w:body></w:document>',
  );
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  const parsed = await parseDocumentBuffer({
    filename: 'audit.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer,
  });
  assert.equal(parsed.format, 'docx');
  assert.ok(parsed.extractedText.includes('Safety Audit Passed'));
});

test('cosineSimilarity handles aligned, orthogonal, and zero-length vectors', () => {
  assert.equal(Math.round(cosineSimilarity([1, 0, 0], [1, 0, 0]) * 1000) / 1000, 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
  assert.equal(cosineSimilarity([], []), 0);
});

test('extractDocxTextFromXml ignores out-of-range and surrogate numeric XML entities without crashing', () => {
  const xml = `
    <w:document><w:body>
      <w:p><w:r><w:t>Safe &#99999999; &#xD800; &#65; Text</w:t></w:r></w:p>
    </w:body></w:document>
  `;
  const text = extractDocxTextFromXml(xml);
  assert.equal(text, 'Safe   A Text');
});

test('parseDocumentBuffer rejects archives exceeding maximum ZIP entry count', async () => {
  const zip = new JSZip();
  for (let i = 0; i < 252; i += 1) {
    zip.file(`word/item-${i}.xml`, '<w:t>x</w:t>');
  }
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(
    () =>
      parseDocumentBuffer({
        filename: 'many-entries.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer,
      }),
    /too many entries/i,
  );
});

test('parseDocumentBuffer rejects archives exceeding decompressed entry size budget', async () => {
  const zip = new JSZip();
  const oversizedBody = 'A'.repeat(2 * 1024 * 1024 + 512);
  zip.file('word/document.xml', `<w:document><w:body><w:p><w:r><w:t>${oversizedBody}</w:t></w:r></w:p></w:body></w:document>`);
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  await assert.rejects(
    () =>
      parseDocumentBuffer({
        filename: 'zip-bomb.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer,
      }),
    /exceeds maximum allowed/i,
  );
});
