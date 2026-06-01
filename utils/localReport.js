function safeMetric(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function buildFinalReport(interview, options = {}) {
  const answered = interview.questions.filter(
    (q) =>
      q.answer &&
      q.evaluation &&
      Number.isFinite(Number(q.evaluation.overallScore))
  );
  const evaluations = answered.map((q) => q.evaluation);

  const avg = (key) => {
    if (!evaluations.length) return 0;
    const sum = evaluations.reduce((acc, e) => acc + safeMetric(e[key]), 0);
    return Math.round((sum / evaluations.length) * 10) / 10;
  };

  const metricAverages = {
    accuracy: avg('accuracy'),
    clarity: avg('clarity'),
    depth: avg('depth'),
    relevance: avg('relevance'),
    timeEfficiency: avg('timeEfficiency'),
  };

  const overallAvg =
    evaluations.length > 0
      ? evaluations.reduce((acc, e) => acc + safeMetric(e.overallScore), 0) /
        evaluations.length
      : 0;

  const readinessScore = Math.min(
    100,
    Math.max(0, Math.round(safeMetric(overallAvg) * 10) || 0)
  );

  let hiringReadiness = 'Needs Improvement';
  if (readinessScore >= 75 && overallAvg >= 7) hiringReadiness = 'Strong';
  else if (readinessScore >= 50) hiringReadiness = 'Average';

  if (options.terminatedEarly && overallAvg < 4) {
    hiringReadiness = 'Needs Improvement';
  }

  const metricLabels = {
    accuracy: 'technical accuracy',
    clarity: 'communication clarity',
    depth: 'answer depth',
    relevance: 'role relevance',
    timeEfficiency: 'time management',
  };

  const strengths = [];
  const weaknesses = [];
  const actionableFeedback = [];

  Object.entries(metricAverages).forEach(([key, val]) => {
    const label = metricLabels[key];
    if (val >= 7) strengths.push(`Solid ${label} (${val}/10)`);
    else if (val < 5) {
      weaknesses.push(`${label} needs work (${val}/10)`);
      actionableFeedback.push(
        `Practice improving ${label}: structure answers and use concrete examples.`
      );
    }
  });

  if (!strengths.length && evaluations.length) {
    strengths.push('Completed the mock interview and gained exposure to timed questions.');
  }
  if (!weaknesses.length && overallAvg < 8) {
    weaknesses.push('Room to improve consistency across harder difficulty levels.');
  }
  if (!actionableFeedback.length) {
    actionableFeedback.push(
      'Review fundamentals for your target role and practice 60-second structured answers.'
    );
  }

  const role = interview.selectedRoleTitle || 'your target role';
  const summary = options.terminatedEarly
    ? `Interview ended early for ${role}. Average score ${overallAvg.toFixed(1)}/10 across ${answered.length} answers. Readiness: ${readinessScore}/100.`
    : `Completed mock interview for ${role} (${answered.length} questions). Average ${overallAvg.toFixed(1)}/10. Readiness: ${readinessScore}/100.`;

  return {
    readinessScore,
    hiringReadiness,
    metricAverages,
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    actionableFeedback: actionableFeedback.slice(0, 4),
    summary,
    terminatedEarly: Boolean(options.terminatedEarly),
    terminationReason: options.terminationReason || '',
  };
}

module.exports = { buildFinalReport };
