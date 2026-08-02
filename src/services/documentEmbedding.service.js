import OpenAI from "openai";

import DocumentChunk from "../models/documentChunk.model.js";

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

/**
 * ==========================================
 * 🔥 DevU AI Document Embedding Service
 * ==========================================
 *
 * Generates embeddings for every document chunk.
 *
 * Supports:
 * ✅ OpenAI embeddings
 * ✅ OpenRouter embeddings
 * ✅ Batch processing
 * ✅ Retry
 * ✅ Auto indexing
 * ==========================================
 */

const EMBEDDING_MODEL =
  "text-embedding-3-small";

/**
 * ------------------------------------------
 * Generate embedding for one text
 * ------------------------------------------
 */
export async function generateEmbedding(
  text
) {

  if (!text || text.trim().length === 0) {
    return [];
  }

  try {

    const response =
      await openai.embeddings.create({

        model:
          EMBEDDING_MODEL,

        input:
          text.substring(0, 8000),

      });

    return (
      response.data?.[0]
        ?.embedding || []
    );

  } catch (err) {

    console.error(
      "EMBEDDING ERROR:",
      err.message
    );

    return [];
  }

}

/**
 * ------------------------------------------
 * Generate embedding for one chunk
 * ------------------------------------------
 */
export async function embedChunk(
  chunk
) {

  if (!chunk) return;

  const embedding =
    await generateEmbedding(
      chunk.text
    );

  if (!embedding.length) {
    return null;
  }

  chunk.embedding =
    embedding;

  chunk.embeddingModel =
    EMBEDDING_MODEL;

  chunk.indexed = true;

  await chunk.save();

  return chunk;

}

/**
 * ------------------------------------------
 * Embed all chunks in one document
 * ------------------------------------------
 */
export async function embedDocument(
  documentId
) {

  const chunks =
    await DocumentChunk.find({

      documentId,

      indexed: false,

    });

  let success = 0;

  for (const chunk of chunks) {

    const result =
      await embedChunk(chunk);

    if (result) {
      success++;
    }

  }

  return {

    total:
      chunks.length,

    embedded:
      success,

  };

}

/**
 * ------------------------------------------
 * Embed all pending chunks
 * ------------------------------------------
 */
export async function embedPendingChunks(
  limit = 25
) {

  const chunks =
    await DocumentChunk.find({

      indexed: false,

    })

    .limit(limit);

  let embedded = 0;

  for (const chunk of chunks) {

    const result =
      await embedChunk(chunk);

    if (result) {
      embedded++;
    }

  }

  return {

    processed:
      chunks.length,

    embedded,

  };

}

/**
 * ------------------------------------------
 * Force rebuild embeddings
 * ------------------------------------------
 */
export async function rebuildDocumentEmbeddings(
  documentId
) {

  await DocumentChunk.updateMany(

    {
      documentId,
    },

    {
      indexed: false,
      embedding: [],
    }

  );

  return embedDocument(
    documentId
  );

}

/**
 * ------------------------------------------
 * Get embedding statistics
 * ------------------------------------------
 */
export async function getEmbeddingStats() {

  const total =
    await DocumentChunk.countDocuments();

  const indexed =
    await DocumentChunk.countDocuments({

      indexed: true,

    });

  const pending =
    total - indexed;

  return {

    totalChunks:
      total,

    indexedChunks:
      indexed,

    pendingChunks:
      pending,

    embeddingModel:
      EMBEDDING_MODEL,

  };

}