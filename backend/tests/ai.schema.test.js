import { describe, it, expect } from "vitest";
import {
  createConversationSchema,
  updateConversationSchema,
  conversationIdParamSchema,
  sendMessageSchema,
  parseJdInputSchema,
  parsedJdOutputSchema,
} from "../src/modules/ai/ai.schema.js";

describe("AI Module Zod Schemas", () => {
  describe("createConversationSchema", () => {
    it("accepts empty payload or valid title and application_id", () => {
      expect(createConversationSchema.safeParse({}).success).toBe(true);
      expect(
        createConversationSchema.safeParse({
          title: "Shopee Interview Prep",
          application_id: "5",
        }).success
      ).toBe(true);
    });

    it("rejects unknown fields due to strict mode", () => {
      const result = createConversationSchema.safeParse({
        user_id: 99,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateConversationSchema", () => {
    it("accepts non-empty title and rejects empty or oversized title", () => {
      expect(updateConversationSchema.safeParse({ title: "  My Prep  " }).success).toBe(true);
      expect(updateConversationSchema.safeParse({ title: "   " }).success).toBe(false);
      expect(updateConversationSchema.safeParse({ title: "a".repeat(201) }).success).toBe(false);
    });
  });

  describe("conversationIdParamSchema", () => {
    it("coerces positive integer string and rejects invalid ids", () => {
      const valid = conversationIdParamSchema.safeParse({ id: "12" });
      expect(valid.success).toBe(true);
      expect(valid.data.id).toBe(12);

      expect(conversationIdParamSchema.safeParse({ id: "abc" }).success).toBe(false);
      expect(conversationIdParamSchema.safeParse({ id: "0" }).success).toBe(false);
    });
  });

  describe("sendMessageSchema", () => {
    it("accepts valid trimmed message and rejects empty or oversized content", () => {
      expect(sendMessageSchema.safeParse({ content: "  Hello AI  " }).success).toBe(true);
      expect(
        sendMessageSchema.safeParse({
          content: "Check my CV",
          use_rag: true,
          document_ids: ["1", 2],
        }).success
      ).toBe(true);
      expect(sendMessageSchema.safeParse({ content: "   " }).success).toBe(false);
      expect(sendMessageSchema.safeParse({ content: "a".repeat(4001) }).success).toBe(false);
      expect(
        sendMessageSchema.safeParse({ content: "Hi", document_ids: ["abc"] }).success
      ).toBe(false);
    });
  });

  describe("parseJdInputSchema & parsedJdOutputSchema", () => {
    it("requires jd_text of at least 30 characters", () => {
      expect(parseJdInputSchema.safeParse({ jd_text: "Too short" }).success).toBe(false);
      expect(
        parseJdInputSchema.safeParse({
          jd_text: "We are hiring a Backend Intern skilled in Node.js, PostgreSQL, and Docker.",
        }).success
      ).toBe(true);
    });

    it("validates structured output JSON matching parsedJdOutputSchema", () => {
      const validOutput = {
        company_name: "Shopee",
        position: "Backend Intern",
        level: "INTERN",
        work_mode: "ONSITE",
        required_skills: ["Node.js", "PostgreSQL"],
        nice_to_have_skills: ["Docker"],
        summary: "Backend engineering internship building scalable APIs.",
        interview_focus: ["REST APIs", "SQL Indexing", "Async Node.js"],
      };

      expect(parsedJdOutputSchema.safeParse(validOutput).success).toBe(true);
    });
  });
});
