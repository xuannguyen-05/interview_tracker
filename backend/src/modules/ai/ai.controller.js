import asyncHandler from "../../utils/asyncHandler.js";
import {
  createConversationService,
  getConversationsService,
  getConversationByIdService,
  updateConversationService,
  deleteConversationService,
  sendMessageService,
  parseJdService,
} from "./ai.service.js";

const createConversation = asyncHandler(async (req, res) => {
  const user_id = req.user.user_id;

  const conversation = await createConversationService(user_id, req.body);

  res.status(201).json({
    message: "Create conversation success",
    data: conversation,
  });
});

const getConversations = asyncHandler(async (req, res) => {
  const user_id = req.user.user_id;

  const conversations = await getConversationsService(user_id, req.query);

  res.status(200).json({
    message: "Get conversations success",
    data: conversations,
  });
});

const getConversationById = asyncHandler(async (req, res) => {
  const user_id = req.user.user_id;
  const conversation_id = Number(req.params.id);

  const conversation = await getConversationByIdService(conversation_id, user_id);

  res.status(200).json({
    message: "Get conversation detail success",
    data: conversation,
  });
});

const updateConversation = asyncHandler(async (req, res) => {
  const user_id = req.user.user_id;
  const conversation_id = Number(req.params.id);

  const updated = await updateConversationService(
    conversation_id,
    user_id,
    req.body
  );

  res.status(200).json({
    message: "Update conversation success",
    data: updated,
  });
});

const deleteConversation = asyncHandler(async (req, res) => {
  const user_id = req.user.user_id;
  const conversation_id = Number(req.params.id);

  await deleteConversationService(conversation_id, user_id);

  res.status(200).json({
    message: "Delete conversation success",
  });
});

const sendMessage = asyncHandler(async (req, res) => {
  const conversation_id = Number(req.params.id);
  const { content, use_rag, document_ids } = req.body;

  const result = await sendMessageService(req.user, conversation_id, content, {
    use_rag,
    document_ids,
  });

  res.status(201).json({
    message: "Send message success",
    data: result,
  });
});

const parseJd = asyncHandler(async (req, res) => {
  const { jd_text } = req.body;

  const result = await parseJdService(jd_text);

  res.status(200).json({
    message: "Parse JD success",
    data: result,
  });
});

export {
  createConversation,
  getConversations,
  getConversationById,
  updateConversation,
  deleteConversation,
  sendMessage,
  parseJd,
};
