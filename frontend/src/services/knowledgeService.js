import http from "./http";

export async function getDocumentsApi(params = {}) {
  const response = await http.get("/knowledge/documents", { params });
  return response.data;
}

export async function getDocumentByIdApi(documentId) {
  const response = await http.get(`/knowledge/documents/${documentId}`);
  return response.data;
}

export async function uploadDocumentApi(formData) {
  const response = await http.post("/knowledge/documents", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
}

export async function deleteDocumentApi(documentId) {
  const response = await http.delete(`/knowledge/documents/${documentId}`);
  return response.data;
}

export async function searchKnowledgeApi(payload) {
  const response = await http.post("/knowledge/search", payload);
  return response.data;
}
