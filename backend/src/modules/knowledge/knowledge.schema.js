import { z } from "zod";

const emptyToUndefined = (value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value;
};

export const DOCUMENT_TYPES = ["RESUME", "JD", "PREP_DOC", "OTHER"];

export const uploadDocumentBodySchema = z
  .object({
    title: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .min(1, "Document title cannot be empty")
        .max(200, "Document title must not exceed 200 characters")
        .optional()
    ),
    doc_type: z.preprocess(
      emptyToUndefined,
      z.enum(DOCUMENT_TYPES).optional()
    ),
    application_id: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number()
        .int("Invalid application ID")
        .positive("Invalid application ID")
        .optional()
    ),
  })
  .strict();

export const listDocumentsQuerySchema = z.object({
  application_id: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int("Invalid application ID")
      .positive("Invalid application ID")
      .optional()
  ),
  doc_type: z.preprocess(
    emptyToUndefined,
    z.enum(DOCUMENT_TYPES).optional()
  ),
});

export const documentIdParamSchema = z.object({
  id: z.coerce
    .number()
    .int("Invalid document ID")
    .positive("Invalid document ID"),
});

export const searchKnowledgeSchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(1, "Search query is required")
      .max(1000, "Search query must not exceed 1000 characters"),
    application_id: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number()
        .int("Invalid application ID")
        .positive("Invalid application ID")
        .optional()
    ),
    document_ids: z
      .array(
        z.coerce
          .number()
          .int("Invalid document ID")
          .positive("Invalid document ID")
      )
      .max(20, "Cannot filter more than 20 documents at once")
      .optional(),
    top_n: z.coerce
      .number()
      .int("top_n must be an integer")
      .min(1)
      .max(12)
      .optional(),
    min_similarity: z.coerce
      .number()
      .min(0)
      .max(1)
      .optional(),
  })
  .strict();
