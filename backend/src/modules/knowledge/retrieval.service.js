import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";
import { generateEmbedding } from "../../services/llm.service.js";
import { rerankChunks } from "./reranker.service.js";

const DEFAULT_CANDIDATE_K = 12;
const DEFAULT_TOP_N = 4;
const DEFAULT_MIN_SIMILARITY = 0.3;

function formatPgVectorLiteral(vector) {
  return `[${vector.map((value) => Number(value)).join(",")}]`;
}

/**
 * Retrieve the most semantically relevant READY document chunks owned by `userId`
 * using pgvector cosine distance (<=>) so PostgreSQL can utilize the HNSW index,
 * then pass candidates through the pluggable reranker.
 */
export async function retrieveRelevantChunks({
  userId,
  query,
  applicationId = null,
  documentIds = null,
  candidateK = DEFAULT_CANDIDATE_K,
  topN = DEFAULT_TOP_N,
  minSimilarity = DEFAULT_MIN_SIMILARITY,
} = {}) {
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    throw new AppError("Search query cannot be empty", 400, "INVALID_SEARCH_QUERY");
  }

  const safeCandidateK = Math.min(Math.max(1, Number(candidateK) || DEFAULT_CANDIDATE_K), 30);
  const safeTopN = Math.min(Math.max(1, Number(topN) || DEFAULT_TOP_N), safeCandidateK);
  const safeMinScore = Number.isFinite(Number(minSimilarity))
    ? Number(minSimilarity)
    : DEFAULT_MIN_SIMILARITY;

  const { embedding, model } = await generateEmbedding({
    text: cleanQuery,
    taskType: "RETRIEVAL_QUERY",
  });

  const vectorLiteral = formatPgVectorLiteral(embedding);

  const normalizedDocIds = Array.isArray(documentIds)
    ? [...new Set(documentIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))]
    : [];

  let scopeCondition = Prisma.empty;
  if (normalizedDocIds.length > 0) {
    scopeCondition = Prisma.sql`AND dc."document_id" = ANY(${normalizedDocIds}::int[])`;
  } else if (applicationId) {
    const numericAppId = Number(applicationId);
    // Include documents linked to this application AND general master docs (e.g., global CV)
    scopeCondition = Prisma.sql`AND (d."application_id" = ${numericAppId} OR d."application_id" IS NULL)`;
  }

  // Order strictly by `<=>` ASC so PostgreSQL can use the HNSW vector_cosine_ops index
  const rows = await prisma.$queryRaw`
    SELECT
      dc."chunk_id",
      dc."document_id",
      dc."chunk_index",
      dc."content",
      dc."metadata",
      d."title" AS "document_title",
      d."file_name" AS "file_name",
      d."doc_type" AS "doc_type",
      d."application_id" AS "application_id",
      (1 - (dc."embedding" <=> ${vectorLiteral}::vector))::double precision AS "similarity"
    FROM "DocumentChunk" dc
    INNER JOIN "Document" d ON d."document_id" = dc."document_id"
    WHERE dc."user_id" = ${userId}
      AND d."user_id" = ${userId}
      AND d."status" = 'READY'::"DocumentStatus"
      AND dc."embedding" IS NOT NULL
      ${scopeCondition}
    ORDER BY dc."embedding" <=> ${vectorLiteral}::vector ASC
    LIMIT ${safeCandidateK}
  `;

  const candidates = rows
    .map((row) => ({
      chunk_id: row.chunk_id,
      document_id: row.document_id,
      chunk_index: row.chunk_index,
      content: row.content,
      metadata: row.metadata ?? null,
      document_title: row.document_title,
      file_name: row.file_name,
      doc_type: row.doc_type,
      application_id: row.application_id ?? null,
      similarity: Number(Number(row.similarity || 0).toFixed(4)),
    }))
    .filter((item) => item.similarity >= safeMinScore);

  const rerankResult = await rerankChunks({
    query: cleanQuery,
    chunks: candidates,
    topN: safeTopN,
  });

  return {
    query: cleanQuery,
    embeddingModel: model,
    totalCandidates: candidates.length,
    reranked: rerankResult.reranked,
    rerankerProvider: rerankResult.provider,
    chunks: rerankResult.chunks,
  };
}
