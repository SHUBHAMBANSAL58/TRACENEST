export interface DocumentChunk {
  id: string;
  index: number;
  title: string;
  text: string;
  charCount: number;
  score?: number;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'your',
  'what',
  'which',
  'when',
  'where',
  'about',
  'have',
  'has',
  'are',
  'was',
  'were',
  'will',
  'shall',
  'must',
  'can',
  'not',
  'all',
  'any',
  'key',
  'list',
  'provide',
  'summarize',
]);

function formatChunkId(index: number): string {
  return `chunk-${String(index + 1).padStart(2, '0')}`;
}

function detectSectionTitle(block: string, fallbackIndex: number): string {
  const firstLine = block.split('\n').find((l) => l.trim().length > 0)?.trim() || '';
  const headingMatch = firstLine.match(/^#{1,4}\s+(.+)$/);
  if (headingMatch) return headingMatch[1].slice(0, 90);
  const sheetMatch = firstLine.match(/^(Sheet:\s+.+|Slide\s+\d+.*)$/i);
  if (sheetMatch) return sheetMatch[1].slice(0, 90);
  return `Section ${fallbackIndex + 1}`;
}

/**
 * Deterministically splits extracted document text (Markdown, spreadsheets, specs)
 * into bounded overlapping chunks with stable `[chunk-NN]` identifiers for local RAG retrieval.
 */
export function chunkDocumentText(
  text: string,
  options?: {
    maxChunkChars?: number;
    overlapChars?: number;
  },
): DocumentChunk[] {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const maxChunkChars = Math.max(400, options?.maxChunkChars ?? 1800);
  const overlapChars = Math.min(Math.floor(maxChunkChars / 3), Math.max(0, options?.overlapChars ?? 180));

  // Split first on structural section headers / sheet breaks, then paragraphs
  const structuralBlocks = normalized
    .split(/\n(?=#{1,4}\s+|Sheet:\s+|Slide\s+\d+[:\s])/i)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: DocumentChunk[] = [];

  for (const block of structuralBlocks) {
    const sectionTitle = detectSectionTitle(block, chunks.length);
    if (block.length <= maxChunkChars) {
      chunks.push({
        id: formatChunkId(chunks.length),
        index: chunks.length,
        title: sectionTitle,
        text: block,
        charCount: block.length,
      });
      continue;
    }

    const paragraphs = block.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    let buffer = '';

    const flushBuffer = () => {
      const trimmed = buffer.trim();
      if (!trimmed) return;
      chunks.push({
        id: formatChunkId(chunks.length),
        index: chunks.length,
        title: sectionTitle,
        text: trimmed,
        charCount: trimmed.length,
      });
    };

    for (const para of paragraphs) {
      if (para.length > maxChunkChars) {
        if (buffer.trim()) {
          flushBuffer();
          buffer = '';
        }
        let cursor = 0;
        while (cursor < para.length) {
          const slice = para.slice(cursor, cursor + maxChunkChars).trim();
          if (slice) {
            chunks.push({
              id: formatChunkId(chunks.length),
              index: chunks.length,
              title: sectionTitle,
              text: slice,
              charCount: slice.length,
            });
          }
          if (cursor + maxChunkChars >= para.length) break;
          cursor += Math.max(200, maxChunkChars - overlapChars);
        }
        continue;
      }

      const candidate = buffer ? `${buffer}\n\n${para}` : para;
      if (candidate.length <= maxChunkChars) {
        buffer = candidate;
      } else {
        flushBuffer();
        const tailOverlap =
          overlapChars > 0 && buffer.length > overlapChars
            ? buffer.slice(-overlapChars).trim()
            : '';
        buffer = tailOverlap ? `${tailOverlap}\n\n${para}` : para;
        if (buffer.length > maxChunkChars) {
          buffer = para;
        }
      }
    }

    flushBuffer();
  }

  return chunks;
}

function tokenizeQuery(query: string): string[] {
  const tokens = (query || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  return Array.from(new Set(tokens));
}

/**
 * Ranks chunks against the operator question using deterministic lexical term frequency,
 * title boost, phrase match bonus, and structural table signals.
 */
export function retrieveRelevantChunks(
  chunks: DocumentChunk[],
  query: string,
  maxChunks = 8,
): DocumentChunk[] {
  if (chunks.length === 0) return [];
  const cap = Math.max(1, maxChunks);
  if (chunks.length <= cap) {
    return chunks.map((c) => ({ ...c, score: 1 }));
  }

  const terms = tokenizeQuery(query);
  const normalizedQuery = (query || '').trim().toLowerCase();
  const wantsTables = /\b(table|sheet|part|bom|price|cost|spec|compliance|risk|gap|metric)\b/i.test(
    query || '',
  );

  const scored = chunks.map((chunk) => {
    const lowerText = chunk.text.toLowerCase();
    const lowerTitle = chunk.title.toLowerCase();

    let score = 0;
    let uniqueTermHits = 0;

    for (const term of terms) {
      let termHits = 0;
      let pos = lowerText.indexOf(term);
      while (pos !== -1 && termHits < 12) {
        termHits += 1;
        pos = lowerText.indexOf(term, pos + term.length);
      }
      if (termHits > 0) {
        uniqueTermHits += 1;
        score += 1 + Math.log1p(termHits);
      }
      if (lowerTitle.includes(term)) {
        score += 2.4;
      }
    }

    if (terms.length > 0) {
      score += (uniqueTermHits / terms.length) * 3.0;
    }

    if (normalizedQuery.length >= 6 && lowerText.includes(normalizedQuery)) {
      score += 4.5;
    }

    if (wantsTables && /\|.+\|/.test(chunk.text)) {
      score += 1.25;
    }

    // Small preference for opening context when tie-breaking
    if (chunk.index === 0) {
      score += 0.35;
    }

    return {
      ...chunk,
      score: Number(score.toFixed(4)),
    };
  });

  const selected = [...scored]
    .sort((a, b) => {
      const diff = (b.score ?? 0) - (a.score ?? 0);
      return diff !== 0 ? diff : a.index - b.index;
    })
    .slice(0, cap);

  // Present selected passages in natural reading order for cleaner LLM reasoning
  return selected.sort((a, b) => a.index - b.index);
}

export function formatChunksForPrompt(chunks: DocumentChunk[]): string {
  return chunks
    .map((chunk) => `[${chunk.id}] ${chunk.title}\n${chunk.text}`)
    .join('\n\n---\n\n');
}
