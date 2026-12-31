import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockQueryRaw, mockGenerateEmbedding } = vi.hoisted(() => ({
  mockQueryRaw: vi.fn(),
  mockGenerateEmbedding: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  default: {
    $queryRaw: mockQueryRaw,
  },
}));

vi.mock("../src/services/llm.service.js", () => ({
  generateEmbedding: mockGenerateEmbedding,
}));

import { retrieveRelevantChunks } from "../src/modules/knowledge/retrieval.service.js";
import { rerankChunks } from "../src/modules/knowledge/reranker.service.js";

describe("retrieval.service & reranker.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGenerateEmbedding.mockResolvedValue({
      embedding: new Array(768).fill(0.01),
      model: "gemini-embedding-001",
      dimensions: 768,
    });
  });

  it("rejects blank search queries with 400 INVALID_SEARCH_QUERY", async () => {
    await expect(
      retrieveRelevantChunks({ userId: 10, query: "   " })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_SEARCH_QUERY",
    });
    expect(mockGenerateEmbedding).not.toHaveBeenCalled();
  });

  it("embeds query with RETRIEVAL_QUERY, filters below minSimilarity, and applies topN", async () => {
    mockQueryRaw.mockResolvedValue([
      {
        chunk_id: 1,
        document_id: 5,
        chunk_index: 0,
        content: "Built REST APIs with Node.js, Express, and PostgreSQL",
        metadata: { page: 1, fileName: "cv.pdf" },
        document_title: "Backend CV",
        file_name: "cv.pdf",
        doc_type: "RESUME",
        application_id: null,
        similarity: 0.8421,
      },
      {
        chunk_id: 2,
        document_id: 5,
        chunk_index: 1,
        content: "Implemented JWT Auth and Socket.IO notifications",
        metadata: { page: 1, fileName: "cv.pdf" },
        document_title: "Backend CV",
        file_name: "cv.pdf",
        doc_type: "RESUME",
        application_id: null,
        similarity: 0.615,
      },
      {
        chunk_id: 3,
        document_id: 5,
        chunk_index: 2,
        content: "Hobbies: football and reading",
        metadata: { page: 2, fileName: "cv.pdf" },
        document_title: "Backend CV",
        file_name: "cv.pdf",
        doc_type: "RESUME",
        application_id: null,
        similarity: 0.18,
      },
    ]);

    const result = await retrieveRelevantChunks({
      userId: 10,
      query: "Kinh nghiệm Node.js và PostgreSQL của tôi là gì?",
      topN: 4,
      minSimilarity: 0.3,
    });

    expect(mockGenerateEmbedding).toHaveBeenCalledWith({
      text: "Kinh nghiệm Node.js và PostgreSQL của tôi là gì?",
      taskType: "RETRIEVAL_QUERY",
    });
    expect(mockQueryRaw).toHaveBeenCalledOnce();
    expect(result.totalCandidates).toBe(2);
    expect(result.reranked).toBe(false);
    expect(result.rerankerProvider).toBe("similarity-passthrough");
    expect(result.chunks).toHaveLength(2);
    expect(result.chunks[0]).toMatchObject({
      chunk_id: 1,
      similarity: 0.8421,
      rerankScore: null,
    });
  });

  it("rerankChunks sorts by similarity descending and respects topN cap", async () => {
    const out = await rerankChunks({
      query: "anything",
      chunks: [
        { chunk_id: 1, similarity: 0.45 },
        { chunk_id: 2, similarity: 0.91 },
        { chunk_id: 3, similarity: 0.72 },
      ],
      topN: 2,
    });

    expect(out.chunks.map((c) => c.chunk_id)).toEqual([2, 3]);
    expect(out.reranked).toBe(false);
  });
});
