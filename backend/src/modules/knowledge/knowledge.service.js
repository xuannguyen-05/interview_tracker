import path from "node:path";
import prisma from "../../config/prisma.js";
import cloudinary from "../../config/cloudinary.js";
import AppError from "../../utils/AppError.js";
import uploadToCloudinary from "../../utils/upload.js";
import { generateEmbeddings } from "../../services/llm.service.js";
import { extractPagesFromPdfBuffer } from "./pdf.util.js";
import { chunkPdfPages } from "./chunker.util.js";

const APPLICATION_CV_TITLE_PREFIX = "CV · ";
const MAX_REMOTE_PDF_BYTES = 5 * 1024 * 1024;
const REMOTE_PDF_FETCH_TIMEOUT_MS = 10000;

function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function buildFallbackDocumentTitle(originalname = "document.pdf") {
  const baseName = path.basename(originalname, path.extname(originalname)).trim();
  return (baseName || "Uploaded Document").slice(0, 200);
}

function buildApplicationCvTitle(application) {
  const company = application?.company_name || "Application";
  const position = application?.position ? ` — ${application.position}` : "";
  return `${APPLICATION_CV_TITLE_PREFIX}${company}${position}`.slice(0, 200);
}

function isAllowedCloudinaryUrl(url) {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com"
    );
  } catch {
    return false;
  }
}

function formatPgVectorLiteral(vector) {
  return `[${vector.map((value) => Number(value)).join(",")}]`;
}

async function verifyApplicationOwnership(application_id, user_id) {
  const application = await prisma.application.findFirst({
    where: {
      application_id,
      user_id,
      is_deleted: false,
    },
    select: {
      application_id: true,
      company_name: true,
      position: true,
    },
  });

  if (!application) {
    throw new AppError("Application not found", 404, "APPLICATION_NOT_FOUND");
  }

  return application;
}

const documentSelectSummary = {
  document_id: true,
  user_id: true,
  application_id: true,
  title: true,
  file_name: true,
  file_url: true,
  doc_type: true,
  status: true,
  chunk_count: true,
  error_message: true,
  created_at: true,
  updated_at: true,
  application: {
    select: {
      application_id: true,
      company_name: true,
      position: true,
      is_deleted: true,
    },
  },
};

function sanitizeDocumentSummary(doc) {
  if (!doc) return null;
  const { application, ...rest } = doc;
  return {
    ...rest,
    application:
      application && !application.is_deleted
        ? {
            application_id: application.application_id,
            company_name: application.company_name,
            position: application.position,
          }
        : null,
  };
}

async function persistExtractedDocument({
  user_id,
  application_id = null,
  title,
  file_name,
  doc_type = "RESUME",
  totalPages,
  chunks,
  file_url = null,
  file_public_id = null,
  uploadFile = null,
}) {
  const createdDoc = await prisma.document.create({
    data: {
      user_id,
      application_id,
      title,
      file_name,
      doc_type,
      status: "PROCESSING",
      chunk_count: 0,
    },
    select: {
      document_id: true,
    },
  });

  let finalFileUrl = file_url;
  let finalFilePublicId = file_public_id;

  try {
    if (!finalFileUrl && uploadFile && hasCloudinaryConfig()) {
      try {
        const uploadedAsset = await uploadToCloudinary(uploadFile);
        finalFileUrl = uploadedAsset?.secure_url || null;
        finalFilePublicId = uploadedAsset?.public_id || null;
      } catch (uploadError) {
        // Keep RAG ingestion resilient if external file storage is temporarily unavailable
        console.warn("Cloudinary upload skipped for knowledge document:", uploadError?.message);
      }
    }

    const { embeddings } = await generateEmbeddings({
      texts: chunks.map((chunk) => chunk.content),
      taskType: "RETRIEVAL_DOCUMENT",
    });

    const finalizedDoc = await prisma.$transaction(async (tx) => {
      for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        const vectorLiteral = formatPgVectorLiteral(embeddings[i]);
        const metadataJson = JSON.stringify({
          ...chunk.metadata,
          totalPages,
          fileName: file_name,
        });

        await tx.$executeRaw`
          INSERT INTO "DocumentChunk" ("document_id", "user_id", "chunk_index", "content", "embedding", "metadata")
          VALUES (${createdDoc.document_id}, ${user_id}, ${chunk.chunkIndex}, ${chunk.content}, ${vectorLiteral}::vector, ${metadataJson}::jsonb)
        `;
      }

      return tx.document.update({
        where: { document_id: createdDoc.document_id },
        data: {
          status: "READY",
          chunk_count: chunks.length,
          error_message: null,
          file_url: finalFileUrl,
          file_public_id: finalFilePublicId,
        },
        select: documentSelectSummary,
      });
    });

    return sanitizeDocumentSummary(finalizedDoc);
  } catch (error) {
    await prisma.document
      .update({
        where: { document_id: createdDoc.document_id },
        data: {
          status: "FAILED",
          error_message: String(error?.message || "Document ingestion failed").slice(0, 1000),
        },
      })
      .catch(() => {});

    throw error;
  }
}

/**
 * Ingest a PDF document:
 * 1) Validate file & optional application ownership
 * 2) Extract per-page text and split into overlapping chunks
 * 3) Persist Document (PROCESSING) -> upload optional PDF asset -> embed chunks
 * 4) Atomically save DocumentChunk vectors and mark Document READY
 */
export async function uploadAndIngestDocumentService(user_id, data, file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new AppError("PDF file is required", 400, "DOCUMENT_FILE_REQUIRED");
  }

  const applicationId = data?.application_id ?? null;
  if (applicationId) {
    await verifyApplicationOwnership(applicationId, user_id);
  }

  const { totalPages, pages } = await extractPagesFromPdfBuffer(file.buffer);
  const chunks = chunkPdfPages(pages);

  if (chunks.length === 0) {
    throw new AppError(
      "Could not generate searchable text chunks from this PDF",
      400,
      "PDF_EMPTY_TEXT"
    );
  }

  const title = data?.title || buildFallbackDocumentTitle(file.originalname);
  const docType = data?.doc_type || "RESUME";

  return persistExtractedDocument({
    user_id,
    application_id: applicationId,
    title,
    file_name: file.originalname || "document.pdf",
    doc_type: docType,
    totalPages,
    chunks,
    uploadFile: file,
  });
}

/**
 * Remove previously auto-synced Application CV documents (leaving any extra
 * manually uploaded Knowledge Base docs or JDs intact unless deleting all).
 */
export async function removeApplicationResumeDocuments({
  user_id,
  application_id,
  previousResumeUrl = null,
}) {
  if (!application_id) return;

  const orConditions = [{ title: { startsWith: APPLICATION_CV_TITLE_PREFIX } }];
  if (previousResumeUrl) {
    orConditions.push({ file_url: previousResumeUrl });
  }

  await prisma.document.deleteMany({
    where: {
      user_id,
      application_id,
      doc_type: "RESUME",
      OR: orConditions,
    },
  });
}

/**
 * Automatically index or replace an Application's attached CV PDF into RAG.
 * Fail-safe: logs warnings instead of breaking Application CRUD if PDF is scanned or AI is unavailable.
 */
export async function syncApplicationResumeToKnowledge({
  user_id,
  application,
  file = null,
  previousResumeUrl = null,
}) {
  if (!application?.application_id) return null;

  try {
    await removeApplicationResumeDocuments({
      user_id,
      application_id: application.application_id,
      previousResumeUrl,
    });

    if (!file || !Buffer.isBuffer(file.buffer)) {
      return null;
    }

    const { totalPages, pages } = await extractPagesFromPdfBuffer(file.buffer);
    const chunks = chunkPdfPages(pages);
    if (chunks.length === 0) {
      return null;
    }

    return await persistExtractedDocument({
      user_id,
      application_id: application.application_id,
      title: buildApplicationCvTitle(application),
      file_name: file.originalname || "resume.pdf",
      doc_type: "RESUME",
      totalPages,
      chunks,
      // Application owns the Cloudinary resume asset lifecycle; avoid double upload or double delete
      file_url: application.resume_url || null,
      file_public_id: null,
    });
  } catch (error) {
    console.warn(
      `Auto-sync CV to Knowledge Base skipped for application ${application.application_id}:`,
      error?.message
    );
    return null;
  }
}

/**
 * Lazily backfill an older Application's Cloudinary resume into RAG the first time
 * the user chats about that Application.
 */
export async function ensureApplicationResumeIndexed(user_id, application) {
  if (!application?.application_id || !application?.resume_url) {
    return null;
  }

  try {
    const existingResumeDoc = await prisma.document.findFirst({
      where: {
        user_id,
        application_id: application.application_id,
        doc_type: "RESUME",
        status: "READY",
      },
      select: { document_id: true },
    });

    if (existingResumeDoc) {
      return null;
    }

    if (!isAllowedCloudinaryUrl(application.resume_url)) {
      return null;
    }

    const response = await fetch(application.resume_url, {
      signal: AbortSignal.timeout(REMOTE_PDF_FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_REMOTE_PDF_BYTES) {
      return null;
    }

    const urlPathName = new URL(application.resume_url).pathname;
    const inferredName = path.basename(urlPathName) || "resume.pdf";
    const fileName = inferredName.toLowerCase().endsWith(".pdf")
      ? inferredName
      : `${inferredName}.pdf`;

    return await syncApplicationResumeToKnowledge({
      user_id,
      application,
      file: {
        buffer: Buffer.from(arrayBuffer),
        originalname: fileName,
      },
      previousResumeUrl: application.resume_url,
    });
  } catch (error) {
    console.warn(
      `Lazy backfill CV skipped for application ${application.application_id}:`,
      error?.message
    );
    return null;
  }
}

export async function listDocumentsService(user_id, query = {}) {
  const where = { user_id };
  if (query.application_id) {
    where.application_id = query.application_id;
  }
  if (query.doc_type) {
    where.doc_type = query.doc_type;
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: { created_at: "desc" },
    select: documentSelectSummary,
  });

  return docs.map(sanitizeDocumentSummary);
}

export async function getDocumentByIdService(document_id, user_id) {
  const doc = await prisma.document.findFirst({
    where: {
      document_id,
      user_id,
    },
    select: {
      ...documentSelectSummary,
      chunks: {
        orderBy: { chunk_index: "asc" },
        select: {
          chunk_id: true,
          chunk_index: true,
          content: true,
          metadata: true,
          created_at: true,
        },
      },
    },
  });

  if (!doc) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }

  return sanitizeDocumentSummary(doc);
}

export async function deleteDocumentService(document_id, user_id) {
  const doc = await prisma.document.findFirst({
    where: {
      document_id,
      user_id,
    },
    select: {
      document_id: true,
      file_public_id: true,
    },
  });

  if (!doc) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }

  if (doc.file_public_id && hasCloudinaryConfig()) {
    try {
      await cloudinary.uploader.destroy(doc.file_public_id);
    } catch (err) {
      console.warn("Failed to remove document asset from Cloudinary:", err?.message);
    }
  }

  await prisma.document.delete({
    where: { document_id: doc.document_id },
  });

  return { deleted: true, document_id: doc.document_id };
}
