const mongoose = require('mongoose');

const evaluationSchema = new mongoose.Schema(
  {
    accuracy: { type: Number, min: 0, max: 10, required: true },
    clarity: { type: Number, min: 0, max: 10, required: true },
    depth: { type: Number, min: 0, max: 10, required: true },
    relevance: { type: Number, min: 0, max: 10, required: true },
    timeEfficiency: { type: Number, min: 0, max: 10, required: true },
    overallScore: { type: Number, min: 0, max: 10, required: true },
    feedback: { type: String, default: '' },
  },
  { _id: false }
);

const questionLogSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ['Easy', 'Medium', 'Hard'],
      required: true,
    },
    questionType: {
      type: String,
      enum: ['technical', 'conceptual', 'behavioral', 'scenario'],
      default: 'technical',
    },
    answer: { type: String, default: '' },
    responseTimeSeconds: { type: Number, default: 0 },
    timedOut: { type: Boolean, default: false },
    evaluation: evaluationSchema,
    askedAt: { type: Date, default: Date.now },
    answeredAt: { type: Date },
  },
  { _id: true }
);

const finalReportSchema = new mongoose.Schema(
  {
    readinessScore: { type: Number, min: 0, max: 100 },
    hiringReadiness: {
      type: String,
      enum: ['Strong', 'Average', 'Needs Improvement'],
    },
    metricAverages: {
      accuracy: Number,
      clarity: Number,
      depth: Number,
      relevance: Number,
      timeEfficiency: Number,
    },
    strengths: [String],
    weaknesses: [String],
    actionableFeedback: [String],
    summary: { type: String, default: '' },
    terminatedEarly: { type: Boolean, default: false },
    terminationReason: { type: String, default: '' },
  },
  { _id: false }
);

const interviewSchema = new mongoose.Schema(
  {
    resume: { type: String, required: true },
    jobDescription: { type: String, required: true },
    selectedRoleTitle: { type: String, default: '' },
    extractedSkills: [{ type: String }],
    alignedRequirements: [{ type: String }],
    status: {
      type: String,
      enum: ['active', 'completed', 'terminated_early'],
      default: 'active',
    },
    currentDifficulty: {
      type: String,
      enum: ['Easy', 'Medium', 'Hard'],
      default: 'Easy',
    },
    currentQuestionIndex: { type: Number, default: 0 },
    questionTimeLimitSeconds: { type: Number, default: 90 },
    questions: [questionLogSchema],
    consecutiveStrongCount: { type: Number, default: 0 },
    consecutiveWeakCount: { type: Number, default: 0 },
    consecutiveLowScoreCount: { type: Number, default: 0 },
    totalQuestionsAnswered: { type: Number, default: 0 },
    maxQuestions: { type: Number, default: 6 },
    finalReport: finalReportSchema,
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Interview', interviewSchema);
