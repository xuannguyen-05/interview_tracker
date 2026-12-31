import { z } from "zod";
import genAI from "../config/gemini.js";
import AppError from "../utils/AppError.js";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const DEFAULT_EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;
const EMBED_BATCH_SIZE = 50;
const DEFAULT_RETRY_DELAYS_MS = [500, 1500];
const TRANSIENT_NETWORK_CODES = new Set([
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "EPIPE",
]);
const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504]);

function isRetryableGeminiError(error) {
  if (!error || error instanceof AppError) {
    return false;
  }

  if (
    TRANSIENT_NETWORK_CODES.has(error.code) ||
    TRANSIENT_NETWORK_CODES.has(error?.cause?.code)
  ) {
    return true;
  }

  if (TRANSIENT_HTTP_STATUSES.has(error.status)) {
    return true;
  }

  return error instanceof TypeError && /fetch failed/i.test(error.message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callGeminiWithRetry(operation, retryDelaysMs = DEFAULT_RETRY_DELAYS_MS) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const hasMoreAttempts = attempt < retryDelaysMs.length;
      if (!hasMoreAttempts || !isRetryableGeminiError(error)) {
        throw error;
      }

      const delayMs = retryDelaysMs[attempt];
      console.warn(
        `Gemini request failed transiently (attempt ${attempt + 1}/${retryDelaysMs.length + 1}), retrying in ${delayMs}ms:`,
        error?.cause?.code || error?.code || error?.message
      );
      await sleep(delayMs);
    }
  }
}

function ensureGeminiConfigured() {
  if (!process.env.GEMINI_API_KEY) {
    throw new AppError("Gemini API key is not configured", 500, "AI_CONFIG_ERROR");
  }
}

function handleGeminiError(error) {
  if (error instanceof AppError) {
    throw error;
  }

  console.error("Gemini API error:", error);

  if (error?.status === 429) {
    throw new AppError(
      "AI service is busy, please try again in a moment",
      429,
      "AI_RATE_LIMITED"
    );
  }

  throw new AppError("Failed to generate AI response", 503, "AI_SERVICE_ERROR");
}

function mapMessagesToGeminiContents(messages = []) {
  const contents = messages
    .filter((msg) => msg?.content && (msg.role === "USER" || msg.role === "ASSISTANT"))
    .map((msg) => ({
      role: msg.role === "ASSISTANT" ? "model" : "user",
      parts: [{ text: msg.content }],
    }));

  // Context window trimming can leave an assistant turn at index 0; drop leading model turns
  while (contents.length > 0 && contents[0].role === "model") {
    contents.shift();
  }

  return contents;
}

/**
 * Call Gemini for multi-turn conversational text responses.
 */
export async function generateChatResponse({
  systemPrompt,
  messages,
  model = DEFAULT_MODEL,
  temperature = 0.7,
}) {
  ensureGeminiConfigured();

  const contents = mapMessagesToGeminiContents(messages);

  if (contents.length === 0) {
    throw new AppError("Conversation has no valid user messages", 400, "INVALID_AI_INPUT");
  }

  try {
    const response = await callGeminiWithRetry(() =>
      genAI.models.generateContent({
        model,
        contents,
        config: {
          ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
          temperature,
        },
      })
    );

    const text = response?.text?.trim();

    if (!text) {
      throw new AppError("AI returned an empty response", 502, "AI_EMPTY_RESPONSE");
    }

    return {
      text,
      model,
      promptTokens: response?.usageMetadata?.promptTokenCount ?? null,
      completionTokens: response?.usageMetadata?.candidatesTokenCount ?? null,
    };
  } catch (error) {
    handleGeminiError(error);
  }
}

/**
 * Call Gemini with JSON Schema constrained decoding and validate the result via Zod v4.
 */
export async function generateStructuredOutput({
  systemPrompt,
  prompt,
  schema,
  model = DEFAULT_MODEL,
  temperature = 0.1,
}) {
  ensureGeminiConfigured();

  if (!prompt || !String(prompt).trim()) {
    throw new AppError("Prompt cannot be empty", 400, "INVALID_AI_INPUT");
  }

  try {
    const response = await callGeminiWithRetry(() =>
      genAI.models.generateContent({
        model,
        contents: String(prompt),
        config: {
          ...(systemPrompt ? { systemInstruction: systemPrompt } : {}),
          temperature,
          responseMimeType: "application/json",
          responseJsonSchema: z.toJSONSchema(schema),
        },
      })
    );

    const rawText = response?.text?.trim();

    if (!rawText) {
      throw new AppError("AI returned an empty response", 502, "AI_EMPTY_RESPONSE");
    }

    let parsedJson;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      throw new AppError("AI returned invalid JSON", 502, "AI_INVALID_JSON");
    }

    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      console.error("AI structured output validation failed:", validated.error.issues);
      throw new AppError(
        "AI output failed schema validation",
        502,
        "AI_SCHEMA_VALIDATION_ERROR"
      );
    }

    return {
      data: validated.data,
      model,
      promptTokens: response?.usageMetadata?.promptTokenCount ?? null,
      completionTokens: response?.usageMetadata?.candidatesTokenCount ?? null,
    };
  } catch (error) {
    handleGeminiError(error);
  }
}

/**
 * L2-normalize an embedding vector so cosine similarity on truncated MRL dims (768)
 * stays accurate and directly comparable across queries and stored chunks.
 */
export function normalizeEmbeddingVector(values) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new AppError("AI returned an invalid embedding vector", 502, "AI_EMBEDDING_ERROR");
  }

  let sumSquares = 0;
  for (const val of values) {
    const num = Number(val);
    if (!Number.isFinite(num)) {
      throw new AppError("AI embedding contains non-finite values", 502, "AI_EMBEDDING_ERROR");
    }
    sumSquares += num * num;
  }

  const norm = Math.sqrt(sumSquares);
  if (norm === 0) {
    return values.map(() => 0);
  }

  return values.map((val) => Number(val) / norm);
}

/**
 * Generate embeddings for an array of texts in batches using Gemini Embedding.
 */
export async function generateEmbeddings({
  texts,
  taskType = "RETRIEVAL_DOCUMENT",
  title,
  model = DEFAULT_EMBEDDING_MODEL,
  dimensions = EMBEDDING_DIMENSIONS,
  batchSize = EMBED_BATCH_SIZE,
}) {
  ensureGeminiConfigured();

  const normalizedInputs = (texts || []).map((t) => String(t || "").trim());
  if (normalizedInputs.length === 0 || normalizedInputs.some((t) => !t)) {
    throw new AppError(
      "Embedding inputs must be a non-empty array of strings",
      400,
      "INVALID_AI_INPUT"
    );
  }

  try {
    const allEmbeddings = [];

    for (let offset = 0; offset < normalizedInputs.length; offset += batchSize) {
      const batch = normalizedInputs.slice(offset, offset + batchSize);
      const response = await callGeminiWithRetry(() =>
        genAI.models.embedContent({
          model,
          contents: batch,
          config: {
            outputDimensionality: dimensions,
            taskType,
            ...(title && taskType === "RETRIEVAL_DOCUMENT" ? { title } : {}),
          },
        })
      );

      const vectors = response?.embeddings;
      if (!Array.isArray(vectors) || vectors.length !== batch.length) {
        throw new AppError(
          "AI embedding count mismatch",
          502,
          "AI_EMBEDDING_ERROR"
        );
      }

      for (const item of vectors) {
        const vector = normalizeEmbeddingVector(item?.values);
        if (vector.length !== dimensions) {
          throw new AppError(
            `Expected ${dimensions}-dim embedding, got ${vector.length}`,
            502,
            "AI_EMBEDDING_ERROR"
          );
        }
        allEmbeddings.push(vector);
      }
    }

    return {
      embeddings: allEmbeddings,
      model,
      dimensions,
    };
  } catch (error) {
    handleGeminiError(error);
  }
}

/**
 * Generate a single normalized embedding vector (typically for a search query).
 */
export async function generateEmbedding({
  text,
  taskType = "RETRIEVAL_QUERY",
  title,
  model = DEFAULT_EMBEDDING_MODEL,
  dimensions = EMBEDDING_DIMENSIONS,
}) {
  const { embeddings, model: usedModel, dimensions: usedDimensions } =
    await generateEmbeddings({
      texts: [text],
      taskType,
      title,
      model,
      dimensions,
      batchSize: 1,
    });

  return {
    embedding: embeddings[0],
    model: usedModel,
    dimensions: usedDimensions,
  };
}
