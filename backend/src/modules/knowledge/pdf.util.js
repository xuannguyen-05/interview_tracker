import { extractText, getDocumentProxy } from "unpdf";
import AppError from "../../utils/AppError.js";

/**
 * Extract cleaned text page-by-page from an uploaded PDF Buffer.
 * @param {Buffer} buffer
 * @returns {Promise<{ totalPages: number, pages: Array<{ pageNumber: number, text: string }> }>}
 */
export async function extractPagesFromPdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError("PDF file buffer is empty", 400, "INVALID_PDF_FILE");
  }

  let pdf;
  try {
    // Copy the Node Buffer into a standalone Uint8Array so PDF.js worker transfer
    // never mutates or detaches the original buffer needed for storage upload.
    pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { totalPages, text } = await extractText(pdf, { mergePages: false });

    const rawPages = Array.isArray(text) ? text : [text];
    const pages = rawPages
      .map((pageText, index) => ({
        pageNumber: index + 1,
        text: String(pageText || "")
          .replaceAll("\u0000", "")
          .trim(),
      }))
      .filter((page) => page.text.length > 0);

    if (pages.length === 0) {
      throw new AppError(
        "Could not extract readable text from this PDF (scanned image PDFs are not supported)",
        400,
        "PDF_EMPTY_TEXT"
      );
    }

    return {
      totalPages: totalPages ?? rawPages.length,
      pages,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    throw new AppError("Failed to parse PDF file", 400, "PDF_PARSE_ERROR");
  } finally {
    await pdf?.loadingTask?.destroy?.().catch(() => {});
  }
}
