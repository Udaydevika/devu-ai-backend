import mongoose from "mongoose";

/**
 * ==========================================
 * 📄 DevU AI Document Chunk Model
 * ==========================================
 * Stores one chunk from an uploaded document.
 * Used for Retrieval-Augmented Generation (RAG)
 * ==========================================
 */

const documentChunkSchema = new mongoose.Schema(
  {
    // ======================================
    // USER
    // ======================================

    userId: {
      type: String,
      required: true,
      index: true,
    },

    // ======================================
    // DOCUMENT
    // ======================================

    documentId: {
      type: String,
      required: true,
      index: true,
    },

    fileName: {
      type: String,
      required: true,
    },

    mimeType: {
      type: String,
      default: "",
    },

    // ======================================
    // CHUNK
    // ======================================

    chunkIndex: {
      type: Number,
      required: true,
    },

    text: {
      type: String,
      required: true,
    },

    textLength: {
      type: Number,
      default: 0,
    },

    // ======================================
    // VECTOR EMBEDDING
    // ======================================

    embedding: {
      type: [Number],
      default: [],
    },

    embeddingModel: {
      type: String,
      default: "",
    },

    // ======================================
    // SEARCH METADATA
    // ======================================

    keywords: {
      type: [String],
      default: [],
    },

    page: {
      type: Number,
      default: 1,
    },

    language: {
      type: String,
      default: "en",
    },

    // ======================================
    // STATUS
    // ======================================

    indexed: {
      type: Boolean,
      default: false,
    },

    metadata: {
      type: Object,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// INDEXES
// ==========================================

documentChunkSchema.index({
  userId: 1,
  documentId: 1,
});

documentChunkSchema.index({
  userId: 1,
  fileName: 1,
});

documentChunkSchema.index({
  documentId: 1,
  chunkIndex: 1,
});

documentChunkSchema.index({
  indexed: 1,
});

// ==========================================
// STATIC HELPERS
// ==========================================

documentChunkSchema.statics.deleteDocument =
function (userId, documentId) {

  return this.deleteMany({
    userId,
    documentId,
  });

};

documentChunkSchema.statics.getDocumentChunks =
function (userId, documentId) {

  return this.find({
    userId,
    documentId,
  }).sort({
    chunkIndex: 1,
  });

};

documentChunkSchema.statics.getUserDocuments =
function (userId) {

  return this.find(
    { userId },
    {
      documentId: 1,
      fileName: 1,
      createdAt: 1,
    }
  );

};

const DocumentChunk = mongoose.model(
  "DocumentChunk",
  documentChunkSchema
);

export default DocumentChunk;