/* ============================================================
   nlpEngine.js
   A small, dependency-free "study engine" that works entirely
   client-side. No LLM API is called — instead it uses classic,
   explainable NLP techniques:

     - Sentence + word tokenization
     - Stopword filtering
     - TF-IDF vectors per sentence
     - Cosine similarity for question answering / retrieval
     - Frequency-weighted sentence scoring for summarization
     - Keyword extraction for key points
     - Template-based MCQ generation from top sentences

   Everything operates on plain text extracted from the PDF(s).
   ============================================================ */

const StudyEngine = (() => {

  const STOPWORDS = new Set(`a about above after again against all am an and any are aren't as at be because been before being below between both but by can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself let's me more most mustn't my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't she she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those through to too under until up very was wasn't we we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's with won't would wouldn't you you'd you'll you're you've your yours yourself yourselves also thus however therefore into onto upon`.split(/\s+/));

  // ---------- Tokenization ----------

  function splitSentences(text) {
    const cleaned = text.replace(/\s+/g, ' ').trim();
    // split on sentence terminators, keep reasonable length sentences only
    const raw = cleaned.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [];
    return raw
      .map(s => s.trim())
      .filter(s => s.length > 25 && s.split(' ').length > 4);
  }

  function words(text) {
    return (text.toLowerCase().match(/[a-z0-9']+/g) || []);
  }

  function contentWords(text) {
    return words(text).filter(w => !STOPWORDS.has(w) && w.length > 2);
  }

  // ---------- TF-IDF ----------

  function buildCorpus(sentences) {
    const df = new Map(); // document frequency per term
    const sentTerms = sentences.map(s => contentWords(s));

    sentTerms.forEach(terms => {
      new Set(terms).forEach(t => df.set(t, (df.get(t) || 0) + 1));
    });

    const N = sentences.length;
    const idf = new Map();
    df.forEach((count, term) => {
      idf.set(term, Math.log((N + 1) / (count + 1)) + 1);
    });

    const vectors = sentTerms.map(terms => {
      const tf = new Map();
      terms.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
      const vec = new Map();
      tf.forEach((count, term) => {
        vec.set(term, (count / terms.length) * (idf.get(term) || 1));
      });
      return vec;
    });

    return { idf, vectors, sentTerms };
  }

  function vectorize(text, idf) {
    const terms = contentWords(text);
    const tf = new Map();
    terms.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
    const vec = new Map();
    tf.forEach((count, term) => {
      if (idf.has(term)) vec.set(term, (count / terms.length) * idf.get(term));
    });
    return vec;
  }

  function cosineSim(a, b) {
    let dot = 0, normA = 0, normB = 0;
    a.forEach((val, key) => {
      normA += val * val;
      if (b.has(key)) dot += val * b.get(key);
    });
    b.forEach(val => { normB += val * val; });
    if (normA === 0 || normB === 0) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  // ---------- Document model ----------

  function buildDocument(rawText) {
    const sentences = splitSentences(rawText);
    const corpus = buildCorpus(sentences);
    return { sentences, ...corpus };
  }

  // ---------- Question Answering (retrieval-based) ----------

  function answerQuestion(doc, question, topK = 3) {
    if (!doc.sentences.length) {
      return { found: false, message: "No document text available yet." };
    }
    const qVec = vectorize(question, doc.idf);
    const scored = doc.vectors.map((vec, i) => ({
      i, score: cosineSim(qVec, vec)
    })).sort((a, b) => b.score - a.score);

    const top = scored.slice(0, topK).filter(s => s.score > 0.03);

    if (!top.length) {
      return {
        found: false,
        message: "I couldn't find a passage in the document that closely matches that question. Try rephrasing, or ask about a term that appears in the text."
      };
    }

    top.sort((a, b) => a.i - b.i);
    const passage = top.map(t => doc.sentences[t.i]).join(' ');
    const confidence = Math.round(top[0].score * 100) / 100;

    return {
      found: true,
      answer: passage,
      confidence,
      sentenceIndexes: top.map(t => t.i)
    };
  }

  // ---------- Summarization (frequency-weighted extractive) ----------

  function summarize(doc, ratio = 0.18, minSentences = 3, maxSentences = 10) {
    if (!doc.sentences.length) return [];
    const n = Math.min(maxSentences, Math.max(minSentences, Math.round(doc.sentences.length * ratio)));

    const scores = doc.vectors.map((vec, i) => {
      let sum = 0;
      vec.forEach(v => sum += v);
      // slight boost for sentences near the start (topic sentences)
      const positionBoost = i < doc.sentences.length * 0.15 ? 1.15 : 1;
      return { i, score: (sum / Math.max(1, vec.size)) * positionBoost };
    });

    const top = scores.sort((a, b) => b.score - a.score).slice(0, n)
      .sort((a, b) => a.i - b.i);

    return top.map(t => doc.sentences[t.i]);
  }

  // ---------- Key point / keyword extraction ----------

  function extractKeyPoints(doc, count = 8) {
    if (!doc.sentences.length) return [];
    // aggregate term weights across whole doc to find global keywords
    const termScore = new Map();
    doc.vectors.forEach(vec => {
      vec.forEach((val, term) => {
        termScore.set(term, (termScore.get(term) || 0) + val);
      });
    });
    const topTerms = [...termScore.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([t]) => t);
    const topTermSet = new Set(topTerms);

    // score sentences by how many top-terms (unique) they contain, prefer shorter/denser ones
    const scored = doc.sentences.map((s, i) => {
      const terms = doc.sentTerms[i];
      const hits = new Set(terms.filter(t => topTermSet.has(t)));
      const density = hits.size / Math.max(6, terms.length);
      return { i, score: hits.size + density };
    }).sort((a, b) => b.score - a.score);

    const chosen = [];
    const usedStarts = new Set();
    for (const s of scored) {
      if (chosen.length >= count) break;
      const text = doc.sentences[s.i];
      const key = text.slice(0, 24);
      if (usedStarts.has(key)) continue;
      usedStarts.add(key);
      chosen.push(text);
    }
    return chosen;
  }

  // ---------- Quiz generation ----------

  function pickDistractors(correct, pool, count) {
    const options = pool.filter(w => w !== correct);
    const shuffled = options.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  function generateQuiz(doc, count = 6) {
    if (!doc.sentences.length) return [];

    // global keyword pool for distractors
    const termScore = new Map();
    doc.vectors.forEach(vec => vec.forEach((val, term) => {
      termScore.set(term, (termScore.get(term) || 0) + val);
    }));
    const keywordPool = [...termScore.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 60)
      .map(([t]) => t)
      .filter(t => t.length > 3);

    // candidate sentences: reasonably short, content-rich
    const candidates = doc.sentences
      .map((s, i) => ({ s, i, terms: doc.sentTerms[i] }))
      .filter(c => c.s.split(' ').length <= 32 && c.terms.length >= 5);

    const shuffledCandidates = [...candidates].sort(() => Math.random() - 0.5);

    const quiz = [];
    const usedTerms = new Set();

    for (const c of shuffledCandidates) {
      if (quiz.length >= count) break;

      // pick the most salient term in this sentence as the "answer"
      const vec = doc.vectors[c.i];
      let bestTerm = null, bestScore = -1;
      c.terms.forEach(t => {
        const v = vec.get(t) || 0;
        if (v > bestScore && t.length > 3 && !usedTerms.has(t)) {
          bestScore = v; bestTerm = t;
        }
      });
      if (!bestTerm) continue;

      const distractors = pickDistractors(bestTerm, keywordPool, 3);
      if (distractors.length < 3) continue;

      usedTerms.add(bestTerm);

      // build blanked question text (case-insensitive whole word replace, first match)
      const re = new RegExp(`\\b${bestTerm}\\b`, 'i');
      const questionText = c.s.replace(re, '_____');
      if (questionText === c.s) continue; // safety: replacement failed

      const options = [bestTerm, ...distractors].sort(() => Math.random() - 0.5);

      quiz.push({
        question: questionText,
        options,
        answer: bestTerm
      });
    }

    return quiz;
  }

  return {
    buildDocument,
    answerQuestion,
    summarize,
    extractKeyPoints,
    generateQuiz
  };
})();
