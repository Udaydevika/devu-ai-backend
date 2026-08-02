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
 * 🔥 DevU AI Document Indexer
 * ==========================================
 *
 * Features
 * ----------
 * ✅ Automatic chunking
 * ✅ Overlapping chunks
 * ✅ OpenAI embeddings
 * ✅ Duplicate protection
 * ✅ MongoDB storage
 * ==========================================
 */

/**
 * ------------------------------------------
 * Split large text into chunks
 * ------------------------------------------
 */

function splitIntoChunks(
  text,
  chunkSize = 1000,
  overlap = 200
) {

  const clean =
    String(text || "")
      .replace(/\r/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  const chunks = [];

  let start = 0;

  while (start < clean.length) {

    const end =
      Math.min(
        start + chunkSize,
        clean.length
      );

    chunks.push(
      clean.slice(start, end)
    );

    start +=
      chunkSize - overlap;
  }

  return chunks.filter(
    (c) => c.trim().length > 40
  );
}

/**
 * ------------------------------------------
 * Generate embedding
 * ------------------------------------------
 */

async function createEmbedding(
  text
) {

  const response =
    await openai.embeddings.create({

      model:
        EMBEDDING_MODEL,

      input:
        text.substring(0, 8000),

    });

  return (
    response.data?.[0]?.embedding ||
    []
  );

}

/**
 * ------------------------------------------
 * Main Indexer
 * ------------------------------------------
 */

export async function indexDocument({

  userId,

  fileName,

  text,

}) {

  if (
    !userId ||
    !text
  ) {

    return;

  }

  console.log(
    "📄 Indexing:",
    fileName
  );

  // ===================================
  // Remove previous version
  // ===================================

  await DocumentChunk.deleteMany({

    userId,

    fileName,

  });

  const chunks =
    splitIntoChunks(text);

  console.log(
    "📚 Chunks:",
    chunks.length
  );

  for (
    let i = 0;
    i < chunks.length;
    i++
  ) {

    const embedding =
      await createEmbedding(
        chunks[i]
      );

    await DocumentChunk.create({

      userId,

      fileName,

      chunkIndex: i,

      text: chunks[i],

      embedding,

      indexed: true,

    });

    console.log(
      `✅ Chunk ${i + 1}/${chunks.length}`
    );

  }

  console.log(
    "🎉 Document Indexed"
  );

}

/**
 * ------------------------------------------
 * Re-index existing document
 * ------------------------------------------
 */

export async function reindexDocument({

  userId,

  fileName,

  text,

}) {

  await indexDocument({

    userId,

    fileName,

    text,

  });

}

/**
 * ------------------------------------------
 * Delete document
 * ------------------------------------------
 */

export async function deleteIndexedDocument({

  userId,

  fileName,

}) {

  await DocumentChunk.deleteMany({

    userId,

    fileName,

  });

}

/**
 * ------------------------------------------
 * Delete all documents
 * ------------------------------------------
 */

export async function deleteAllDocuments(
  userId
) {

  await DocumentChunk.deleteMany({

    userId,

  });

}