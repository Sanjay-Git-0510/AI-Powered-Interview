const { QUESTION_TIME_LIMIT_SECONDS: QUESTION_TIME_LIMIT } = require('./constants');

function round1(n) {
  return Math.round(n * 10) / 10;
}

function clamp(n, min = 0, max = 10) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Instant local scoring — no API wait. Good proxy for time/effort; Gemini not required per answer.
 */
function scoreAnswerLocally({
  answer,
  responseTimeSeconds,
  timedOut,
  difficulty,
}) {
  const text = (answer || '').trim();
  const words = text ? text.split(/\s+/).length : 0;
  const empty = !text || text.startsWith('(No answer');

  let timeEfficiency = 10;
  if (timedOut || empty) {
    timeEfficiency = empty ? 1 : 2;
  } else if (responseTimeSeconds > QUESTION_TIME_LIMIT) {
    timeEfficiency = 3;
  } else if (responseTimeSeconds > 75) {
    timeEfficiency = 5;
  } else if (responseTimeSeconds > 55) {
    timeEfficiency = 7;
  } else if (responseTimeSeconds > 40) {
    timeEfficiency = 8.5;
  }

  let content = 4;
  if (words >= 100) content = 8;
  else if (words >= 60) content = 7;
  else if (words >= 35) content = 6;
  else if (words >= 18) content = 5;
  else if (words >= 8) content = 4;
  else content = 2.5;

  const diffMod = { Easy: 0.3, Medium: 0, Hard: -0.2 }[difficulty] || 0;
  content = clamp(content + diffMod);

  const accuracy = clamp(content + (words > 25 ? 0.3 : -0.5));
  const clarity = clamp(content + (words > 20 && words < 120 ? 0.5 : -0.3));
  const depth = clamp(content + (words > 45 ? 0.6 : words > 25 ? 0 : -0.8));
  const relevance = clamp(content);

  const overallScore = round1(
    (accuracy + clarity + depth + relevance + timeEfficiency) / 5
  );

  let feedback = 'Answer recorded.';
  if (timedOut || empty) {
    feedback =
      `Time ran out or answer was empty. Aim for a structured response within ${QUESTION_TIME_LIMIT} seconds.`;
  } else if (overallScore >= 7.5) {
    feedback = 'Strong response — good detail and pacing. Keep using concrete examples.';
  } else if (overallScore >= 5.5) {
    feedback =
      'Decent start. Add more specific technical detail and tighten your structure.';
  } else {
    feedback =
      'Expand your answer with examples, trade-offs, or steps you would take in practice.';
  }

  return {
    accuracy: round1(accuracy),
    clarity: round1(clarity),
    depth: round1(depth),
    relevance: round1(relevance),
    timeEfficiency: round1(timeEfficiency),
    overallScore,
    feedback,
  };
}

module.exports = { scoreAnswerLocally, QUESTION_TIME_LIMIT };
