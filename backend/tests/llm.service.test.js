import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { mockGenerateContent, mockEmbedContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
  mockEmbedContent: vi.fn(),
}));

vi.mock("../src/config/gemini.js", () => ({
  default: {
    models: {
      generateContent: mockGenerateContent,
      embedContent: mockEmbedContent,
    },
  },
}));

import { z } from "zod";
import {
  EMBEDDING_DIMENSIONS,
  generateChatResponse,
  generateEmbedding,
  generateEmbeddings,
  generateStructuredOutput,
  normalizeEmbeddingVector,
} from "../src/services/llm.service.js";

describe("llm.service retry behavior", () => {
  const originalApiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    process.env.GEMINI_API_KEY = "test-gemini-key";
  });

  afterEach(() => {
    vi.useRealTimers();
    process.env.GEMINI_API_KEY = originalApiKey;
  });

  it("retries transient UND_ERR_CONNECT_TIMEOUT on generateChatResponse and succeeds on 2nd attempt", async () => {
    const connectTimeoutError = new TypeError("fetch failed");
    connectTimeoutError.cause = Object.assign(new Error("Connect Timeout Error"), {
      code: "UND_ERR_CONNECT_TIMEOUT",
    });

    mockGenerateContent
      .mockRejectedValueOnce(connectTimeoutError)
      .mockResolvedValueOnce({
        text: "  Xin chào bạn!  ",
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      });

    const promise = generateChatResponse({
      systemPrompt: "System",
      messages: [{ role: "USER", content: "Hi" }],
    });

    await vi.runAllTimersAsync();
    const result = await promise;

    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(result.text).toBe("Xin chào bạn!");
    expect(result.promptTokens).toBe(10);
    expect(result.completionTokens).toBe(5);
  });

  it("retries transient 503 error up to max attempts on generateStructuredOutput", async () => {
    const serviceUnavailable = Object.assign(new Error("Service Unavailable"), {
      status: 503,
    });

    mockGenerateContent
      .mockRejectedValueOnce(serviceUnavailable)
      .mockRejectedValueOnce(serviceUnavailable)
      .mockResolvedValueOnce({
        text: JSON.stringify({ company_name: "Shopee" }),
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8 },
      });

    const schema = z.object({ company_name: z.string() });
    const promise = generateStructuredOutput({
      systemPrompt: "Extract JSON",
      prompt: "Shopee Backend Intern job description",
      schema,
    });

    await vi.runAllTimersAsync();
    const result = await promise;

    expect(mockGenerateContent).toHaveBeenCalledTimes(3);
    expect(result.data).toEqual({ company_name: "Shopee" });
  });

  it("does not retry 429 rate-limit errors and surfaces AI_RATE_LIMITED", async () => {
    const rateLimitError = Object.assign(new Error("Quota exceeded"), {
      status: 429,
    });
    mockGenerateContent.mockRejectedValueOnce(rateLimitError);

    await expect(
      generateChatResponse({
        systemPrompt: "System",
        messages: [{ role: "USER", content: "Hi" }],
      })
    ).rejects.toMatchObject({
      statusCode: 429,
      code: "AI_RATE_LIMITED",
    });

    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
  });

  it("throws 503 AI_SERVICE_ERROR after exhausting all retry attempts", async () => {
    const connectTimeoutError = new TypeError("fetch failed");
    connectTimeoutError.cause = Object.assign(new Error("Connect Timeout Error"), {
      code: "UND_ERR_CONNECT_TIMEOUT",
    });

    mockGenerateContent.mockRejectedValue(connectTimeoutError);

    const promise = generateChatResponse({
      systemPrompt: "System",
      messages: [{ role: "USER", content: "Hi" }],
    });
    const assertion = expect(promise).rejects.toMatchObject({
      statusCode: 503,
      code: "AI_SERVICE_ERROR",
    });

    await vi.runAllTimersAsync();
    await assertion;

    expect(mockGenerateContent).toHaveBeenCalledTimes(3);
  });
});

describe("llm.service embedding helpers", () => {
  const originalApiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-gemini-key";
  });

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalApiKey;
  });

  it("L2-normalizes embedding vectors accurately", () => {
    const normalized = normalizeEmbeddingVector([3, 4]);
    expect(normalized[0]).toBeCloseTo(0.6, 5);
    expect(normalized[1]).toBeCloseTo(0.8, 5);
  });

  it("batches texts, preserves order, and L2-normalizes 768-dim vectors", async () => {
    const rawVecA = new Array(EMBEDDING_DIMENSIONS).fill(0);
    rawVecA[0] = 3;
    rawVecA[1] = 4;

    const rawVecB = new Array(EMBEDDING_DIMENSIONS).fill(0);
    rawVecB[0] = 0;
    rawVecB[1] = 5;

    mockEmbedContent
      .mockResolvedValueOnce({ embeddings: [{ values: rawVecA }] })
      .mockResolvedValueOnce({ embeddings: [{ values: rawVecB }] });

    const result = await generateEmbeddings({
      texts: ["Chunk A", "Chunk B"],
      taskType: "RETRIEVAL_DOCUMENT",
      batchSize: 1,
    });

    expect(mockEmbedContent).toHaveBeenCalledTimes(2);
    expect(mockEmbedContent).toHaveBeenNthCalledWith(1, {
      model: expect.any(String),
      contents: ["Chunk A"],
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType: "RETRIEVAL_DOCUMENT",
      },
    });
    expect(result.embeddings).toHaveLength(2);
    expect(result.embeddings[0][0]).toBeCloseTo(0.6, 5);
    expect(result.embeddings[0][1]).toBeCloseTo(0.8, 5);
    expect(result.embeddings[1][1]).toBeCloseTo(1, 5);
  });

  it("uses RETRIEVAL_QUERY by default for generateEmbedding", async () => {
    const rawVec = new Array(EMBEDDING_DIMENSIONS).fill(0);
    rawVec[0] = 2;

    mockEmbedContent.mockResolvedValueOnce({
      embeddings: [{ values: rawVec }],
    });

    const result = await generateEmbedding({ text: "Node.js experience" });

    expect(mockEmbedContent).toHaveBeenCalledWith({
      model: expect.any(String),
      contents: ["Node.js experience"],
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType: "RETRIEVAL_QUERY",
      },
    });
    expect(result.embedding[0]).toBeCloseTo(1, 5);
    expect(result.dimensions).toBe(EMBEDDING_DIMENSIONS);
  });
});
