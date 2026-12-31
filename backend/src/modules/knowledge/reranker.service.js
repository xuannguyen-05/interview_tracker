/**
 * Pluggable Reranker interface for Step 4 -> future Jina Reranker API integration.
 * Right now this preserves vector-similarity ranking and slices to `topN`.
 * When ready to enable Jina Reranker, plug the HTTP call inside this function
 * without modifying retrieval.service.js or ai.service.js callers.
 */
export async function rerankChunks({ query, chunks = [], topN = 4 } = {}) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return {
      chunks: [],
      reranked: false,
      provider: "similarity-passthrough",
    };
  }

  void query;

  const limit = Math.max(1, Number(topN) || 4);
  const sorted = [...chunks]
    .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))
    .slice(0, limit)
    .map((chunk) => ({
      ...chunk,
      rerankScore: null,
    }));

  return {
    chunks: sorted,
    reranked: false,
    provider: "similarity-passthrough",
  };
}
