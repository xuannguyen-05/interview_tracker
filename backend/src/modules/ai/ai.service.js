import prisma from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";
import {
  generateChatResponse,
  generateStructuredOutput,
} from "../../services/llm.service.js";
import {
  buildCareerChatSystemPrompt,
  buildJdParserPrompts,
} from "./ai.prompt.js";
import { parsedJdOutputSchema } from "./ai.schema.js";
import { ensureApplicationResumeIndexed } from "../knowledge/knowledge.service.js";
import { retrieveRelevantChunks } from "../knowledge/retrieval.service.js";

const CONTEXT_WINDOW_LIMIT = 20;
const AUTO_TITLE_MAX_LENGTH = 60;

const applicationSummarySelect = {
  application_id: true,
  company_name: true,
  position: true,
  status: true,
  is_deleted: true,
};

function sanitizeApplicationSummary(application) {
  if (!application || application.is_deleted) {
    return null;
  }

  return {
    application_id: application.application_id,
    company_name: application.company_name,
    position: application.position,
    status: application.status,
  };
}

function buildAutoTitle(content) {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= AUTO_TITLE_MAX_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, AUTO_TITLE_MAX_LENGTH - 3)}...`;
}

async function findOwnedConversationHelper(conversation_id, user_id, selectExtra = {}) {
  const conversation = await prisma.conversation.findFirst({
    where: {
      conversation_id,
      user_id,
    },
    ...selectExtra,
  });

  if (!conversation) {
    throw new AppError("Conversation not found", 404, "CONVERSATION_NOT_FOUND");
  }

  return conversation;
}

/**
 * Create a new AI conversation for the authenticated user.
 * If application_id is provided, verifies ownership before linking.
 */
const createConversationService = async (user_id, data = {}) => {
  const { title, application_id } = data;

  if (application_id !== undefined) {
    // IDOR check: ensure the referenced application exists, isn't soft-deleted, and belongs to this user
    const application = await prisma.application.findFirst({
      where: {
        application_id,
        user_id,
        is_deleted: false,
      },
      select: {
        application_id: true,
      },
    });

    if (!application) {
      throw new AppError("Application not found", 404, "APPLICATION_NOT_FOUND");
    }
  }

  const conversation = await prisma.conversation.create({
    data: {
      user_id,
      ...(title ? { title } : {}),
      ...(application_id !== undefined ? { application_id } : {}),
    },
    include: {
      application: {
        select: applicationSummarySelect,
      },
    },
  });

  return {
    ...conversation,
    application: sanitizeApplicationSummary(conversation.application),
  };
};

/**
 * List conversations belonging to the authenticated user, ordered by latest activity.
 */
const getConversationsService = async (user_id, query = {}) => {
  const where = {
    user_id,
  };

  if (query.application_id !== undefined) {
    where.application_id = query.application_id;
  }

  const conversations = await prisma.conversation.findMany({
    where,
    orderBy: [{ updated_at: "desc" }, { conversation_id: "desc" }],
    include: {
      application: {
        select: applicationSummarySelect,
      },
      _count: {
        select: {
          messages: true,
        },
      },
    },
  });

  return conversations.map((conv) => ({
    ...conv,
    application: sanitizeApplicationSummary(conv.application),
  }));
};

/**
 * Get a single conversation with its full ordered message history.
 */
const getConversationByIdService = async (conversation_id, user_id) => {
  const conversation = await findOwnedConversationHelper(conversation_id, user_id, {
    include: {
      application: {
        select: applicationSummarySelect,
      },
      messages: {
        orderBy: [{ created_at: "asc" }, { message_id: "asc" }],
      },
    },
  });

  return {
    ...conversation,
    application: sanitizeApplicationSummary(conversation.application),
  };
};

/**
 * Rename a conversation owned by the authenticated user.
 */
const updateConversationService = async (conversation_id, user_id, data) => {
  await findOwnedConversationHelper(conversation_id, user_id, {
    select: { conversation_id: true },
  });

  const updated = await prisma.conversation.update({
    where: {
      conversation_id,
    },
    data: {
      title: data.title,
    },
    include: {
      application: {
        select: applicationSummarySelect,
      },
    },
  });

  return {
    ...updated,
    application: sanitizeApplicationSummary(updated.application),
  };
};

/**
 * Delete a conversation (messages cascade automatically via Prisma schema).
 */
const deleteConversationService = async (conversation_id, user_id) => {
  await findOwnedConversationHelper(conversation_id, user_id, {
    select: { conversation_id: true },
  });

  await prisma.conversation.delete({
    where: {
      conversation_id,
    },
  });
};

/**
 * Send a user message, optionally retrieve relevant RAG chunks,
 * call Gemini with recent conversation history, and persist both messages + citations atomically.
 */
const sendMessageService = async (user, conversation_id, content, options = {}) => {
  const { use_rag = true, document_ids } = options;

  const conversation = await findOwnedConversationHelper(conversation_id, user.user_id, {
    include: {
      application: {
        select: {
          application_id: true,
          company_name: true,
          position: true,
          status: true,
          apply_date: true,
          notes: true,
          job_description: true,
          resume_url: true,
          is_deleted: true,
        },
      },
    },
  });

  // Fetch the latest N messages for context window management, then reverse to chronological order
  const recentMessagesDesc = await prisma.message.findMany({
    where: { conversation_id },
    orderBy: [{ created_at: "desc" }, { message_id: "desc" }],
    take: CONTEXT_WINDOW_LIMIT,
    select: {
      role: true,
      content: true,
    },
  });

  const recentMessages = recentMessagesDesc.reverse();

  const activeApplication =
    conversation.application && !conversation.application.is_deleted
      ? conversation.application
      : null;

  let retrievedChunks = [];
  if (use_rag !== false) {
    try {
      if (activeApplication?.resume_url) {
        await ensureApplicationResumeIndexed(user.user_id, activeApplication);
      }

      const readyDocsCount = await prisma.document.count({
        where: {
          user_id: user.user_id,
          status: "READY",
        },
      });

      if (readyDocsCount > 0) {
        const retrieval = await retrieveRelevantChunks({
          userId: user.user_id,
          query: content,
          applicationId: activeApplication?.application_id ?? null,
          documentIds: document_ids,
        });
        retrievedChunks = retrieval.chunks || [];
      }
    } catch (retrievalError) {
      // Fail-open: keep Career Assistant responsive even if vector retrieval encounters a transient error
      console.warn("RAG retrieval skipped:", retrievalError?.message);
    }
  }

  const citations = retrievedChunks.map((chunk, index) => ({
    source_index: index + 1,
    chunk_id: chunk.chunk_id,
    document_id: chunk.document_id,
    document_title: chunk.document_title,
    file_name: chunk.file_name,
    doc_type: chunk.doc_type,
    page: chunk.metadata?.page ?? null,
    similarity: chunk.similarity,
    excerpt:
      chunk.content.length > 180
        ? `${chunk.content.slice(0, 177).trimEnd()}...`
        : chunk.content,
  }));

  const systemPrompt = buildCareerChatSystemPrompt({
    user,
    application: activeApplication,
    retrievedChunks,
  });

  // Call LLM before writing to DB so failed AI calls never leave orphan USER messages
  const aiResult = await generateChatResponse({
    systemPrompt,
    messages: [...recentMessages, { role: "USER", content }],
  });

  const shouldAutoTitle =
    recentMessages.length === 0 && conversation.title === "New Chat";

  const { userMessage, assistantMessage, updatedConversation } =
    await prisma.$transaction(async (tx) => {
      const createdUserMsg = await tx.message.create({
        data: {
          conversation_id,
          role: "USER",
          content,
        },
      });

      const createdAssistantMsg = await tx.message.create({
        data: {
          conversation_id,
          role: "ASSISTANT",
          content: aiResult.text,
          model: aiResult.model,
          prompt_tokens: aiResult.promptTokens,
          completion_tokens: aiResult.completionTokens,
          ...(citations.length > 0 ? { metadata: { citations } } : {}),
        },
      });

      const savedConversation = await tx.conversation.update({
        where: { conversation_id },
        data: {
          updated_at: new Date(),
          ...(shouldAutoTitle ? { title: buildAutoTitle(content) } : {}),
        },
        select: {
          conversation_id: true,
          title: true,
          application_id: true,
          updated_at: true,
        },
      });

      return {
        userMessage: createdUserMsg,
        assistantMessage: createdAssistantMsg,
        updatedConversation: savedConversation,
      };
    });

  return {
    conversation: updatedConversation,
    userMessage,
    assistantMessage,
  };
};

/**
 * Parse raw Job Description text into structured JSON validated by Zod.
 */
const parseJdService = async (jdText) => {
  const { systemPrompt, userPrompt } = buildJdParserPrompts(jdText);

  const result = await generateStructuredOutput({
    systemPrompt,
    prompt: userPrompt,
    schema: parsedJdOutputSchema,
    temperature: 0.1,
  });

  return {
    parsed: result.data,
    meta: {
      model: result.model,
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
    },
  };
};

export {
  createConversationService,
  getConversationsService,
  getConversationByIdService,
  updateConversationService,
  deleteConversationService,
  sendMessageService,
  parseJdService,
};
