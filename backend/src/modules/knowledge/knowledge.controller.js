import asyncHandler from "../../utils/asyncHandler.js";
import {
  deleteDocumentService,
  getDocumentByIdService,
  listDocumentsService,
  uploadAndIngestDocumentService,
} from "./knowledge.service.js";
import { retrieveRelevantChunks } from "./retrieval.service.js";

export const uploadDocument = asyncHandler(async (req, res) => {
  const result = await uploadAndIngestDocumentService(
    req.user.user_id,
    req.body,
    req.file
  );

  res.status(201).json({
    success: true,
    data: result,
  });
});

export const listDocuments = asyncHandler(async (req, res) => {
  const result = await listDocumentsService(req.user.user_id, req.query);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getDocumentById = asyncHandler(async (req, res) => {
  const result = await getDocumentByIdService(req.params.id, req.user.user_id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  const result = await deleteDocumentService(req.params.id, req.user.user_id);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const searchKnowledge = asyncHandler(async (req, res) => {
  const result = await retrieveRelevantChunks({
    userId: req.user.user_id,
    query: req.body.query,
    applicationId: req.body.application_id,
    documentIds: req.body.document_ids,
    topN: req.body.top_n,
    minSimilarity: req.body.min_similarity,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});
