import http from "./http";

export async function getConversationsApi(params = {}) {
  const response = await http.get("/ai/conversations", { params });
  return response.data;
}

export async function getConversationByIdApi(conversationId) {
  const response = await http.get(`/ai/conversations/${conversationId}`);
  return response.data;
}

export async function createConversationApi(payload = {}) {
  const response = await http.post("/ai/conversations", payload);
  return response.data;
}

export async function updateConversationTitleApi(conversationId, title) {
  const response = await http.patch(`/ai/conversations/${conversationId}`, {
    title,
  });
  return response.data;
}

export async function deleteConversationApi(conversationId) {
  const response = await http.delete(`/ai/conversations/${conversationId}`);
  return response.data;
}

export async function sendMessageApi(conversationId, content, options = {}) {
  const response = await http.post(`/ai/conversations/${conversationId}/messages`, {
    content,
    ...options,
  });
  return response.data;
}

export async function parseJdApi(jd_text) {
  const response = await http.post("/ai/parse-jd", { jd_text });
  return response.data;
}
