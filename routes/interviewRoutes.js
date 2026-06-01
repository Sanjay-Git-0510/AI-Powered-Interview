const express = require('express');
const multer = require('multer');
const Interview = require('../models/Interview');
const { extractResumeText } = require('../utils/resumeParser');
const {
  callGemini,
  RESUME_JOB_SCHEMA,
  RESUME_SKILLS_SCHEMA,
  JOB_OPTIONS_ONLY_SCHEMA,
  INTERVIEW_QUESTION_SCHEMA,
  EVALUATION_SCHEMA,
  EVALUATION_WITH_NEXT_SCHEMA,
  getModelCandidates,
  isParseError,
  isQuotaError,
  isQuotaBlocked,
  getQuotaStatus,
} = require('../utils/geminiClient');
const { scoreAnswerLocally } = require('../utils/fastScoring');
const {
  toEvaluationRecord,
  hasValidEvaluation,
} = require('../utils/evaluationHelpers');
const { suggestJobsOffline } = require('../utils/offlineResume');
const {
  QUESTION_TYPES,
  buildQuestionEntry,
  getFallbackQuestion,
} = require('../utils/questionHelpers');

function sanitizeAiText(value, maxLen = 500) {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/"/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function mapJobOptions(jobOptions) {
  return (jobOptions || [])
    .filter((o) => o?.title)
    .map((o, i) => ({
      id: o.id || `role-${i + 1}`,
      title: sanitizeAiText(o.title, 120),
      matchScore: Math.min(100, Math.max(0, Number(o.matchScore) || 70)),
      rationale: sanitizeAiText(o.rationale, 200),
      requirements: Array.isArray(o.requirements)
        ? o.requirements.map((r) => sanitizeAiText(r, 120)).slice(0, 6)
        : [],
      description: sanitizeAiText(
        o.description ||
          `Technical role: ${o.title}. Interview focuses on skills matching the candidate resume.`,
        400
      ),
    }))
    .sort((a, b) => b.matchScore - a.matchScore);
}

async function suggestJobsTwoStep(resume) {
  const resumeClip = clip(resume, 4000);
  const skillsPart = await callGemini(
    `Extract up to 8 tech skills and one candidate summary sentence from this resume. No quotes in strings.\n\nRESUME:\n${resumeClip}`,
    {
      maxOutputTokens: 512,
      responseSchema: RESUME_SKILLS_SCHEMA,
      models: getModelCandidates(),
    }
  );

  const jobsPart = await callGemini(
    `Suggest exactly 3 tech job roles for this candidate. Skills: ${(skillsPart.extractedSkills || []).join(', ')}. Summary: ${skillsPart.candidateSummary}. Use plain text only in description (no line breaks, no double quotes). description max 250 chars.\n\nRESUME:\n${resumeClip}`,
    {
      maxOutputTokens: 1536,
      responseSchema: JOB_OPTIONS_ONLY_SCHEMA,
      models: getModelCandidates(),
    }
  );

  const options = mapJobOptions(jobsPart.jobOptions);
  if (!options.length) {
    throw new Error('Could not generate job descriptions from resume');
  }

  return {
    extractedSkills: skillsPart.extractedSkills || [],
    candidateSummary: sanitizeAiText(skillsPart.candidateSummary, 300),
    jobOptions: options,
  };
}
const { clip, interviewContext } = require('../utils/promptHelpers');
const { buildFinalReport } = require('../utils/localReport');
const {
  TOTAL_QUESTIONS,
  getScheduledDifficulty,
  getScheduledQuestionType,
  getInterviewPlanForClient,
} = require('../utils/interviewPlan');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed =
      /\.(pdf|txt|docx)$/i.test(file.originalname) ||
      [
        'application/pdf',
        'text/plain',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ].includes(file.mimetype);
    if (allowed) cb(null, true);
    else cb(new Error('Only PDF, TXT, or DOCX files are allowed'));
  },
});

const { QUESTION_TIME_LIMIT_SECONDS: QUESTION_TIME_LIMIT } = require('../utils/constants');
const STRONG_THRESHOLD = 7;
const WEAK_THRESHOLD = 5;
const EARLY_TERM_THRESHOLD = 3;
const CONSECUTIVE_STRONG_FOR_UPGRADE = 2;
const CONSECUTIVE_LOW_FOR_TERMINATION = 3;

const DIFFICULTY_ORDER = ['Easy', 'Medium', 'Hard'];

async function suggestJobDescriptionsFromResume(resume) {
  const prompt = `Tech recruiter. Return JSON per schema.

Rules:
- Exactly 3 jobOptions (different tech roles).
- Plain text only: NO double-quote characters, NO newlines in any string field.
- description: single paragraph, max 250 characters.
- requirements: exactly 4 short strings.
- matchScore: integer 0-100.

RESUME:
${clip(resume, 4000)}`;

  try {
    const parsed = await callGemini(prompt, {
      maxOutputTokens: 2048,
      responseSchema: RESUME_JOB_SCHEMA,
      models: getModelCandidates(),
    });

    const options = mapJobOptions(parsed.jobOptions);
    if (!options.length) {
      throw new Error('No job options in response');
    }

    return {
      extractedSkills: (parsed.extractedSkills || []).map((s) =>
        sanitizeAiText(s, 80)
      ),
      candidateSummary: sanitizeAiText(parsed.candidateSummary, 300),
      jobOptions: options,
    };
  } catch (err) {
    if (
      isQuotaError(err) ||
      isQuotaBlocked() ||
      err.code === 'QUOTA_COOLDOWN' ||
      isParseError(err) ||
      String(err.message).includes('job options')
    ) {
      console.warn('Resume analyze: using offline job templates —', err.message);
      return suggestJobsOffline(resume);
    }
    throw err;
  }
}

async function analyzeResumeAndJD(resume, jobDescription) {
  const prompt = `Match resume to JD. JSON only.
Skills (max 8) + requirements (max 6) for tech interview.
Resume: ${clip(resume, 1200)}
JD: ${clip(jobDescription, 800)}
{"extractedSkills":[],"alignedRequirements":[]}`;

  return callGemini(prompt, { maxOutputTokens: 256 });
}

function normalizeEvaluation(parsed, timedOut, answer) {
  return toEvaluationRecord(parsed, { timedOut, answer });
}

function backfillMissingEvaluations(interview) {
  for (const q of interview.questions) {
    if (q.answer && !hasValidEvaluation(q.evaluation)) {
      const local = evaluateLocally(
        q.answer,
        q.difficulty,
        q.responseTimeSeconds || 0,
        Boolean(q.timedOut)
      );
      q.evaluation = toEvaluationRecord(local);
    }
  }
}

async function generateQuestion(interview, questionNumber) {
  if (isQuotaBlocked()) {
    return getFallbackQuestion(interview, questionNumber);
  }

  const { skills, role } = interviewContext(interview);
  const scheduledDifficulty = getScheduledDifficulty(questionNumber);
  const questionType = getScheduledQuestionType(questionNumber);
  const prior = interview.questions
    .filter((q) => q.question)
    .slice(-2)
    .map((q) => clip(q.question, 80))
    .join(' | ');

  const prompt = `Generate ONE mock interview question. Role: ${role}. Skills: ${skills}.
Difficulty: ${scheduledDifficulty}. Type: ${questionType}. Question ${questionNumber + 1} of ${TOTAL_QUESTIONS}.
Do not repeat: ${prior || 'none'}.
The question field must be a complete interview question (at least one full sentence).`;

  try {
    const parsed = await callGemini(prompt, {
      maxOutputTokens: 384,
      responseSchema: INTERVIEW_QUESTION_SCHEMA,
      models: getModelCandidates(),
    });
    return { ...parsed, questionType };
  } catch (err) {
    console.warn('generateQuestion AI failed, using fallback:', err.message);
    return getFallbackQuestion(interview, questionNumber);
  }
}

function evaluateLocally(answer, difficulty, responseTimeSeconds, timedOut) {
  return normalizeEvaluation(
    scoreAnswerLocally({
      answer,
      responseTimeSeconds,
      timedOut,
      difficulty,
    }),
    timedOut,
    answer
  );
}

/** No Gemini — instant when quota exhausted */
function evaluateAndAdvanceOffline({
  interview,
  answer,
  difficulty,
  responseTimeSeconds,
  timedOut,
  nextQuestionNumber,
}) {
  return {
    evaluation: evaluateLocally(
      answer,
      difficulty,
      responseTimeSeconds,
      timedOut
    ),
    nextQuestion: getFallbackQuestion(interview, nextQuestionNumber),
  };
}

async function evaluateAnswerOnly({
  interview,
  question,
  answer,
  difficulty,
  responseTimeSeconds,
  timedOut,
}) {
  if (isQuotaBlocked()) {
    return evaluateLocally(answer, difficulty, responseTimeSeconds, timedOut);
  }

  const { skills, role } = interviewContext(interview);
  const timeNote = timedOut
    ? 'TIMEOUT—timeEfficiency 0-2'
    : responseTimeSeconds > QUESTION_TIME_LIMIT
      ? 'late—penalize timeEfficiency'
      : '';

  const prompt = `Score this interview answer 0-10 per metric. Role: ${role}. Skills: ${skills}.
Question [${difficulty}]: ${clip(question, 280)}
Answer (${responseTimeSeconds}s): ${clip(answer || '(empty)', 500)} ${timeNote}
overallScore = average of the five metrics.`;

  try {
    const parsed = await callGemini(prompt, {
      maxOutputTokens: 320,
      responseSchema: EVALUATION_SCHEMA,
      models: getModelCandidates(),
    });
    const normalized = normalizeEvaluation(parsed, timedOut, answer);
    if (!hasValidEvaluation(normalized)) {
      throw new Error('Incomplete evaluation from AI');
    }
    return normalized;
  } catch (err) {
    console.warn('AI evaluate failed, using local scoring:', err.message);
    return evaluateLocally(answer, difficulty, responseTimeSeconds, timedOut);
  }
}

async function evaluateAndAdvance({
  interview,
  question,
  answer,
  difficulty,
  responseTimeSeconds,
  timedOut,
  nextQuestionNumber,
}) {
  if (isQuotaBlocked()) {
    return evaluateAndAdvanceOffline({
      interview,
      answer,
      difficulty,
      responseTimeSeconds,
      timedOut,
      nextQuestionNumber,
    });
  }

  const { skills, role } = interviewContext(interview);
  const questionType = getScheduledQuestionType(nextQuestionNumber);
  const nextDifficulty = getScheduledDifficulty(nextQuestionNumber);
  const timeNote = timedOut
    ? 'TIMEOUT—timeEfficiency 0-2'
    : responseTimeSeconds > QUESTION_TIME_LIMIT
      ? 'late'
      : '';

  const prompt = `Tech interview evaluator. Role: ${role}. Skills: ${skills}.
Score this answer (0-10 each metric). Question [${difficulty}]: ${clip(question, 220)}
Answer (${responseTimeSeconds}s${timeNote ? ', ' + timeNote : ''}): ${clip(answer || '(empty)', 450)}
Then write nextQuestion: ${nextDifficulty} difficulty, ${questionType} type. Full sentence in nextQuestion.question.`;

  try {
    const parsed = await callGemini(prompt, {
      maxOutputTokens: 512,
      responseSchema: EVALUATION_WITH_NEXT_SCHEMA,
      models: getModelCandidates(),
      maxRetriesPerModel: 1,
    });
    const evaluation = normalizeEvaluation(parsed, timedOut, answer);
    return {
      evaluation,
      nextQuestion: parsed.nextQuestion || parsed,
    };
  } catch (err) {
    console.warn('evaluateAndAdvance offline fallback:', err.message);
    return evaluateAndAdvanceOffline({
      interview,
      answer,
      difficulty,
      responseTimeSeconds,
      timedOut,
      nextQuestionNumber,
    });
  }
}

function generateFinalReport(interview, options = {}) {
  return buildFinalReport(interview, options);
}

function adjustDifficulty(current, direction) {
  const idx = DIFFICULTY_ORDER.indexOf(current);
  if (direction === 'up' && idx < DIFFICULTY_ORDER.length - 1) {
    return DIFFICULTY_ORDER[idx + 1];
  }
  if (direction === 'down' && idx > 0) {
    return DIFFICULTY_ORDER[idx - 1];
  }
  return current;
}

function processDifficultyTransition(interview, overallScore) {
  let { currentDifficulty, consecutiveStrongCount, consecutiveWeakCount } =
    interview;

  if (overallScore >= STRONG_THRESHOLD) {
    consecutiveStrongCount += 1;
    consecutiveWeakCount = 0;
    if (consecutiveStrongCount >= CONSECUTIVE_STRONG_FOR_UPGRADE) {
      currentDifficulty = adjustDifficulty(currentDifficulty, 'up');
      consecutiveStrongCount = 0;
    }
  } else if (overallScore < WEAK_THRESHOLD) {
    consecutiveWeakCount += 1;
    consecutiveStrongCount = 0;
    if (consecutiveWeakCount >= 2) {
      currentDifficulty = adjustDifficulty(currentDifficulty, 'down');
      consecutiveWeakCount = 0;
    }
  } else {
    consecutiveStrongCount = 0;
    consecutiveWeakCount = 0;
  }

  return {
    currentDifficulty,
    consecutiveStrongCount,
    consecutiveWeakCount,
  };
}

function checkEarlyTermination(interview, overallScore) {
  let consecutiveLowScoreCount = interview.consecutiveLowScoreCount || 0;

  if (overallScore < EARLY_TERM_THRESHOLD) {
    consecutiveLowScoreCount += 1;
  } else {
    consecutiveLowScoreCount = 0;
  }

  if (consecutiveLowScoreCount >= CONSECUTIVE_LOW_FOR_TERMINATION) {
    return {
      shouldTerminate: true,
      consecutiveLowScoreCount,
      reason:
        'Interview terminated early: cumulative performance fell below baseline (average score below 3/10 for 3 consecutive responses).',
    };
  }

  return { shouldTerminate: false, consecutiveLowScoreCount, reason: '' };
}

function formatActiveQuestion(interview) {
  const current = interview.questions[interview.currentQuestionIndex];
  if (!current) return null;
  return {
    question: current.question,
    difficulty: current.difficulty,
    questionType: current.questionType,
    questionIndex: interview.currentQuestionIndex,
    timeLimitSeconds: interview.questionTimeLimitSeconds,
  };
}

function serializeInterview(interview) {
  const obj = interview.toObject ? interview.toObject() : interview;
  return {
    _id: obj._id,
    status: obj.status,
    currentDifficulty: obj.currentDifficulty,
    currentQuestionIndex: obj.currentQuestionIndex,
    questionTimeLimitSeconds: obj.questionTimeLimitSeconds,
    totalQuestionsAnswered: obj.totalQuestionsAnswered,
    maxQuestions: obj.maxQuestions,
    interviewPlan: getInterviewPlanForClient(),
    aiMode: isQuotaBlocked() ? 'offline' : 'online',
    quotaStatus: getQuotaStatus(),
    activeQuestion: formatActiveQuestion(obj),
    questions: obj.questions.map((q) => ({
      question: q.question,
      difficulty: q.difficulty,
      questionType: q.questionType,
      answer: q.answer,
      responseTimeSeconds: q.responseTimeSeconds,
      timedOut: q.timedOut,
      evaluation: q.evaluation,
    })),
    finalReport: obj.finalReport,
    selectedRoleTitle: obj.selectedRoleTitle,
    startedAt: obj.startedAt,
    endedAt: obj.endedAt,
  };
}

router.post('/analyze-resume', upload.single('resume'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Resume file is required' });
    }

    const resumeText = await extractResumeText(req.file);
    const analysis = await suggestJobDescriptionsFromResume(resumeText);

    res.json({
      resumeText,
      fileName: req.file.originalname,
      extractedSkills: analysis.extractedSkills,
      candidateSummary: analysis.candidateSummary,
      jobOptions: analysis.jobOptions,
      offlineMode: Boolean(analysis.offlineMode) || isQuotaBlocked(),
    });
  } catch (err) {
    console.error('Analyze resume error:', err);
    res.status(500).json({
      error: 'Failed to analyze resume',
      message: err.message,
    });
  }
});

router.post('/start', async (req, res) => {
  try {
    const {
      resume,
      jobDescription,
      selectedRoleTitle,
      extractedSkills: clientSkills,
      alignedRequirements: clientRequirements,
    } = req.body;

    if (!resume?.trim() || !jobDescription?.trim()) {
      return res.status(400).json({
        error: 'Resume and Job Description are required',
      });
    }

    let extractedSkills = Array.isArray(clientSkills) ? clientSkills : [];
    let alignedRequirements = Array.isArray(clientRequirements)
      ? clientRequirements
      : [];

    if (!extractedSkills.length) {
      const analysis = await analyzeResumeAndJD(resume, jobDescription);
      extractedSkills = analysis.extractedSkills || [];
      alignedRequirements = analysis.alignedRequirements || [];
    }

    const interview = new Interview({
      resume: resume.trim(),
      jobDescription: jobDescription.trim(),
      selectedRoleTitle: selectedRoleTitle?.trim() || '',
      extractedSkills,
      alignedRequirements,
      currentDifficulty: getScheduledDifficulty(0),
      status: 'active',
      questionTimeLimitSeconds: QUESTION_TIME_LIMIT,
      maxQuestions: TOTAL_QUESTIONS,
    });

    const questionData = await generateQuestion(interview, 0);
    interview.questions.push(buildQuestionEntry(interview, questionData, 0));

    await interview.save();

    res.status(201).json(serializeInterview(interview));
  } catch (err) {
    console.error('Start interview error:', err);
    res.status(500).json({
      error: 'Failed to start interview',
      message: err.message,
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);
    if (!interview) {
      return res.status(404).json({ error: 'Interview session not found' });
    }
    res.json(serializeInterview(interview));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/submit', async (req, res) => {
  try {
    const { answer, responseTimeSeconds = 0, timedOut = false } = req.body;
    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview session not found' });
    }

    if (interview.status !== 'active') {
      return res.status(400).json({
        error: 'Interview is no longer active',
        interview: serializeInterview(interview),
      });
    }

    const idx = interview.currentQuestionIndex;
    const currentQ = interview.questions[idx];

    if (!currentQ || currentQ.answer) {
      return res.status(400).json({ error: 'No pending question to answer' });
    }

    const responseTime = Math.max(0, Number(responseTimeSeconds) || 0);
    const isTimedOut = Boolean(timedOut) || responseTime > QUESTION_TIME_LIMIT;
    const finalAnswer =
      timedOut && !answer?.trim()
        ? '(No answer submitted - time limit exceeded)'
        : (answer || '').trim();

    const willEndAfterThis =
      interview.totalQuestionsAnswered + 1 >= interview.maxQuestions;

    let evaluation;
    let nextQuestionData = null;

    if (willEndAfterThis) {
      evaluation = await evaluateAnswerOnly({
        interview,
        question: currentQ.question,
        answer: finalAnswer,
        difficulty: currentQ.difficulty,
        responseTimeSeconds: responseTime,
        timedOut: isTimedOut,
      });
    } else {
      const nextIndex = interview.currentQuestionIndex + 1;
      evaluation = await evaluateAnswerOnly({
        interview,
        question: currentQ.question,
        answer: finalAnswer,
        difficulty: currentQ.difficulty,
        responseTimeSeconds: responseTime,
        timedOut: isTimedOut,
      });
      nextQuestionData = await generateQuestion(interview, nextIndex);
    }

    currentQ.answer = finalAnswer;
    currentQ.responseTimeSeconds = responseTime;
    currentQ.timedOut = isTimedOut;
    currentQ.answeredAt = new Date();
    currentQ.evaluation = toEvaluationRecord(evaluation, {
      timedOut: isTimedOut,
      answer: finalAnswer,
    });
    backfillMissingEvaluations(interview);

    interview.totalQuestionsAnswered += 1;

    const overallScore = evaluation.overallScore;
    const termCheck = checkEarlyTermination(interview, overallScore);
    interview.consecutiveLowScoreCount = termCheck.consecutiveLowScoreCount;

    if (termCheck.shouldTerminate) {
      interview.status = 'terminated_early';
      interview.endedAt = new Date();
      interview.finalReport = generateFinalReport(interview, {
        terminatedEarly: true,
        terminationReason: termCheck.reason,
      });

      await interview.save();
      return res.json({
        ...serializeInterview(interview),
        terminatedEarly: true,
        message: termCheck.reason,
        lastEvaluation: currentQ.evaluation,
      });
    }

    if (willEndAfterThis) {
      interview.status = 'completed';
      interview.endedAt = new Date();
      interview.finalReport = generateFinalReport(interview);
      await interview.save();
      return res.json({
        ...serializeInterview(interview),
        completed: true,
        lastEvaluation: currentQ.evaluation,
      });
    }

    interview.currentQuestionIndex += 1;
    interview.currentDifficulty = getScheduledDifficulty(
      interview.currentQuestionIndex
    );

    if (!nextQuestionData) {
      nextQuestionData = await generateQuestion(
        interview,
        interview.currentQuestionIndex
      );
    }

    interview.questions.push(
      buildQuestionEntry(
        interview,
        nextQuestionData,
        interview.currentQuestionIndex
      )
    );

    await interview.save();

    res.json({
      ...serializeInterview(interview),
      lastEvaluation: currentQ.evaluation,
    });
  } catch (err) {
    console.error('Submit answer error:', err);
    res.status(500).json({
      error: 'Failed to submit answer',
      message: err.message,
    });
  }
});

router.post('/:id/end', async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);

    if (!interview) {
      return res.status(404).json({ error: 'Interview session not found' });
    }

    if (interview.status === 'active') {
      interview.status = 'completed';
      interview.endedAt = new Date();
      interview.finalReport = generateFinalReport(interview, {
        terminatedEarly: false,
        terminationReason: 'Candidate ended interview early.',
      });
      await interview.save();
    }

    res.json(serializeInterview(interview));
  } catch (err) {
    console.error('End interview error:', err);
    res.status(500).json({
      error: 'Failed to end interview',
      message: err.message,
    });
  }
});

module.exports = router;
