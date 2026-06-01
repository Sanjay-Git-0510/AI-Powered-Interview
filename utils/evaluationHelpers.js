const SCORE_KEYS = [
  'accuracy',
  'clarity',
  'depth',
  'relevance',
  'timeEfficiency',
];

function toScore(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(10, Math.max(0, n));
}

/**
 * Normalize any Gemini/local payload into a Mongoose-safe evaluation object.
 */
function toEvaluationRecord(raw, options = {}) {
  const { timedOut = false, answer = '' } = options;
  let src = raw && typeof raw === 'object' ? { ...raw } : {};

  const nested = src.evaluation || src.scores || src.metrics;
  if (nested && typeof nested === 'object') {
    src = { ...src, ...nested };
  }

  const scores = {};
  for (const key of SCORE_KEYS) {
    scores[key] = toScore(src[key], 0);
  }

  if (timedOut || !String(answer || '').trim()) {
    scores.timeEfficiency = Math.min(scores.timeEfficiency, 2);
  }

  let overallScore = toScore(src.overallScore, NaN);
  if (!Number.isFinite(overallScore)) {
    overallScore =
      Math.round(
        (SCORE_KEYS.reduce((sum, k) => sum + scores[k], 0) / SCORE_KEYS.length) *
          10
      ) / 10;
  }

  const feedback = String(src.feedback || 'Answer recorded.')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);

  return {
    accuracy: scores.accuracy,
    clarity: scores.clarity,
    depth: scores.depth,
    relevance: scores.relevance,
    timeEfficiency: scores.timeEfficiency,
    overallScore,
    feedback: feedback || 'Answer recorded.',
  };
}

function hasValidEvaluation(evaluation) {
  if (!evaluation || typeof evaluation !== 'object') return false;
  return Number.isFinite(Number(evaluation.overallScore));
}

module.exports = {
  SCORE_KEYS,
  toScore,
  toEvaluationRecord,
  hasValidEvaluation,
};
