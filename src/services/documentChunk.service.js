import crypto from "crypto";

import DocumentChunk from "../models/documentChunk.model.js";
import { splitIntoChunks } from "../utils/textChunker.js";

/**
 * ==========================================
 * 🔥 DevU AI Document Chunk Service
 * ==========================================
 * Creates and stores chunks for RAG.
 * ==========================================
 */

/**
 * Generate unique document ID
 */
export function createDocumentId(
  userId,
  fileName
) {
  return crypto
    .createHash("sha256")
    .update(
      `${userId}_${fileName}_${Date.now()}`
    )
    .digest("hex");
}

/**
 * Delete old chunks if document is re-uploaded
 */
export async function deleteDocumentChunks(
  userId,
  documentId
) {
  return DocumentChunk.deleteMany({
    userId,
    documentId,
  });
}

/**
 * Save document as chunks
 */
export async function saveDocumentChunks({
  userId,
  fileName,
  mimeType = "",
  text,
  metadata = {},
}) {

  if (!userId) {
    throw new Error("userId required");
  }

  if (!text || text.trim().length < 5) {
    return {
      documentId: null,
      chunkCount: 0,
      chunks: [],
    };
  }

  const documentId =
    createDocumentId(
      userId,
      fileName
    );

  const chunks =
    splitIntoChunks(text);

  const docs = chunks.map((chunk) => ({

    userId,

    documentId,

    fileName,

    mimeType,

    chunkIndex:
      chunk.chunkIndex,

    text:
      chunk.text,

    textLength:
      chunk.text.length,

    embedding: [],

    embeddingModel: "",

    indexed: false,

    metadata,

  }));

  if (docs.length > 0) {
    await DocumentChunk.insertMany(
      docs,
      {
        ordered: false,
      }
    );
  }

  return {

    documentId,

    chunkCount:
      docs.length,

    chunks: docs,

  };
}

/**
 * Get chunks for one document
 */
export async function getDocumentChunks(
  userId,
  documentId
) {

  return DocumentChunk.find({

    userId,

    documentId,

  })

  .sort({
    chunkIndex: 1,
  })

  .lean();

}

/**
 * Get all user documents
 */
export async function getUserDocuments(
  userId
) {

  return DocumentChunk.aggregate([

    {
      $match: {
        userId,
      },
    },

    {
      $group: {

        _id: "$documentId",

        fileName: {
          $first: "$fileName",
        },

        mimeType: {
          $first: "$mimeType",
        },

        chunkCount: {
          $sum: 1,
        },

        uploadedAt: {
          $first: "$createdAt",
        },

      },
    },

    {
      $sort: {
        uploadedAt: -1,
      },
    },

  ]);

}

/**
 * Delete one document
 */
export async function removeDocument(
  userId,
  documentId
) {

  return DocumentChunk.deleteMany({

    userId,

    documentId,

  });

}

/**
 * Get chunks waiting for embeddings
 */
export async function getPendingChunks(
  limit = 50
) {

  return DocumentChunk.find({

    indexed: false,

  })

  .limit(limit);

}

/**
 * Save embedding
 */
export async function saveEmbedding({

  chunkId,

  embedding,

  model,

}) {

  return DocumentChunk.findByIdAndUpdate(

    chunkId,

    {

      embedding,

      embeddingModel: model,

      indexed: true,

    },

    {
      new: true,
    }

  );

}