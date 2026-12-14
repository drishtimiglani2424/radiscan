import { GoogleGenAI, Type } from '@google/genai';

/**
 * Current Gemini Flash model per Google AI Studio / Gemini API docs:
 * https://ai.google.dev/gemini-api/docs/models
 */
export const GEMINI_FLASH_MODEL = 'gemini-3.8-flash';
const FALLBACK_FLASH_MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash'];
export const DAILY_QUESTION_COUNT = 15;

const SYSTEM_INSTRUCTION =
  'You are a rigorous medical and clinical science educator creating board-style multiple-choice practice questions. Always output valid JSON matching the requested schema.';

/**
 * Structured output schema enforcing an array of 15 MCQs with 4 options each.
 */
const QUIZ_RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  minItems: String(DAILY_QUESTION_COUNT),
  maxItems: String(DAILY_QUESTION_COUNT),
  description: `Exactly ${DAILY_QUESTION_COUNT} multiple-choice practice questions.`,
  items: {
    type: Type.OBJECT,
    properties: {
      id: {
        type: Type.STRING,
        description: 'Unique identifier for the question, e.g. q1 through q15.',
      },
      question: {
        type: Type.STRING,
        description: 'Clear, self-contained multiple-choice question.',
      },
      options: {
        type: Type.ARRAY,
        minItems: '4',
        maxItems: '4',
        description: 'Exactly four distinct answer options.',
        items: {
          type: Type.STRING,
        },
      },
      correctIndex: {
        type: Type.INTEGER,
        minimum: 0,
        maximum: 3,
        description: 'Zero-based index (0-3) of the single correct answer in options.',
      },
      explanation: {
        type: Type.STRING,
        description: 'Concise 2-3 line explanation of the correct answer and key distractors.',
      },
      topic: {
        type: Type.STRING,
        description: 'Focused subtopic or topic label for this question.',
      },
    },
    required: ['id', 'question', 'options', 'correctIndex', 'explanation', 'topic'],
    propertyOrdering: ['id', 'question', 'options', 'correctIndex', 'explanation', 'topic'],
  },
};

class InvalidQuizJsonError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidQuizJsonError';
  }
}

export class GeminiQuizError extends Error {
  constructor(message, code = 'API_ERROR') {
    super(message);
    this.name = 'GeminiQuizError';
    this.code = code;
  }
}

function getApiKey() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiQuizError(
      'Missing VITE_GEMINI_API_KEY. Add VITE_GEMINI_API_KEY to your .env file in radiscan/ and restart the dev server.',
      'MISSING_API_KEY'
    );
  }
  return apiKey;
}

function validateAndNormalizeQuestions(parsed, fallbackTopic) {
  if (!Array.isArray(parsed) || parsed.length !== DAILY_QUESTION_COUNT) {
    throw new InvalidQuizJsonError(
      `Expected ${DAILY_QUESTION_COUNT} questions, received ${Array.isArray(parsed) ? parsed.length : typeof parsed}.`
    );
  }

  return parsed.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new InvalidQuizJsonError(`Question ${idx + 1} is not a valid object.`);
    }

    const question = typeof item.question === 'string' ? item.question.trim() : '';
    const explanation = typeof item.explanation === 'string' ? item.explanation.trim() : '';
    const topic =
      typeof item.topic === 'string' && item.topic.trim()
        ? item.topic.trim()
        : fallbackTopic;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `q-${idx + 1}`;

    if (!question || !explanation) {
      throw new InvalidQuizJsonError(`Question ${idx + 1} is missing question text or explanation.`);
    }

    if (!Array.isArray(item.options) || item.options.length !== 4) {
      throw new InvalidQuizJsonError(`Question ${idx + 1} must contain exactly 4 options.`);
    }

    const options = item.options.map((opt) => (typeof opt === 'string' ? opt.trim() : ''));
    if (options.some((opt) => !opt)) {
      throw new InvalidQuizJsonError(`Question ${idx + 1} contains an empty option.`);
    }

    const correctIndex = Number(item.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      throw new InvalidQuizJsonError(`Question ${idx + 1} has an invalid correctIndex.`);
    }

    return {
      id,
      question,
      options,
      correctIndex,
      explanation,
      topic,
    };
  });
}

function parseQuizResponseText(rawText, fallbackTopic) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new InvalidQuizJsonError('Gemini returned an empty response.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new InvalidQuizJsonError('Gemini returned invalid JSON.');
  }

  return validateAndNormalizeQuestions(parsed, fallbackTopic);
}

function isBrowserFetchTransportError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.name === 'TypeError' ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror')
  );
}

function isModelNotFoundError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.status === 404 ||
    msg.includes('404') ||
    msg.includes('not found') ||
    msg.includes('is not supported for generatecontent')
  );
}

function isAuthError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.status === 401 ||
    err?.status === 403 ||
    msg.includes('api key') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('permission') ||
    msg.includes('unauthorized')
  );
}

function toFriendlyApiError(err) {
  if (err instanceof GeminiQuizError) return err;
  if (err instanceof InvalidQuizJsonError) {
    return new GeminiQuizError(
      'The AI response could not be formatted into 15 valid questions after retrying. Please try again.',
      'INVALID_JSON'
    );
  }

  const msg = String(err?.message || '');
  const lower = msg.toLowerCase();

  if (isAuthError(err)) {
    return new GeminiQuizError(
      `Your Gemini API key was rejected or lacks permission (${msg}). Verify VITE_GEMINI_API_KEY in .env.`,
      'AUTH_ERROR'
    );
  }

  if (err?.status === 429 || lower.includes('429') || lower.includes('quota') || lower.includes('rate')) {
    return new GeminiQuizError(
      'Gemini API rate limit reached. Wait a few seconds and click Retry.',
      'RATE_LIMIT'
    );
  }

  if (isBrowserFetchTransportError(err) || lower.includes('network')) {
    return new GeminiQuizError(
      'Network or browser CORS error reaching the Gemini API. Check your internet connection/ad-blocker and click Retry.',
      'NETWORK_ERROR'
    );
  }

  return new GeminiQuizError(
    msg || 'Could not generate quiz questions right now. Please try again.',
    'API_ERROR'
  );
}

/**
 * Browser-safe REST fallback without SDK-injected User-Agent / x-goog-api-client headers
 * that can trigger CORS preflight failures ("Load failed") in Safari/WebKit.
 */
async function callGeminiRestDirect({
  endpointUrl,
  prompt,
  signal,
  systemInstruction = SYSTEM_INSTRUCTION,
  generationConfig = {
    responseMimeType: 'application/json',
    responseSchema: QUIZ_RESPONSE_SCHEMA,
    temperature: 0.6,
  },
}) {
  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    signal,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig,
    }),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const apiMessage = payload?.error?.message || `HTTP ${res.status} ${res.statusText}`;
    const err = new Error(apiMessage);
    err.status = res.status;
    throw err;
  }

  const parts = payload?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p?.text || '').join('');
}

async function generateRawGeminiText({
  ai,
  apiKey,
  model,
  prompt,
  signal,
  systemInstruction = SYSTEM_INSTRUCTION,
  generationConfig = {
    responseMimeType: 'application/json',
    responseSchema: QUIZ_RESPONSE_SCHEMA,
    temperature: 0.6,
  },
}) {
  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        ...generationConfig,
        abortSignal: signal,
      },
    });
    return response.text;
  } catch (sdkErr) {
    // Safari/WebKit rejects cross-origin requests that include SDK User-Agent headers ("Load failed").
    if (!isBrowserFetchTransportError(sdkErr)) {
      throw sdkErr;
    }

    const geminiRestUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    try {
      return await callGeminiRestDirect({
        endpointUrl: geminiRestUrl,
        prompt,
        signal,
        systemInstruction,
        generationConfig,
      });
    } catch (restErr) {
      // If an AQ.* key belongs to Vertex AI Express Mode, retry on the Vertex Express endpoint.
      if (apiKey.startsWith('AQ.') && (isAuthError(restErr) || isBrowserFetchTransportError(restErr))) {
        const vertexExpressUrl = `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;
        return await callGeminiRestDirect({
          endpointUrl: vertexExpressUrl,
          prompt,
          signal,
          systemInstruction,
          generationConfig,
        });
      }
      throw restErr;
    }
  }
}

/**
 * Generates exactly 15 structured MCQs for the given topic using Gemini Flash.
 * Automatically retries once if the model returns invalid JSON or malformed structure.
 *
 * Production note: Move this call to a backend proxy so the API key is never shipped to browsers.
 *
 * @param {string} rawTopic
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<Array<{
 *   id: string,
 *   question: string,
 *   options: string[],
 *   correctIndex: number,
 *   explanation: string,
 *   topic: string
 * }>>}
 */
export async function generateDailyPracticeQuiz(rawTopic, options = {}) {
  const topic = String(rawTopic || '').trim();
  if (!topic) {
    throw new GeminiQuizError('Please enter a topic before generating questions.', 'VALIDATION_ERROR');
  }

  const apiKey = getApiKey();
  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    `Generate exactly ${DAILY_QUESTION_COUNT} high-yield multiple-choice practice questions on the topic: "${topic}".`,
    'Requirements:',
    `- Return exactly ${DAILY_QUESTION_COUNT} distinct questions progressing from foundational concepts to applied reasoning.`,
    '- Each question must have exactly 4 plausible, unambiguous options.',
    '- Set correctIndex to the 0-based index (0, 1, 2, or 3) of the single best answer.',
    '- Write a concise 2-3 line explanation clarifying why the correct answer is right and why key distractors are incorrect.',
    '- Include a specific subtopic or topic name in the topic field.',
  ].join('\n');

  const maxJsonAttempts = 2; // 1 initial attempt + 1 automatic retry on invalid JSON
  let lastError = null;

  for (let modelIdx = 0; modelIdx < FALLBACK_FLASH_MODELS.length; modelIdx += 1) {
    const model = FALLBACK_FLASH_MODELS[modelIdx];
    const hasFallbackModel = modelIdx < FALLBACK_FLASH_MODELS.length - 1;

    for (let attempt = 1; attempt <= maxJsonAttempts; attempt += 1) {
      if (options.signal?.aborted) {
        throw new GeminiQuizError('Quiz generation was cancelled.', 'ABORTED');
      }

      try {
        const rawText = await generateRawGeminiText({
          ai,
          apiKey,
          model,
          prompt,
          signal: options.signal,
        });

        return parseQuizResponseText(rawText, topic);
      } catch (err) {
        lastError = err;
        if (err instanceof InvalidQuizJsonError && attempt < maxJsonAttempts) {
          continue; // Auto-retry once on invalid JSON
        }
        if (isModelNotFoundError(err) && hasFallbackModel) {
          break; // Try fallback Flash model
        }
        throw toFriendlyApiError(err);
      }
    }
  }

  throw toFriendlyApiError(lastError);
}

/**
 * Generates a concise 2-line explanation for a missed MCQ when no explanation was stored.
 */
export async function generateMistakeExplanation(
  { question, options = [], chosenAnswer = '', correctAnswer = '', topic = '' },
  optionsArg = {}
) {
  const apiKey = getApiKey();
  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    `Topic: ${topic || 'Clinical Radiology'}`,
    `Question: ${question}`,
    options.length > 0 ? `Options: ${options.join(' | ')}` : '',
    `Chosen (wrong) answer: ${chosenAnswer}`,
    `Correct answer: ${correctAnswer}`,
    'Write a clear, concise 2-line explanation (max 2 sentences, plain text, no bullet points or markdown) explaining why the correct answer is right and why the chosen answer is wrong.',
  ]
    .filter(Boolean)
    .join('\n');

  let lastError = null;

  for (let modelIdx = 0; modelIdx < FALLBACK_FLASH_MODELS.length; modelIdx += 1) {
    const model = FALLBACK_FLASH_MODELS[modelIdx];
    const hasFallbackModel = modelIdx < FALLBACK_FLASH_MODELS.length - 1;

    if (optionsArg.signal?.aborted) {
      throw new GeminiQuizError('Explanation generation was cancelled.', 'ABORTED');
    }

    try {
      const rawText = await generateRawGeminiText({
        ai,
        apiKey,
        model,
        prompt,
        signal: optionsArg.signal,
        systemInstruction:
          'You are a concise medical and radiology educator. Explain missed multiple-choice questions in 2 clear sentences.',
        generationConfig: {
          temperature: 0.4,
        },
      });

      const cleaned = String(rawText || '').trim();
      if (!cleaned) {
        throw new GeminiQuizError('Gemini returned an empty explanation.', 'EMPTY_RESPONSE');
      }
      return cleaned;
    } catch (err) {
      lastError = err;
      if (isModelNotFoundError(err) && hasFallbackModel) {
        continue;
      }
      throw toFriendlyApiError(err);
    }
  }

  throw toFriendlyApiError(lastError);
}
