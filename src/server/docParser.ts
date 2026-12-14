import JSZip from 'jszip';

export interface ParsedDocumentOutput {
  format: 'docx' | 'xlsx' | 'pptx' | 'text' | 'csv' | 'pdf' | 'image';
  extractedText: string;
  sectionCount: number;
  warnings: string[];
}

const MAX_ZIP_ENTRIES = 250;
const MAX_ENTRY_DECOMPRESSED_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_DECOMPRESSED_BYTES = 8 * 1024 * 1024;

function safeFromCodePoint(code: number): string {
  if (!Number.isInteger(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
    return '';
  }
  return String.fromCodePoint(code);
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => safeFromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => safeFromCodePoint(parseInt(hex, 16)));
}

async function loadBoundedZip(buffer: Buffer): Promise<{ zip: JSZip; budget: { totalBytes: number } }> {
  const zip = await JSZip.loadAsync(buffer);
  const entryCount = Object.keys(zip.files).length;
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive contains too many entries (${entryCount}; max ${MAX_ZIP_ENTRIES}).`);
  }
  return { zip, budget: { totalBytes: 0 } };
}

async function readSafeZipText(entry: JSZip.JSZipObject, budget: { totalBytes: number }): Promise<string> {
  const metaSize = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (typeof metaSize === 'number' && metaSize > MAX_ENTRY_DECOMPRESSED_BYTES) {
    throw new Error(`Archive entry "${entry.name}" exceeds maximum allowed uncompressed size.`);
  }
  const bytes = await entry.async('uint8array');
  if (bytes.byteLength > MAX_ENTRY_DECOMPRESSED_BYTES) {
    throw new Error(`Archive entry "${entry.name}" exceeds maximum allowed uncompressed size.`);
  }
  budget.totalBytes += bytes.byteLength;
  if (budget.totalBytes > MAX_TOTAL_DECOMPRESSED_BYTES) {
    throw new Error('Archive total extracted content exceeds maximum allowed safety budget.');
  }
  return Buffer.from(bytes).toString('utf8');
}

export function extractDocxTextFromXml(xml: string): string {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  for (const pXml of pMatches) {
    const runs = pXml.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) ?? [];
    const text = runs
      .map((r) => decodeXmlEntities(r.replace(/<w:t\b[^>]*>/, '').replace(/<\/w:t>$/, '')))
      .join('');
    const trimmed = text.trim();
    if (trimmed) paragraphs.push(trimmed);
  }
  if (paragraphs.length === 0) {
    const fallbackRuns = xml.match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) ?? [];
    return fallbackRuns
      .map((r) => decodeXmlEntities(r.replace(/<w:t\b[^>]*>/, '').replace(/<\/w:t>$/, '')))
      .join(' ')
      .trim();
  }
  return paragraphs.join('\n');
}

export function extractPptxSlideTextFromXml(xml: string): string {
  const paragraphs: string[] = [];
  const pMatches = xml.match(/<a:p\b[\s\S]*?<\/a:p>/g) ?? [];
  for (const pXml of pMatches) {
    const runs = pXml.match(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g) ?? [];
    const text = runs
      .map((r) => decodeXmlEntities(r.replace(/<a:t\b[^>]*>/, '').replace(/<\/a:t>$/, '')))
      .join(' ');
    const trimmed = text.trim();
    if (trimmed) paragraphs.push(trimmed);
  }
  return paragraphs.join('\n');
}

export function extractXlsxSharedStrings(xml: string): string[] {
  const result: string[] = [];
  const siMatches = xml.match(/<si\b[\s\S]*?<\/si>/g) ?? [];
  for (const si of siMatches) {
    const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) ?? [];
    const combined = tMatches
      .map((t) => decodeXmlEntities(t.replace(/<t\b[^>]*>/, '').replace(/<\/t>$/, '')))
      .join('');
    result.push(combined);
  }
  return result;
}

export function extractXlsxSheetRowsFromXml(xml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowMatches = xml.match(/<row\b[\s\S]*?<\/row>/g) ?? [];
  for (const rowXml of rowMatches) {
    const cells: string[] = [];
    const cellMatches = rowXml.match(/<c\b([^>]*)>([\s\S]*?)<\/c>/g) ?? [];
    for (const cellXml of cellMatches) {
      const attrMatch = cellXml.match(/<c\b([^>]*)>/);
      const attrs = attrMatch?.[1] ?? '';
      const typeMatch = attrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch?.[1] ?? '';
      if (cellType === 'inlineStr') {
        const inlineMatch = cellXml.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        cells.push(decodeXmlEntities(inlineMatch?.[1] ?? '').trim());
        continue;
      }
      const valMatch = cellXml.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
      const rawVal = valMatch?.[1] ?? '';
      if (cellType === 's') {
        const idx = Number(rawVal);
        cells.push((sharedStrings[idx] ?? rawVal).trim());
      } else {
        cells.push(decodeXmlEntities(rawVal).trim());
      }
    }
    if (cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }
  return rows;
}

export async function parseDocumentBuffer(input: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<ParsedDocumentOutput> {
  const lowerName = input.filename.toLowerCase();
  const warnings: string[] = [];

  if (
    lowerName.endsWith('.docx') ||
    input.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const { zip, budget } = await loadBoundedZip(input.buffer);
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) {
      throw new Error('Invalid DOCX archive: word/document.xml is missing.');
    }
    const xml = await readSafeZipText(docEntry, budget);
    const bodyText = extractDocxTextFromXml(xml);
    const headerFiles = Object.keys(zip.files).filter((k) => /^word\/(header|footer)\d+\.xml$/i.test(k));
    const extraParts: string[] = [];
    for (const hf of headerFiles.slice(0, 6)) {
      const entry = zip.file(hf);
      if (!entry) continue;
      const hx = await readSafeZipText(entry, budget);
      const ht = extractDocxTextFromXml(hx);
      if (ht) extraParts.push(ht);
    }
    const combined = [bodyText, ...extraParts].filter(Boolean).join('\n\n');
    return {
      format: 'docx',
      extractedText: combined || '(Empty Word document)',
      sectionCount: Math.max(1, combined.split('\n').length),
      warnings,
    };
  }

  if (
    lowerName.endsWith('.xlsx') ||
    input.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    const { zip, budget } = await loadBoundedZip(input.buffer);
    const sharedFile = zip.file('xl/sharedStrings.xml');
    const sharedStrings = sharedFile ? extractXlsxSharedStrings(await readSafeZipText(sharedFile, budget)) : [];
    const sheetPaths = Object.keys(zip.files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (sheetPaths.length === 0) {
      throw new Error('Invalid XLSX archive: no worksheets found.');
    }
    const markdownSections: string[] = [];
    for (const [idx, sPath] of sheetPaths.slice(0, 10).entries()) {
      const entry = zip.file(sPath);
      if (!entry) continue;
      const sXml = await readSafeZipText(entry, budget);
      const rows = extractXlsxSheetRowsFromXml(sXml, sharedStrings);
      if (rows.length === 0) continue;
      const lines = rows.slice(0, 200).map((r) => `| ${r.join(' | ')} |`);
      markdownSections.push(`### Sheet ${idx + 1}\n${lines.join('\n')}`);
      if (rows.length > 200) {
        warnings.push(`Sheet ${idx + 1} truncated to 200 rows.`);
      }
    }
    return {
      format: 'xlsx',
      extractedText: markdownSections.join('\n\n') || '(Empty Excel workbook)',
      sectionCount: sheetPaths.length,
      warnings,
    };
  }

  if (
    lowerName.endsWith('.pptx') ||
    input.mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    const { zip, budget } = await loadBoundedZip(input.buffer);
    const slidePaths = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (slidePaths.length === 0) {
      throw new Error('Invalid PPTX archive: no slides found.');
    }
    const slidesOut: string[] = [];
    for (const [idx, sPath] of slidePaths.slice(0, 40).entries()) {
      const entry = zip.file(sPath);
      if (!entry) continue;
      const sXml = await readSafeZipText(entry, budget);
      const slideText = extractPptxSlideTextFromXml(sXml);
      if (slideText) {
        slidesOut.push(`### Slide ${idx + 1}\n${slideText}`);
      }
    }
    return {
      format: 'pptx',
      extractedText: slidesOut.join('\n\n') || '(Empty PowerPoint presentation)',
      sectionCount: slidePaths.length,
      warnings,
    };
  }

  if (lowerName.endsWith('.csv') || input.mimeType === 'text/csv') {
    const text = input.buffer.toString('utf8');
    return {
      format: 'csv',
      extractedText: text,
      sectionCount: Math.max(1, text.split('\n').length),
      warnings,
    };
  }

  const text = input.buffer.toString('utf8');
  return {
    format: 'text',
    extractedText: text,
    sectionCount: Math.max(1, text.split('\n').length),
    warnings,
  };
}
