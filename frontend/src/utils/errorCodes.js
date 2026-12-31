// Centralized error code mapping - synchronized with backend error codes
// Backend source: backend/src/utils/AppError.js, auth.middleware.js, auth.service.js, application.service.js, ai.service.js, llm.service.js

export const ERROR_MESSAGES = {
  // Auth errors from auth.middleware.js
  NO_TOKEN: "Your session has expired. Please log in again.",
  TOKEN_EXPIRED: "Your session has expired. Please log in again.",
  INVALID_TOKEN: "Invalid session. Please log in again.",
  USER_NOT_VALID: "Invalid account. Please log in again.",

  // Auth errors from auth.service.js
  EMAIL_EXISTS: "This email is already registered.",
  INVALID_CREDENTIALS: "Invalid email or password.",

  // Application errors from application.service.js
  INVALID_APPLICATION_ID: "Invalid application ID.",
  APPLICATION_NOT_FOUND: "Application not found.",

  // AI errors from ai.service.js & llm.service.js
  CONVERSATION_NOT_FOUND: "Conversation not found.",
  AI_RATE_LIMITED: "AI service is busy, please wait a moment and try again.",
  AI_SERVICE_ERROR: "AI service is temporarily unavailable.",
  AI_EMPTY_RESPONSE: "AI returned an empty response. Please try again.",
  AI_INVALID_JSON: "Could not parse structured AI output. Please try again.",
  AI_SCHEMA_VALIDATION_ERROR: "AI output format was invalid. Please try again.",

  // Knowledge Base / RAG errors from knowledge module
  DOCUMENT_FILE_REQUIRED: "Please choose a PDF file to upload.",
  INVALID_PDF_FILE: "The uploaded PDF file is empty or invalid.",
  PDF_EMPTY_TEXT: "Could not extract readable text from this PDF (scanned image PDFs are not supported).",
  PDF_PARSE_ERROR: "Could not read this PDF file. Please try another PDF.",
  DOCUMENT_NOT_FOUND: "Document not found.",

  // Generic HTTP errors from errorHandler.middleware.js
  BAD_REQUEST: "Invalid request.",
  UNAUTHORIZED: "You are not authorized to perform this action.",
  FORBIDDEN: "You do not have permission to access this resource.",
  NOT_FOUND: "Resource not found.",
  INTERNAL_ERROR: "An error occurred. Please try again.",
}

export const DEFAULT_ERROR_MESSAGE = "An error occurred. Please try again."
