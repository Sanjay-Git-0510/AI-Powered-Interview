const {
  getScheduledDifficulty,
  getScheduledQuestionType,
  formatTypeLabel,
} = require('./interviewPlan');

const QUESTION_TYPES = ['technical', 'conceptual', 'behavioral', 'scenario'];

const FALLBACK_BY_DIFFICULTY = {
  Easy: {
    technical:
      'Explain a fundamental concept from your primary tech stack and where you have used it.',
    conceptual:
      'How would you describe your approach to learning a new technology on the job?',
    behavioral:
      'Tell me about a project on your resume you are most proud of and your specific contribution.',
    scenario:
      'Imagine you join a team mid-sprint with unclear requirements. What would you do first?',
  },
  Medium: {
    technical:
      'Compare two approaches to solving a common problem in your domain and when you would use each.',
    conceptual:
      'What trade-offs did you face in a recent project, and how did you decide between options?',
    behavioral:
      'Describe a time you disagreed with a teammate technically. How was it resolved?',
    scenario:
      'A production bug appears right before a release. Walk me through your debugging process.',
  },
  Hard: {
    technical:
      'Design a scalable solution for a high-traffic feature related to your target role. Cover data and APIs.',
    conceptual:
      'How would you evolve an existing system to improve performance without a full rewrite?',
    behavioral:
      'Tell me about the most complex technical decision you owned and its impact.',
    scenario:
      'Your service must stay available during a database migration. Outline your strategy.',
  },
};

function extractQuestionText(data) {
  if (!data || typeof data !== 'object') return '';

  const nested = data.nextQuestion || data.next_question;
  const candidates = [
    data.question,
    nested?.question,
    data.interviewQuestion,
    data.questionText,
    data.text,
    typeof data === 'string' ? data : '',
  ];

  for (const c of candidates) {
    const t = String(c || '').replace(/\s+/g, ' ').trim();
    if (t.length >= 12) return t;
  }
  return '';
}

function normalizeQuestionType(type, questionNumber) {
  const t = String(type || '').toLowerCase();
  if (QUESTION_TYPES.includes(t)) return t;
  return getScheduledQuestionType(questionNumber);
}

function getFallbackQuestion(interview, questionNumber) {
  const difficulty = getScheduledDifficulty(questionNumber);
  const questionType = getScheduledQuestionType(questionNumber);
  const role = interview.selectedRoleTitle || 'this position';
  const skill = (interview.extractedSkills || [])[0] || 'your core technologies';

  const bank = FALLBACK_BY_DIFFICULTY[difficulty] || FALLBACK_BY_DIFFICULTY.Easy;
  let question =
    bank[questionType] ||
    `For the ${role} role, discuss your hands-on experience with ${skill}.`;

  question = question.replace(/\${role}/g, role).replace(/\${skill}/g, skill);

  return { question, questionType };
}

function buildQuestionEntry(interview, aiPayload, questionNumber) {
  let question = extractQuestionText(aiPayload);
  let questionType = normalizeQuestionType(
    aiPayload?.questionType ||
      aiPayload?.nextQuestion?.questionType ||
      aiPayload?.type,
    questionNumber
  );

  const scheduledType = getScheduledQuestionType(questionNumber);
  if (!QUESTION_TYPES.includes(questionType)) {
    questionType = scheduledType;
  }

  if (!question) {
    const fallback = getFallbackQuestion(interview, questionNumber);
    question = fallback.question;
    questionType = scheduledType;
    console.warn(
      `Using fallback question for Q${questionNumber + 1} (${getScheduledDifficulty(questionNumber)} · ${questionType})`
    );
  }

  const difficulty = getScheduledDifficulty(questionNumber);

  return {
    question: question.slice(0, 800),
    difficulty,
    questionType,
    askedAt: new Date(),
  };
}

module.exports = {
  QUESTION_TYPES,
  extractQuestionText,
  getFallbackQuestion,
  buildQuestionEntry,
  formatTypeLabel,
};
