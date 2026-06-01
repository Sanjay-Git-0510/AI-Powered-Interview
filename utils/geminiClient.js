const {
  GoogleGenerativeAI,
  SchemaType,
} = require('@google/generative-ai');
const { jsonrepair } = require('jsonrepair');

/** v1beta/models/gemini-2.5-flash:generateContent */
const PRIMARY_MODEL = 'gemini-2.5-flash';

function getGenAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables');
  }
  return new GoogleGenerativeAI(apiKey);
}

/** Single model: gemini-2.5-flash (v1beta generateContent) */
function getModelCandidates() {
  const fromEnv = process.env.GEMINI_MODEL?.trim();
  return [fromEnv || PRIMARY_MODEL];
}

function getFastModelCandidates() {
  return getModelCandidates();
}

let quotaBlockedUntil = 0;

function markQuotaExceeded(err) {
  if (isQuotaError(err)) {
    const delay = parseRetryDelayMs(err);
    quotaBlockedUntil = Date.now() + Math.max(delay, 90000);
    console.warn(
      `Gemini quota cooldown until ${new Date(quotaBlockedUntil).toISOString()}`
    );
  }
}

function isQuotaBlocked() {
  return Date.now() < quotaBlockedUntil;
}

function getQuotaStatus() {
  return {
    blocked: isQuotaBlocked(),
    retryAfterMs: Math.max(0, quotaBlockedUntil - Date.now()),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isQuotaError(err) {
  const msg = String(err?.message || err);
  return (
    msg.includes('429') ||
    msg.includes('Too Many Requests') ||
    msg.includes('quota') ||
    msg.includes('Quota exceeded')
  );
}

function isOverloadError(err) {
  const msg = String(err?.message || err);
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('500') ||
    msg.includes('high demand') ||
    msg.includes('Unavailable') ||
    msg.includes('overloaded')
  );
}

function isParseError(err) {
  const msg = String(err?.message || err);
  return (
    msg.includes('Failed to parse JSON') ||
    msg.includes('JSON at position') ||
    msg.includes("Expected ','") ||
    msg.includes("Expected '}'") ||
    msg.includes('Unexpected token') ||
    err instanceof SyntaxError
  );
}

function isRetryableError(err) {
  return isQuotaError(err) || isOverloadError(err) || isParseError(err);
}

function parseRetryDelayMs(err) {
  const msg = String(err?.message || err);
  if (isParseError(err)) return 800;
  if (isOverloadError(err)) return 2500;
  const secondsMatch = msg.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  if (secondsMatch) {
    return Math.min(60000, Math.ceil(parseFloat(secondsMatch[1]) * 1000) + 500);
  }
  return 8000;
}

function formatQuotaError(err) {
  if (isOverloadError(err)) {
    return new Error(
      'Gemini is busy (high demand). Wait a few seconds and try again.'
    );
  }
  if (isParseError(err)) {
    return new Error(
      'AI returned an invalid response. Please upload the resume again.'
    );
  }
  const retrySec = Math.ceil(parseRetryDelayMs(err) / 1000);
  return new Error(`Gemini quota limit reached. Wait about ${retrySec}s and try again.`);
}

function extractJsonBlob(raw) {
  let s = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  const start = s.indexOf('{');
  const arrStart = s.indexOf('[');
  if (start === -1 && arrStart === -1) return s;
  if (start === -1) return s.slice(arrStart);
  if (arrStart === -1 || start < arrStart) return s.slice(start);
  return s.slice(arrStart);
}

function tryParseJsonString(s) {
  return JSON.parse(s);
}

function repairJsonString(raw) {
  const blob = extractJsonBlob(raw);
  const attempts = [
    () => tryParseJsonString(blob),
    () => tryParseJsonString(jsonrepair(blob)),
    () => tryParseJsonString(jsonrepair(String(raw))),
  ];

  let lastErr;
  for (const attempt of attempts) {
    try {
      return attempt();
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `Failed to parse JSON from Gemini response: ${lastErr?.message || 'unknown'}`
  );
}

function parseJsonResponse(text) {
  if (!text || !String(text).trim()) {
    throw new Error('Failed to parse JSON from Gemini response: empty body');
  }
  return repairJsonString(text);
}

async function generateWithModel(modelName, prompt, options = {}) {
  const generationConfig = {
    temperature: options.temperature ?? 0.35,
    maxOutputTokens: options.maxOutputTokens ?? 512,
    responseMimeType: 'application/json',
  };

  if (options.responseSchema) {
    generationConfig.responseSchema = options.responseSchema;
  }

  const model = getGenAI().getGenerativeModel({
    model: modelName,
    generationConfig,
  });

  const result = await model.generateContent(prompt);
  return result.response.text();
}

async function callGemini(prompt, options = {}) {
  if (isQuotaBlocked()) {
    const err = new Error('Gemini quota cooldown active');
    err.code = 'QUOTA_COOLDOWN';
    throw err;
  }

  const maxRetriesPerModel =
    options.maxRetriesPerModel ?? (options.skipQuotaRetry ? 1 : 2);
  const maxOutputTokens = options.maxOutputTokens ?? 512;
  const models = options.models ?? getModelCandidates();
  const modelList = models;
  let lastError;

  for (const modelName of modelList) {
    for (let attempt = 0; attempt < maxRetriesPerModel; attempt++) {
      try {
        const text = await generateWithModel(modelName, prompt, {
          maxOutputTokens,
          responseSchema: options.responseSchema,
          temperature: options.temperature,
        });
        return parseJsonResponse(text);
      } catch (err) {
        lastError = err;

        if (isQuotaError(err)) {
          markQuotaExceeded(err);
          throw formatQuotaError(err);
        }

        console.warn(
          `Gemini [${modelName}] attempt ${attempt + 1}:`,
          String(err.message).slice(0, 240)
        );

        if (isOverloadError(err)) {
          if (attempt < maxRetriesPerModel - 1) {
            await sleep(parseRetryDelayMs(err));
            continue;
          }
          break;
        }
        throw err;
      }
    }
  }

  if (isRetryableError(lastError)) {
    throw formatQuotaError(lastError);
  }
  throw lastError;
}

function getActiveModelName() {
  return getModelCandidates()[0];
}

const RESUME_SKILLS_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    extractedSkills: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    candidateSummary: { type: SchemaType.STRING },
  },
  required: ['extractedSkills', 'candidateSummary'],
};

const RESUME_JOB_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    extractedSkills: {
      type: SchemaType.ARRAY,
      items: { type: SchemaType.STRING },
    },
    candidateSummary: { type: SchemaType.STRING },
    jobOptions: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          id: { type: SchemaType.STRING },
          title: { type: SchemaType.STRING },
          matchScore: { type: SchemaType.NUMBER },
          rationale: { type: SchemaType.STRING },
          requirements: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
          },
          description: { type: SchemaType.STRING },
        },
        required: ['id', 'title', 'matchScore', 'description'],
      },
    },
  },
  required: ['extractedSkills', 'candidateSummary', 'jobOptions'],
};

const JOB_OPTIONS_ONLY_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    jobOptions: RESUME_JOB_SCHEMA.properties.jobOptions,
  },
  required: ['jobOptions'],
};

const INTERVIEW_QUESTION_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    question: { type: SchemaType.STRING },
    questionType: {
      type: SchemaType.STRING,
      enum: ['technical', 'conceptual', 'behavioral', 'scenario'],
    },
  },
  required: ['question', 'questionType'],
};

const EVALUATION_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    accuracy: { type: SchemaType.NUMBER },
    clarity: { type: SchemaType.NUMBER },
    depth: { type: SchemaType.NUMBER },
    relevance: { type: SchemaType.NUMBER },
    timeEfficiency: { type: SchemaType.NUMBER },
    overallScore: { type: SchemaType.NUMBER },
    feedback: { type: SchemaType.STRING },
  },
  required: [
    'accuracy',
    'clarity',
    'depth',
    'relevance',
    'timeEfficiency',
    'overallScore',
    'feedback',
  ],
};

const EVALUATION_WITH_NEXT_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    accuracy: { type: SchemaType.NUMBER },
    clarity: { type: SchemaType.NUMBER },
    depth: { type: SchemaType.NUMBER },
    relevance: { type: SchemaType.NUMBER },
    timeEfficiency: { type: SchemaType.NUMBER },
    overallScore: { type: SchemaType.NUMBER },
    feedback: { type: SchemaType.STRING },
    nextQuestion: INTERVIEW_QUESTION_SCHEMA,
  },
  required: [
    'accuracy',
    'clarity',
    'depth',
    'relevance',
    'timeEfficiency',
    'overallScore',
    'feedback',
    'nextQuestion',
  ],
};

module.exports = {
  callGemini,
  getModelCandidates,
  getFastModelCandidates,
  getActiveModelName,
  PRIMARY_MODEL,
  RESUME_JOB_SCHEMA,
  RESUME_SKILLS_SCHEMA,
  JOB_OPTIONS_ONLY_SCHEMA,
  INTERVIEW_QUESTION_SCHEMA,
  EVALUATION_SCHEMA,
  EVALUATION_WITH_NEXT_SCHEMA,
  SchemaType,
  isQuotaError,
  isOverloadError,
  isParseError,
  formatQuotaError,
  parseJsonResponse,
  isQuotaBlocked,
  markQuotaExceeded,
  getQuotaStatus,
};
