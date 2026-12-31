CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('RESUME', 'JD', 'PREP_DOC', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "Document" (
    "document_id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "application_id" INTEGER,
    "title" VARCHAR(200) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "file_url" TEXT,
    "file_public_id" TEXT,
    "doc_type" "DocumentType" NOT NULL DEFAULT 'RESUME',
    "status" "DocumentStatus" NOT NULL DEFAULT 'PROCESSING',
    "chunk_count" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("document_id")
);

-- CreateTable
CREATE TABLE "DocumentChunk" (
    "chunk_id" SERIAL NOT NULL,
    "document_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "embedding" vector(768),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentChunk_pkey" PRIMARY KEY ("chunk_id")
);

-- CreateIndex
CREATE INDEX "Document_user_id_created_at_idx" ON "Document"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "Document_application_id_idx" ON "Document"("application_id");

-- CreateIndex
CREATE INDEX "DocumentChunk_document_id_chunk_index_idx" ON "DocumentChunk"("document_id", "chunk_index");

-- CreateIndex
CREATE INDEX "DocumentChunk_user_id_idx" ON "DocumentChunk"("user_id");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "Application"("application_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentChunk" ADD CONSTRAINT "DocumentChunk_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "Document"("document_id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE INDEX "DocumentChunk_embedding_idx"
ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);