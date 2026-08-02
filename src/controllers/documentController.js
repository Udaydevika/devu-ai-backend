import {
  extractTextFromFile,
  summarizeDocument,
} from "../services/documentService.js";
import { indexDocument } from "../services/documentIndexer.service.js";

/**
 * ==========================================
 * 🔥 DevU AI DOCUMENT CONTROLLER
 * ==========================================
 */

export const handleDocumentUpload = async (req, res) => {
  try {
    const file = req.file;

    if (!file) {
      return res.status(400).json({
        success: false,
        error: "No file uploaded",
      });
    }

    console.log(
      "📄 Document received:",
      file.originalname
    );

    // ✅ EXTRACT TEXT FROM BUFFER
    const text = await extractTextFromFile(
  file.buffer,
  file.mimetype
);

// ===============================
// 🔥 INDEX DOCUMENT FOR RAG
// ===============================

const userId = req.userId || req.body.userId;

if (userId) {
  try {

    await indexDocument({
      userId,
      fileName: file.originalname,
      text,
    });

    console.log(
      "✅ Document indexed:",
      file.originalname
    );

  } catch (err) {

    console.error(
      "DOCUMENT INDEX ERROR:",
      err.message
    );

  }
}

    if (!text || text.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: "No readable text found",
      });
    }

    console.log(
      "📝 Extracted text length:",
      text.length
    );

    // ✅ AI SUMMARY
    const summary = await summarizeDocument(text);

    return res.json({
      success: true,
      type: "document",
      text,
      summary,
    });

  } catch (err) {
    console.error(
      "❌ Document Controller:",
      err.message
    );

    return res.status(500).json({
      success: false,
      error: "Document processing failed",
    });
  }
};