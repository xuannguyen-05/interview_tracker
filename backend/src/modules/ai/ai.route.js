import express from "express";
import authMiddleware from "../../middlewares/auth.middleware.js";
import validate from "../../middlewares/validate.middleware.js";
import {
  createConversationSchema,
  updateConversationSchema,
  conversationIdParamSchema,
  listConversationsQuerySchema,
  sendMessageSchema,
  parseJdInputSchema,
} from "./ai.schema.js";
import {
  createConversation,
  getConversations,
  getConversationById,
  updateConversation,
  deleteConversation,
  sendMessage,
  parseJd,
} from "./ai.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.post(
  "/conversations",
  validate(createConversationSchema),
  createConversation
);

router.get(
  "/conversations",
  validate(listConversationsQuerySchema, "query"),
  getConversations
);

router.get(
  "/conversations/:id",
  validate(conversationIdParamSchema, "params"),
  getConversationById
);

router.patch(
  "/conversations/:id",
  validate(conversationIdParamSchema, "params"),
  validate(updateConversationSchema),
  updateConversation
);

router.delete(
  "/conversations/:id",
  validate(conversationIdParamSchema, "params"),
  deleteConversation
);

router.post(
  "/conversations/:id/messages",
  validate(conversationIdParamSchema, "params"),
  validate(sendMessageSchema),
  sendMessage
);

router.post(
  "/parse-jd",
  validate(parseJdInputSchema),
  parseJd
);

export default router;
