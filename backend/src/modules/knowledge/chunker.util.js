const DEFAULT_CHUNK_SIZE = 700;
const DEFAULT_CHUNK_OVERLAP = 120;
const DEFAULT_SEPARATORS = ["\n\n", "\n", ". ", "! ", "? ", "; ", ", ", " "];

/**
 * Clean extracted document text while keeping paragraph boundaries intact.
 * Removes null bytes (\u0000) because PostgreSQL UTF-8 text columns reject them.
 */
export function normalizeText(rawText) {
  if (!rawText) return "";

  return String(rawText)
    .replaceAll("\u0000", "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00A0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitIntoFitSegments(text, maxSize, separators) {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxSize) return [trimmed];

  const sepIndex = separators.findIndex((sep) => trimmed.includes(sep));
  if (sepIndex === -1) {
    // Hard slice fallback when a single token (e.g., long URL) exceeds maxSize
    const slices = [];
    for (let i = 0; i < trimmed.length; i += maxSize) {
      slices.push(trimmed.slice(i, i + maxSize));
    }
    return slices;
  }

  const sep = separators[sepIndex];
  const nextSeparators = separators.slice(sepIndex + 1);
  const punctuationSuffix = /^[.!?;,]\s$/.test(sep) ? sep.trim() : "";

  const rawParts = trimmed.split(sep);
  const segments = [];

  for (let i = 0; i < rawParts.length; i += 1) {
    let candidate = rawParts[i].trim();
    if (!candidate) continue;

    if (punctuationSuffix && i < rawParts.length - 1) {
      candidate += punctuationSuffix;
    }

    if (candidate.length <= maxSize) {
      segments.push(candidate);
    } else {
      segments.push(...splitIntoFitSegments(candidate, maxSize, nextSeparators));
    }
  }

  return segments;
}

function extractWordAlignedOverlap(chunkTextValue, overlapSize) {
  if (overlapSize <= 0 || chunkTextValue.length <= overlapSize) {
    return overlapSize > 0 ? chunkTextValue : "";
  }

  const rawTail = chunkTextValue.slice(-overlapSize);
  const firstBreak = rawTail.search(/[\s\n]/);
  if (firstBreak > 0 && firstBreak < rawTail.length - 1) {
    return rawTail.slice(firstBreak + 1).trim();
  }
  return rawTail.trim();
}

/**
 * Split raw text into overlapping chunks while respecting natural boundaries.
 */
export function chunkText(
  rawText,
  { chunkSize = DEFAULT_CHUNK_SIZE, chunkOverlap = DEFAULT_CHUNK_OVERLAP } = {}
) {
  if (chunkSize <= 0) {
    throw new Error("chunkSize must be greater than 0");
  }
  if (chunkOverlap < 0 || chunkOverlap >= chunkSize) {
    throw new Error("chunkOverlap must be >= 0 and less than chunkSize");
  }

  const cleaned = normalizeText(rawText);
  if (!cleaned) return [];

  const segments = splitIntoFitSegments(cleaned, chunkSize, DEFAULT_SEPARATORS);
  const chunks = [];
  let current = "";

  for (const segment of segments) {
    if (!current) {
      current = segment;
      continue;
    }

    const candidate = `${current} ${segment}`;
    if (candidate.length <= chunkSize) {
      current = candidate;
      continue;
    }

    chunks.push(current);

    const overlapPrefix = extractWordAlignedOverlap(current, chunkOverlap);
    if (overlapPrefix && overlapPrefix.length + 1 + segment.length <= chunkSize) {
      current = `${overlapPrefix} ${segment}`;
    } else {
      current = segment;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Chunk page-by-page PDF content and attach page citations to each chunk.
 */
export function chunkPdfPages(pages = [], options = {}) {
  const results = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const pageChunks = chunkText(page?.text || "", options);
    for (const content of pageChunks) {
      results.push({
        chunkIndex,
        content,
        metadata: {
          page: page.pageNumber,
        },
      });
      chunkIndex += 1;
    }
  }

  return results;
}
