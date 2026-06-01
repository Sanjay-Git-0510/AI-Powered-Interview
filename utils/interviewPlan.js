const QUESTION_TYPES = ['technical', 'conceptual', 'behavioral', 'scenario'];

/** 2 Easy → 2 Medium → 2 Hard, each with a set question type */
const INTERVIEW_PLAN = [
  { difficulty: 'Easy', questionType: 'technical' },
  { difficulty: 'Easy', questionType: 'behavioral' },
  { difficulty: 'Medium', questionType: 'conceptual' },
  { difficulty: 'Medium', questionType: 'technical' },
  { difficulty: 'Hard', questionType: 'scenario' },
  { difficulty: 'Hard', questionType: 'behavioral' },
];

const TOTAL_QUESTIONS = INTERVIEW_PLAN.length;

function getScheduledDifficulty(questionIndex) {
  const slot = INTERVIEW_PLAN[questionIndex];
  return slot?.difficulty || 'Easy';
}

function getScheduledQuestionType(questionIndex) {
  const slot = INTERVIEW_PLAN[questionIndex];
  return slot?.questionType || QUESTION_TYPES[questionIndex % QUESTION_TYPES.length];
}

function getInterviewPlanForClient() {
  return INTERVIEW_PLAN.map((slot, index) => ({
    questionNumber: index + 1,
    difficulty: slot.difficulty,
    questionType: slot.questionType,
    label: `Q${index + 1}: ${slot.difficulty} · ${formatTypeLabel(slot.questionType)}`,
  }));
}

function formatTypeLabel(type) {
  const labels = {
    technical: 'Technical',
    conceptual: 'Conceptual',
    behavioral: 'Behavioral',
    scenario: 'Scenario-based',
  };
  return labels[type] || type;
}

module.exports = {
  QUESTION_TYPES,
  INTERVIEW_PLAN,
  TOTAL_QUESTIONS,
  getScheduledDifficulty,
  getScheduledQuestionType,
  getInterviewPlanForClient,
  formatTypeLabel,
};
