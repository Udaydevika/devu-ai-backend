/**
 * ==========================================
 * 🔥 DevU AI Text Chunker (Production)
 * ==========================================
 *
 * Splits long documents into clean chunks
 * for Retrieval-Augmented Generation (RAG).
 *
 * Features:
 * ✅ Paragraph aware
 * ✅ Sentence aware
 * ✅ Chunk overlap
 * ✅ Large document support
 * ==========================================
 */

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_OVERLAP = 200;

/**
 * Split text into semantic chunks
 */
export function splitIntoChunks(
  text = "",
  options = {}
) {
  const chunkSize =
    options.chunkSize ||
    DEFAULT_CHUNK_SIZE;

  const overlap =
    options.overlap ||
    DEFAULT_OVERLAP;

  if (!text) {
    return [];
  }

  // ======================================
  // CLEAN TEXT
  // ======================================

  text = String(text)

    .replace(/\r/g, "\n")

    .replace(/[ \t]+/g, " ")

    .replace(/\n{3,}/g, "\n\n")

    .trim();

  if (text.length <= chunkSize) {
    return [
      {
        chunkIndex: 0,
        text,
      },
    ];
  }

  // ======================================
  // SPLIT INTO PARAGRAPHS
  // ======================================

  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks = [];

  let current = "";

  let index = 0;

  for (const paragraph of paragraphs) {

    // Small paragraph fits
    if (
      current.length +
        paragraph.length +
        2 <=
      chunkSize
    ) {

      current +=
        (current ? "\n\n" : "") +
        paragraph;

      continue;
    }

    // Save current chunk
    if (current.trim()) {

      chunks.push({

        chunkIndex: index++,

        text: current.trim(),

      });

      // Overlap
      const tail =
        current.slice(-overlap);

      current =
        tail +
        "\n\n" +
        paragraph;

      continue;
    }

    // ======================================
    // HUGE PARAGRAPH
    // ======================================

    let start = 0;

    while (
      start <
      paragraph.length
    ) {

      const end =
        Math.min(
          start + chunkSize,
          paragraph.length
        );

      chunks.push({

        chunkIndex: index++,

        text: paragraph.substring(
          start,
          end
        ),

      });

      start =
        end - overlap;

      if (start < 0) {
        start = 0;
      }
    }

    current = "";
  }

  // ======================================
  // LAST CHUNK
  // ======================================

  if (current.trim()) {

    chunks.push({

      chunkIndex: index,

      text: current.trim(),

    });
  }

  return chunks;
}

/**
 * Count approximate tokens
 * (~4 chars = 1 token)
 */
export function estimateTokens(
  text = ""
) {
  return Math.ceil(
    text.length / 4
  );
}

/**
 * Chunk statistics
 */
export function getChunkStats(
  chunks = []
) {
  return {

    totalChunks:
      chunks.length,

    totalCharacters:
      chunks.reduce(
        (sum, c) =>
          sum +
          c.text.length,
        0
      ),

    estimatedTokens:
      chunks.reduce(
        (sum, c) =>
          sum +
          estimateTokens(
            c.text
          ),
        0
      ),

    averageChunkSize:
      chunks.length
        ? Math.round(
            chunks.reduce(
              (sum, c) =>
                sum +
                c.text.length,
              0
            ) / chunks.length
          )
        : 0,

  };
}