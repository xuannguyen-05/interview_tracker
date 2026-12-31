import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockGetDocumentProxy, mockExtractText, mockDestroy } = vi.hoisted(() => ({
  mockGetDocumentProxy: vi.fn(),
  mockExtractText: vi.fn(),
  mockDestroy: vi.fn(),
}));

vi.mock("unpdf", () => ({
  getDocumentProxy: mockGetDocumentProxy,
  extractText: mockExtractText,
}));

import {
  chunkPdfPages,
  chunkText,
  normalizeText,
} from "../src/modules/knowledge/chunker.util.js";
import { extractPagesFromPdfBuffer } from "../src/modules/knowledge/pdf.util.js";

describe("chunker.util", () => {
  it("normalizes null bytes, CRLF, and excessive whitespace", () => {
    const dirty = "Hello\u0000\r\n\r\n\r\nWorld   from\t\tNode.js \n";
    expect(normalizeText(dirty)).toBe("Hello\n\nWorld from Node.js");
  });

  it("returns a single chunk when text fits within chunkSize", () => {
    const shortCv = "Nguyen Pham Xuan - Backend Developer (Node.js, PostgreSQL)";
    const chunks = chunkText(shortCv, { chunkSize: 700, chunkOverlap: 120 });

    expect(chunks).toEqual([shortCv]);
  });

  it("splits long text into bounded chunks with word-aligned overlap", () => {
    const resumeText = [
      "SUMMARY: Backend Engineer experienced in Node.js, Express, Prisma, and PostgreSQL optimization.",
      "EXPERIENCE: Built Interview Tracker with Kanban workflow, Socket.IO real-time updates, and JWT authentication.",
      "AI FEATURES: Implemented Career Assistant using Gemini LLM, Zod structured output, and multi-turn conversation memory.",
      "DATABASE: Designed relational schemas, handled soft deletes, and tuned SQL queries using indexes and transactions.",
      "TESTING: Authored unit and integration test suites in Vitest and Supertest with mocked Prisma layers.",
    ].join("\n\n");

    const chunks = chunkText(resumeText, { chunkSize: 180, chunkOverlap: 40 });

    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(180);
    }

    // Verify overlap carries meaningful context between adjacent chunks
    const firstChunkTailWords = chunks[0].split(" ").slice(-2).join(" ");
    expect(chunks[1]).toContain(firstChunkTailWords);
  });

  it("attaches sequential chunkIndex and page metadata across PDF pages", () => {
    const pages = [
      {
        pageNumber: 1,
        text: "Page 1: Education and Technical Skills in Node.js and React.",
      },
      {
        pageNumber: 2,
        text: "Page 2: Built scalable microservices and RAG semantic search pipeline.",
      },
    ];

    const chunked = chunkPdfPages(pages, { chunkSize: 120, chunkOverlap: 20 });

    expect(chunked).toEqual([
      {
        chunkIndex: 0,
        content: "Page 1: Education and Technical Skills in Node.js and React.",
        metadata: { page: 1 },
      },
      {
        chunkIndex: 1,
        content: "Page 2: Built scalable microservices and RAG semantic search pipeline.",
        metadata: { page: 2 },
      },
    ]);
  });
});

describe("pdf.util", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDestroy.mockResolvedValue(undefined);
    mockGetDocumentProxy.mockResolvedValue({
      loadingTask: { destroy: mockDestroy },
    });
  });

  it("rejects empty or invalid buffers with 400 INVALID_PDF_FILE", async () => {
    await expect(extractPagesFromPdfBuffer(Buffer.alloc(0))).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_PDF_FILE",
    });
  });

  it("rejects scanned/empty PDFs with 400 PDF_EMPTY_TEXT", async () => {
    mockExtractText.mockResolvedValue({
      totalPages: 2,
      text: ["   ", "\u0000\n"],
    });

    await expect(
      extractPagesFromPdfBuffer(Buffer.from("%PDF-1.4 fake"))
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "PDF_EMPTY_TEXT",
    });
    expect(mockDestroy).toHaveBeenCalledOnce();
  });

  it("extracts cleaned non-empty pages with 1-based page numbers", async () => {
    mockExtractText.mockResolvedValue({
      totalPages: 3,
      text: ["First page\u0000", "   ", "Third page content"],
    });

    const result = await extractPagesFromPdfBuffer(Buffer.from("%PDF-1.4 fake"));

    expect(result).toEqual({
      totalPages: 3,
      pages: [
        { pageNumber: 1, text: "First page" },
        { pageNumber: 3, text: "Third page content" },
      ],
    });
    expect(mockDestroy).toHaveBeenCalledOnce();
  });
});
