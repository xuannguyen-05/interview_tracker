import { z } from "zod";

export const createConversationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty")
      .max(200, "Title must not exceed 200 characters")
      .optional(),

    application_id: z.coerce
      .number()
      .int("Invalid application ID")
      .positive("Invalid application ID")
      .optional(),
  })
  .strict();

export const updateConversationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title cannot be empty")
      .max(200, "Title must not exceed 200 characters"),
  })
  .strict();

export const conversationIdParamSchema = z.object({
  id: z.coerce
    .number()
    .int("Invalid conversation ID")
    .positive("Invalid conversation ID"),
});

export const listConversationsQuerySchema = z.object({
  application_id: z.coerce
    .number()
    .int("Invalid application ID")
    .positive("Invalid application ID")
    .optional(),
});

export const sendMessageSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Message content is required")
      .max(4000, "Message content must not exceed 4000 characters"),
    use_rag: z.boolean().optional(),
    document_ids: z
      .array(
        z.coerce
          .number()
          .int("Invalid document ID")
          .positive("Invalid document ID")
      )
      .max(20, "Cannot attach more than 20 documents")
      .optional(),
  })
  .strict();

export const parseJdInputSchema = z
  .object({
    jd_text: z
      .string()
      .trim()
      .min(30, "Job description must be at least 30 characters")
      .max(15000, "Job description must not exceed 15000 characters"),
  })
  .strict();

export const parsedJdOutputSchema = z.object({
  company_name: z
    .string()
    .nullable()
    .describe("Company name explicitly stated in the JD, or null if missing."),
  position: z
    .string()
    .nullable()
    .describe("Job title or position name explicitly stated in the JD, or null if missing."),
  level: z
    .enum(["INTERN", "FRESHER", "JUNIOR", "MIDDLE", "SENIOR", "LEAD", "OTHER"])
    .nullable()
    .describe("Seniority level inferred from the JD, or null if unclear."),
  work_mode: z
    .enum(["ONSITE", "HYBRID", "REMOTE", "UNKNOWN"])
    .describe("Work mode: ONSITE, HYBRID, REMOTE, or UNKNOWN if not mentioned."),
  required_skills: z
    .array(z.string())
    .describe("Concise list of required technical or soft skills from the JD."),
  nice_to_have_skills: z
    .array(z.string())
    .describe("Concise list of preferred/bonus skills from the JD."),
  summary: z
    .string()
    .describe("Concise 2-3 sentence summary of the role and key responsibilities."),
  interview_focus: z
    .array(z.string())
    .describe("3 to 5 key topics the candidate should prepare for interviews based on this JD."),
});
