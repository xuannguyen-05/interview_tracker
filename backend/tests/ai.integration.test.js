import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

const TEST_JWT_SECRET = "test-secret-for-ai-integration-tests";
process.env.JWT_SECRET = TEST_JWT_SECRET;

const {
  mockUserFindUnique,
  mockApplicationFindFirst,
  mockConversationCreate,
  mockConversationFindMany,
  mockConversationFindFirst,
  mockConversationUpdate,
  mockConversationDelete,
  mockMessageFindMany,
  mockTransaction,
  mockGenerateChatResponse,
  mockGenerateStructuredOutput,
} = vi.hoisted(() => ({
  mockUserFindUnique: vi.fn(),
  mockApplicationFindFirst: vi.fn(),
  mockConversationCreate: vi.fn(),
  mockConversationFindMany: vi.fn(),
  mockConversationFindFirst: vi.fn(),
  mockConversationUpdate: vi.fn(),
  mockConversationDelete: vi.fn(),
  mockMessageFindMany: vi.fn(),
  mockTransaction: vi.fn(),
  mockGenerateChatResponse: vi.fn(),
  mockGenerateStructuredOutput: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  default: {
    user: { findUnique: mockUserFindUnique },
    application: { findFirst: mockApplicationFindFirst },
    conversation: {
      create: mockConversationCreate,
      findMany: mockConversationFindMany,
      findFirst: mockConversationFindFirst,
      update: mockConversationUpdate,
      delete: mockConversationDelete,
    },
    message: { findMany: mockMessageFindMany },
    $transaction: mockTransaction,
  },
}));

vi.mock("../src/services/llm.service.js", () => ({
  generateChatResponse: mockGenerateChatResponse,
  generateStructuredOutput: mockGenerateStructuredOutput,
}));

import app from "../src/app.js";

function createAuthCookie(userId = 10) {
  const token = jwt.sign({ user_id: userId }, TEST_JWT_SECRET);
  return [`accessToken=${token}`];
}

describe("AI Module Integration Tests (/api/ai)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindUnique.mockResolvedValue({
      user_id: 10,
      full_name: "Test User",
      email: "test@example.com",
      role: "USER",
    });
  });

  it("returns 401 when unauthenticated", async () => {
    const res = await request(app).get("/api/ai/conversations");
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("NO_TOKEN");
  });

  it("POST /api/ai/conversations blocks linking another user's application (IDOR)", async () => {
    mockApplicationFindFirst.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/ai/conversations")
      .set("Cookie", createAuthCookie(10))
      .send({ application_id: 999 });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe("APPLICATION_NOT_FOUND");
    expect(mockConversationCreate).not.toHaveBeenCalled();
  });

  it("POST /api/ai/conversations creates conversation when valid", async () => {
    mockConversationCreate.mockResolvedValue({
      conversation_id: 1,
      user_id: 10,
      application_id: null,
      title: "New Chat",
      application: null,
    });

    const res = await request(app)
      .post("/api/ai/conversations")
      .set("Cookie", createAuthCookie(10))
      .send({});

    expect(res.status).toBe(201);
    expect(res.body.data.conversation_id).toBe(1);
  });

  it("POST /api/ai/conversations/:id/messages calls LLM with chronological history and saves pair atomically", async () => {
    mockConversationFindFirst.mockResolvedValue({
      conversation_id: 1,
      user_id: 10,
      title: "New Chat",
      application: {
        application_id: 5,
        company_name: "Shopee",
        position: "Backend Intern",
        status: "INTERVIEW",
        apply_date: new Date("2026-12-01"),
        notes: "Focus on Node.js",
        job_description: "Build APIs with Node.js and PostgreSQL",
        is_deleted: false,
      },
    });

    // Latest messages returned desc, service reverses to chronological order
    mockMessageFindMany.mockResolvedValue([
      { role: "ASSISTANT", content: "Prior AI reply" },
      { role: "USER", content: "Prior user message" },
    ]);

    mockGenerateChatResponse.mockResolvedValue({
      text: "Here is your interview plan.",
      model: "gemini-3.5-flash-lite",
      promptTokens: 120,
      completionTokens: 45,
    });

    const mockTxMessageCreate = vi
      .fn()
      .mockResolvedValueOnce({ message_id: 11, role: "USER", content: "What should I review?" })
      .mockResolvedValueOnce({
        message_id: 12,
        role: "ASSISTANT",
        content: "Here is your interview plan.",
        model: "gemini-3.5-flash-lite",
        prompt_tokens: 120,
        completion_tokens: 45,
      });
    const mockTxConversationUpdate = vi.fn().mockResolvedValue({
      conversation_id: 1,
      title: "New Chat",
      application_id: 5,
      updated_at: new Date(),
    });

    mockTransaction.mockImplementation(async (callback) =>
      callback({
        message: { create: mockTxMessageCreate },
        conversation: { update: mockTxConversationUpdate },
      })
    );

    const res = await request(app)
      .post("/api/ai/conversations/1/messages")
      .set("Cookie", createAuthCookie(10))
      .send({ content: "What should I review?" });

    expect(res.status).toBe(201);
    expect(res.body.data.assistantMessage.content).toBe("Here is your interview plan.");

    // Verify chronological reversal + new user message appended
    expect(mockGenerateChatResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [
          { role: "USER", content: "Prior user message" },
          { role: "ASSISTANT", content: "Prior AI reply" },
          { role: "USER", content: "What should I review?" },
        ],
      })
    );
    expect(mockTxMessageCreate).toHaveBeenCalledTimes(2);
  });

  it("POST /api/ai/parse-jd returns structured JSON output", async () => {
    const mockParsed = {
      company_name: "Shopee",
      position: "Backend Intern",
      level: "INTERN",
      work_mode: "ONSITE",
      required_skills: ["Node.js", "PostgreSQL"],
      nice_to_have_skills: ["Docker"],
      summary: "Work on backend services.",
      interview_focus: ["SQL", "REST APIs", "Async JS"],
    };

    mockGenerateStructuredOutput.mockResolvedValue({
      data: mockParsed,
      model: "gemini-3.5-flash-lite",
      promptTokens: 200,
      completionTokens: 90,
    });

    const res = await request(app)
      .post("/api/ai/parse-jd")
      .set("Cookie", createAuthCookie(10))
      .send({
        jd_text: "Shopee is looking for a Backend Intern familiar with Node.js, PostgreSQL, and Docker.",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.parsed).toEqual(mockParsed);
    expect(res.body.data.meta.model).toBe("gemini-3.5-flash-lite");
  });

  it("POST /api/ai/parse-jd returns 400 when jd_text is too short", async () => {
    const res = await request(app)
      .post("/api/ai/parse-jd")
      .set("Cookie", createAuthCookie(10))
      .send({ jd_text: "short" });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("PATCH /api/ai/conversations/:id renames an owned conversation", async () => {
    mockConversationFindFirst.mockResolvedValue({ conversation_id: 1 });
    mockConversationUpdate.mockResolvedValue({
      conversation_id: 1,
      user_id: 10,
      title: "Shopee Final Round",
      application: null,
    });

    const res = await request(app)
      .patch("/api/ai/conversations/1")
      .set("Cookie", createAuthCookie(10))
      .send({ title: "Shopee Final Round" });

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe("Shopee Final Round");
  });
});
