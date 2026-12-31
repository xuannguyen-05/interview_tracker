import express from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import upload from "../../middlewares/upload.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import {
  documentIdParamSchema,
  listDocumentsQuerySchema,
  searchKnowledgeSchema,
  uploadDocumentBodySchema,
} from "./knowledge.schema.js";
import {
  deleteDocument,
  getDocumentById,
  listDocuments,
  searchKnowledge,
  uploadDocument,
} from "./knowledge.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.get(
  "/documents",
  validate(listDocumentsQuerySchema, "query"),
  listDocuments
);

router.get(
  "/documents/:id",
  validate(documentIdParamSchema, "params"),
  getDocumentById
);

router.post(
  "/documents",
  upload.single("file"),
  validate(uploadDocumentBodySchema),
  uploadDocument
);

router.delete(
  "/documents/:id",
  validate(documentIdParamSchema, "params"),
  deleteDocument
);

router.post(
  "/search",
  validate(searchKnowledgeSchema),
  searchKnowledge
);

export default router;
