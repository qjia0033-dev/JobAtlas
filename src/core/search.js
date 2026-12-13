const segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
const MAX_CHUNKS = 50_000;
const fail = message => { throw new TypeError(`RAG 检索参数无效：${message}`); };
const nonempty = value => typeof value === 'string' && !!value.trim();
export function ragTokens(text) {
  if (typeof text !== 'string') fail('检索文字必须是字符串');
  return [...segmenter.segment(text.normalize('NFKC').toLocaleLowerCase('en-US'))]
    .filter(part => part.isWordLike).map(part => part.segment);
}

function scoreBm25(queryTerms, rows) {
  const averageLength = rows.reduce((sum, row) => sum + row.length, 0) / rows.length;
  const postings = new Map();
  for (const row of rows) for (const [term, frequency] of row.frequencies) {
    if (!queryTerms.has(term)) continue;
    if (!postings.has(term)) postings.set(term, []);
    postings.get(term).push({ row, frequency });
  }
  const inverse = count => Math.log(1 + (rows.length - count + 0.5) / (count + 0.5));
  for (const matches of postings.values()) {
    const idf = inverse(matches.length);
    for (const { row, frequency } of matches) {
      row.bm25 += idf * (frequency * 2.2) / (frequency + 1.2 * (0.25 + 0.75 * row.length / averageLength));
      row.matchedInformation = (row.matchedInformation || 0) + idf;
    }
  }
  // Query terms no row contains still count as information the match failed to explain.
  return [...queryTerms].reduce((sum, term) => sum + inverse(postings.get(term)?.length || 0), 0);
}

/** The same standard BM25, without embeddings, for small public practice banks. */
export function rankLexicalDocuments(query, documents, k = 8) {
  if (!nonempty(query) || !Array.isArray(documents) || documents.length > MAX_CHUNKS || !Number.isInteger(k) || k < 1 || k > 50)
    fail('字面检索参数无效');
  const ids = new Set();
  const rows = documents.map(document => {
    if (!nonempty(document.id) || !nonempty(document.text) || ids.has(document.id)) fail('字面资料缺少正文或编号重复');
    ids.add(document.id);
    const terms = ragTokens(document.text), frequencies = new Map();
    for (const term of terms) frequencies.set(term, (frequencies.get(term) || 0) + 1);
    return { document, frequencies, length: terms.length, bm25: 0 };
  });
  if (!rows.length) return [];
  scoreBm25(new Set(ragTokens(query)), rows);
  return rows.filter(row => row.bm25 > 0).sort((a,b) => b.bm25 - a.bm25 || a.document.id.localeCompare(b.document.id))
    .slice(0,k).map(row => ({ ...row.document, score: row.bm25 }));
}
