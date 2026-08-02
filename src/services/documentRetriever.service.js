import OpenAI from "openai";

import DocumentChunk from "../models/documentChunk.model.js";

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

const EMBEDDING_MODEL =
  "text-embedding-3-small";

/**
 * ==========================================
 * 🔥 DevU AI Document Retriever (RAG)
 * ==========================================
 *
 * Features
 * ----------
 * ✅ Semantic search
 * ✅ Cosine similarity
 * ✅ Top-K retrieval
 * ✅ User isolation
 * ✅ Returns best context
 * ==========================================
 */

/**
 * ------------------------------------------
 * Generate query embedding
 * ------------------------------------------
 */

async function embedQuery(query) {

  const response =
    await openai.embeddings.create({

      model:
        EMBEDDING_MODEL,

      input:
        query.substring(0, 8000),

    });

  return (
    response.data?.[0]?.embedding ||
    []
  );

}

/**
 * ------------------------------------------
 * Cosine similarity
 * ------------------------------------------
 */

function cosineSimilarity(a, b) {

  if (
    !a ||
    !b ||
    a.length !== b.length
  ) {
    return -1;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (
    let i = 0;
    i < a.length;
    i++
  ) {

    dot += a[i] * b[i];

    normA += a[i] * a[i];

    normB += b[i] * b[i];

  }

  if (
    normA === 0 ||
    normB === 0
  ) {
    return -1;
  }

  return (
    dot /
    (
      Math.sqrt(normA) *
      Math.sqrt(normB)
    )
  );

}

/**
 * ------------------------------------------
 * Retrieve relevant chunks
 * ------------------------------------------
 */

export async function retrieveChunks({

  userId,

  question,

  limit = 5,

}) {

  if (!question) {

    return [];

  }

  const queryEmbedding =
    await embedQuery(question);

  const chunks =
    await DocumentChunk.find({

      userId,

      indexed: true,

    }).lean();

  const ranked =
    chunks

      .map((chunk) => ({

        ...chunk,

        score:
          cosineSimilarity(

            queryEmbedding,

            chunk.embedding

          ),

      }))

      .filter(

        (c) =>
          c.score > 0.25

      )

      .sort(

        (a, b) =>
          b.score - a.score

      )

      .slice(0, limit);

  return ranked;

}

/**
 * ------------------------------------------
 * Build AI context
 * ------------------------------------------
 */

export async function getDocumentContext({

  userId,

  question,

  limit = 5,

}) {

  const chunks =
    await retrieveChunks({

      userId,

      question,

      limit,

    });

  if (
    chunks.length === 0
  ) {

    return "";

  }

  return chunks

    .map(

      (c, i) =>

`Document ${i + 1}

${c.text}`

    )

    .join("\n\n----------------\n\n");

}

/**
 * ------------------------------------------
 * Check if user has documents
 * ------------------------------------------
 */

export async function hasIndexedDocuments(
  userId
) {

  const total =
    await DocumentChunk.countDocuments({

      userId,

      indexed: true,

    });

  return total > 0;

}

/**
 * ------------------------------------------
 * Get statistics
 * ------------------------------------------
 */

export async function getDocumentStats(
  userId
) {

  const total =
    await DocumentChunk.countDocuments({

      userId,

    });

  const indexed =
    await DocumentChunk.countDocuments({

      userId,

      indexed: true,

    });

  return {

    totalChunks:
      total,

    indexedChunks:
      indexed,

  };

}