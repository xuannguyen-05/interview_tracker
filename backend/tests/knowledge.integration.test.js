import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

const TEST_JWT_SECRET = "test-secret-for-knowledge-tests";
process.env.JWT_SECRET = TEST_JWT_SECRET;

const {
  mockUserFindUnique,
  mockApplicationFindFirst,
  mockDocumentCreate,
  mockDocumentFindMany,
  mockDocumentFindFirst,
  mockDocumentUpdate,
  mockDocumentDelete,
  mockTransaction,
  mockQueryRaw,
  mockTxExecuteRaw,
  mockExtractPagesFromPdfBuffer,
  mockGenerateEmbedding,
  mockGenerateEmbeddings,
} = vi.hoisted(() => ({
  mockUserFindUnique: vi.fn(),
  mockApplicationFindFirst: vi.fn(),
  mockDocumentCreate: vi.fn(),
  mockDocumentFindMany: vi.fn(),
  mockDocumentFindFirst: vi.fn(),
  mockDocumentUpdate: vi.fn(),
  mockDocumentDelete: vi.fn(),
  mockTransaction: vi.fn(),
  mockQueryRaw: vi.fn(),
  mockTxExecuteRaw: vi.fn(),
  mockExtractPagesFromPdfBuffer: vi.fn(),
  mockGenerateEmbedding: vi.fn(),
  mockGenerateEmbeddings: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  default: {
    user: { findUnique: mockUserFindUnique },
    application: { findFirst: mockApplicationFindFirst },
    document: {
      create: mockDocumentCreate,
      findMany: mockDocumentFindMany,
      findFirst: mockDocumentFindFirst,
      update: mockDocumentUpdate,
      delete: mockDocumentDelete,
    },
    $queryRaw: mockQueryRaw,
    $transaction: mockTransaction,
  },
}));

vi.mock("../src/modules/knowledge/pdf.util.js", () => ({
  extractPagesFromPdfBuffer: mockExtractPagesFromPdfBuffer,
}));

vi.mock("../src/services/llm.service.js", () => ({
  EMBEDDING_DIMENSIONS: 768,
  generateEmbeddings: mockGenerateEmbeddings,
  generateEmbedding: mockGenerateEmbedding,
  generateChatResponse: vi.fn(),
  generateStructuredOutput: vi.fn(),
}));

import app from "../src/app.js";

function createAuthCookie(userId = 10) {
  const token = jwt.sign({ user_id: userId }, TEST_JWT_SECRET);
  return [`accessToken=${token}`];
}

describe("Knowledge Module Integration Tests (/api/knowledge)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.CLOUDINARY_CLOUD_NAME;
    mockUserFindUnique.mockResolvedValue({
      user_id: 10,
      email: "user10@test.com",
      full_name: "Test User",
      role: "USER",
    });
  });

  it("POST /api/knowledge/documents returns 400 when PDF file is missing", async () => {
    const res = await request(app)
      .post("/api/knowledge/documents")
      .set("Cookie", createAuthCookie(10))
      .field("title", "My CV");

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("DOCUMENT_FILE_REQUIRED");
  });

  it("POST /api/knowledge/documents blocks linking another user's application (IDOR)", async () => {
    mockApplicationFindFirst.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/knowledge/documents")
      .set("Cookie", createAuthCookie(10))
      .field("application_id", "999")
      .attach("file", Buffer.from("%PDF-1.4 mock"), {
        filename: "cv.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("APPLICATION_NOT_FOUND");
    expect(mockDocumentCreate).not.toHaveBeenCalled();
  });

  it("POST /api/knowledge/documents extracts, chunks, embeds, and saves READY document", async () => {
    mockExtractPagesFromPdfBuffer.mockResolvedValue({
      totalPages: 1,
      pages: [
        {
          pageNumber: 1,
          text: "Nguyen Pham Xuan - Backend Developer specializing in Node.js, PostgreSQL, and Prisma.",
        },
      ],
    });
    mockDocumentCreate.mockResolvedValue({ document_id: 42 });
    mockGenerateEmbeddings.mockResolvedValue({
      embeddings: [new Array(768).fill(0.01)],
      model: "gemini-embedding-001",
      dimensions: 768,
    });
    mockTxExecuteRaw.mockResolvedValue(1);
    mockDocumentUpdate.mockResolvedValue({
      document_id: 42,
      user_id: 10,
      application_id: null,
      title: "Backend CV",
      file_name: "cv.pdf",
      file_url: null,
      doc_type: "RESUME",
      status: "READY",
      chunk_count: 1,
      error_message: null,
      application: null,
    });
    mockTransaction.mockImplementation(async (callback) =>
      callback({
        $executeRaw: mockTxExecuteRaw,
        document: { update: mockDocumentUpdate },
      })
    );

    const res = await request(app)
      .post("/api/knowledge/documents")
      .set("Cookie", createAuthCookie(10))
      .field("title", "Backend CV")
      .field("doc_type", "RESUME")
      .field("application_id", "")
      .attach("file", Buffer.from("%PDF-1.4 mock"), {
        filename: "cv.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("READY");
    expect(res.body.data.chunk_count).toBe(1);
    expect(mockGenerateEmbeddings).toHaveBeenCalledWith({
      texts: [
        "Nguyen Pham Xuan - Backend Developer specializing in Node.js, PostgreSQL, and Prisma.",
      ],
      taskType: "RETRIEVAL_DOCUMENT",
    });
    expect(mockTxExecuteRaw).toHaveBeenCalledOnce();
  });

  it("POST /api/knowledge/documents marks Document FAILED if embedding fails", async () => {
    mockExtractPagesFromPdfBuffer.mockResolvedValue({
      totalPages: 1,
      pages: [{ pageNumber: 1, text: "Resume text content" }],
    });
    mockDocumentCreate.mockResolvedValue({ document_id: 55 });
    mockGenerateEmbeddings.mockRejectedValue(new Error("Gemini embedding failed"));
    mockDocumentUpdate.mockResolvedValue({ document_id: 55, status: "FAILED" });

    const res = await request(app)
      .post("/api/knowledge/documents")
      .set("Cookie", createAuthCookie(10))
      .attach("file", Buffer.from("%PDF-1.4 mock"), {
        filename: "cv.pdf",
        contentType: "application/pdf",
      });

    expect(res.status).toBe(500);
    expect(mockDocumentUpdate).toHaveBeenCalledWith({
      where: { document_id: 55 },
      data: {
        status: "FAILED",
        error_message: "Gemini embedding failed",
      },
    });
  });

  it("GET /api/knowledge/documents lists documents owned by the user", async () => {
    mockDocumentFindMany.mockResolvedValue([
      {
        document_id: 42,
        user_id: 10,
        application_id: 3,
        title: "Backend CV",
        file_name: "cv.pdf",
        file_url: null,
        doc_type: "RESUME",
        status: "READY",
        chunk_count: 4,
        error_message: null,
        application: {
          application_id: 3,
          company_name: "Shopee",
          position: "Backend Intern",
          is_deleted: false,
        },
      },
    ]);

    const res = await request(app)
      .get("/api/knowledge/documents")
      .set("Cookie", createAuthCookie(10));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].application).toEqual({
      application_id: 3,
      company_name: "Shopee",
      position: "Backend Intern",
    });
  });

  it("DELETE /api/knowledge/documents/:id deletes owned document", async () => {
    mockDocumentFindFirst.mockResolvedValue({
      document_id: 42,
      file_public_id: null,
    });
    mockDocumentDelete.mockResolvedValue({ document_id: 42 });

    const res = await request(app)
      .delete("/api/knowledge/documents/42")
      .set("Cookie", createAuthCookie(10));

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ deleted: true, document_id: 42 });
  });

  it("POST /api/knowledge/search embeds query and returns ranked matching chunks", async () => {
    mockGenerateEmbedding.mockResolvedValue({
      embedding: new Array(768).fill(0.02),
      model: "gemini-embedding-001",
      dimensions: 768,
    });
    mockQueryRaw.mockResolvedValue([
      {
        chunk_id: 7,
        document_id: 42,
        chunk_index: 0,
        content: "Designed PostgreSQL + pgvector RAG system",
        metadata: { page: 1, fileName: "cv.pdf" },
        document_title: "Backend CV",
        file_name: "cv.pdf",
        doc_type: "RESUME",
        application_id: null,
        similarity: 0.79,
      },
    ]);

    const res = await request(app)
      .post("/api/knowledge/search")
      .set("Cookie", createAuthCookie(10))
      .send({ query: "RAG pgvector experience", top_n: 3 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.chunks).toHaveLength(1);
    expect(res.body.data.chunks[0].chunk_id).toBe(7);
  });
});
