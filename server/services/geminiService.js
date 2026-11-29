/**
 * Server-side Gemini conversational assistant with retry/model-fallback
 * and transparent offline guidance fallback.
 * Reads GEMINI_API_KEY strictly on the server and never exposes credentials to the browser.
 */

const GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_FALLBACK_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const ATTEMPT_TIMEOUT_MS = 9500;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

const HEALTH_DISCLAIMER =
  'General educational air-quality guidance only — not a medical diagnosis. Consult a qualified clinician for asthma, heart or lung conditions, pregnancy, or acute symptoms.';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds the ordered, deduplicated list of Gemini models to try.
 * @returns {string[]}
 */
export function getModelCandidates() {
  const primary = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const envFallbacks = (process.env.GEMINI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  const pool = [
    primary,
    ...(envFallbacks.length > 0 ? envFallbacks : DEFAULT_FALLBACK_MODELS),
  ];
  return [...new Set(pool)];
}

/**
 * Generates an honest, context-aware offline fallback answer when Gemini is unavailable
 * or not configured. Never claims to be Gemini and never invents sensor readings.
 * @param {{ question: string, context?: object }} params
 * @returns {string}
 */
export function buildOfflineGuidance({ question, context = {} }) {
  const q = (question || '').toLowerCase();
  const city = context.city || 'your area';
  const aqiLevel = context.aqiLevel || 'moderate';
  const liveAqi = typeof context.usAqi === 'number' ? context.usAqi : null;
  const epaLabel = context.epaLabel || null;
  const profile = context.profile || 'general';
  const isSensitive = context.sensitivity === 'sensitive';

  const statusLine =
    liveAqi !== null
      ? `Based on your current reading in ${city} (US AQI ${liveAqi}, ${epaLabel || aqiLevel}), `
      : `In manual planning mode for ${city} (${aqiLevel} AQI tier — no live sensor numbers loaded), `;

  let coreAdvice = '';

  if (q.includes('mask') || q.includes('n95') || q.includes('respirator')) {
    coreAdvice =
      'a well-fitting N95, KN95, or FFP2 respirator filters fine particles (PM2.5) far better than cloth or loose surgical masks. Check for a snug nose bridge and seal without gaps. Note that respirators are not recommended for children under 2, and particle filters do not block all gases.';
  } else if (
    q.includes('indoor') ||
    q.includes('home') ||
    q.includes('bedroom') ||
    q.includes('cook') ||
    q.includes('ventilat') ||
    q.includes('hepa') ||
    q.includes('window')
  ) {
    coreAdvice =
      aqiLevel === 'high'
        ? 'keep exterior windows closed during outdoor pollution peaks, use your kitchen exhaust hood whenever frying or using gas, avoid incense/candles/smoking indoors, wet-wipe dust instead of dry sweeping, and run a properly sized true-HEPA purifier in the main bedroom.'
        : 'ventilate rooms during cleaner lower-traffic hours, run a kitchen exhaust fan when cooking, avoid indoor smoke or fragrance sprays, and keep a clean-air bedroom zone with HEPA filtration if outdoor dust rises.';
  } else if (
    q.includes('commut') ||
    q.includes('route') ||
    q.includes('bike') ||
    q.includes('walk') ||
    q.includes('drive') ||
    q.includes('bus') ||
    q.includes('traffic')
  ) {
    coreAdvice =
      'choose quiet side streets or greenways one or two blocks away from congested arterial roads (moving away from tailpipes noticeably lowers ultrafine particle and NO2 exposure). Shift travel outside rush hours when possible, switch vehicle HVAC to recirculation in tunnels/gridlock, and combine errands or use transit to cut emissions.';
  } else if (
    q.includes('child') ||
    q.includes('kid') ||
    q.includes('baby') ||
    q.includes('school') ||
    q.includes('pregnant') ||
    q.includes('family') ||
    q.includes('senior') ||
    q.includes('elder')
  ) {
    coreAdvice =
      aqiLevel === 'high'
        ? 'move strenuous kids’ outdoor play and sports indoors, keep infants and older adults away from busy roadways, and coordinate with schools to shift PE indoors.'
        : aqiLevel === 'moderate'
          ? 'schedule outdoor play during cleaner morning or mid-afternoon lulls away from main roads, and watch sensitive children or older adults for coughing or fatigue.'
          : 'outdoor play and school walks are generally comfortable today; still keep active play away from idling traffic.';
  } else if (q.includes('exercise') || q.includes('run') || q.includes('workout') || q.includes('jog')) {
    coreAdvice =
      aqiLevel === 'high'
        ? 'shift intense cardio indoors today, since hard breathing draws more fine particles deep into the lungs.'
        : 'prefer parks or low-traffic streets outside rush hours, and shorten intensity if you notice throat irritation or shortness of breath.';
  } else {
    coreAdvice =
      aqiLevel === 'high'
        ? 'limit vigorous outdoor exertion, protect indoor air by closing windows during traffic peaks and running exhaust/HEPA filtration, and travel on quieter routes with a well-fitting N95/FFP2 mask if needed.'
        : aqiLevel === 'moderate'
          ? 'time outdoor activity for cleaner hours, avoid congested roadsides, and manage indoor cooking/dust sources.'
          : 'it is a supportive window for fresh-air ventilation and low-emission walking or cycling, while keeping an eye on local updates.';
  }

  const profileExtra =
    profile === 'family'
      ? ' For your family profile, prioritize children’s respiratory comfort and school-commute timing.'
      : profile === 'commuter'
        ? ' For your commuter profile, check hourly AQI trends before departing and favor lower-traffic corridors.'
        : profile === 'senior'
          ? ' For your older-adult profile, pace physical exertion and rest indoors if the air feels heavy.'
          : '';

  const sensitivityExtra = isSensitive
    ? ' Because sensitivity is enabled, keep prescribed rescue inhalers or medications accessible and lower your outdoor threshold early.'
    : '';

  return `${statusLine}${coreAdvice}${profileExtra}${sensitivityExtra}\n\n${HEALTH_DISCLAIMER}`;
}

/**
 * Builds the system prompt for Gemini using verified user context.
 * @param {object} context
 */
function buildSystemInstruction(context = {}) {
  const city = context.city || 'Unspecified city';
  const mode = context.dataMode === 'live' ? 'LIVE_VERIFIED' : 'MANUAL_OR_OFFLINE';
  const usAqi = typeof context.usAqi === 'number' ? context.usAqi : null;
  const epaLabel = context.epaLabel || null;
  const pm25 = typeof context.pm25 === 'number' ? `${context.pm25} μg/m³` : 'Unavailable';
  const pm10 = typeof context.pm10 === 'number' ? `${context.pm10} μg/m³` : 'Unavailable';
  const profile = context.profile || 'general';
  const sensitivity = context.sensitivity || 'standard';
  const observedAt = context.observedAt || 'Unavailable';
  const sourceName = context.sourceName || 'None (manual mode)';

  return [
    'You are ClearAir, a calm, practical, evidence-informed urban air quality assistant.',
    'STRICT RULES:',
    '1. NEVER fabricate or guess live AQI numbers, sensor readings, or forecasts not provided below.',
    '2. If Data Mode is MANUAL_OR_OFFLINE or readings are Unavailable, explicitly acknowledge when asked about live values that live readings are not currently loaded.',
    '3. Keep answers clear, empathetic, structured in short paragraphs or concise bullet points (under 180 words unless asked for detail).',
    '4. Focus on actionable guidance: household/family protection (kids, seniors, pregnancy), indoor air prevention (ventilation timing, cooking exhaust, HEPA, source control), and low-emission commuting.',
    '5. Never provide medical diagnoses. If the user asks about asthma, chest pain, breathing distress, pregnancy, or chronic illness, advise consulting a qualified healthcare clinician (or seeking urgent care for severe symptoms).',
    '',
    'CURRENT USER CONTEXT:',
    `- City/Location: ${city}`,
    `- Data Mode: ${mode}`,
    `- Verified Source: ${sourceName}`,
    `- Observation Timestamp: ${observedAt}`,
    `- Verified US AQI: ${usAqi !== null ? `${usAqi} (${epaLabel})` : 'Not available'}`,
    `- Planning AQI Category: ${context.aqiLevel || 'moderate'}`,
    `- PM2.5: ${pm25} | PM10: ${pm10}`,
    `- Household Profile: ${profile}`,
    `- Health Sensitivity: ${sensitivity}`,
  ].join('\n');
}

/**
 * Queries Gemini API securely on the server with retry & model fallback on 503/429,
 * falling back transparently to offline guidance if unconfigured or all models fail.
 * @param {{ question: string, history?: Array<{ role: string, text: string }>, context?: object }} payload
 */
export async function askClearAirAssistant({ question, history = [], context = {} }) {
  const cleanQuestion = typeof question === 'string' ? question.trim() : '';
  if (!cleanQuestion) {
    const err = new Error('Please enter a question before sending.');
    err.statusCode = 400;
    throw err;
  }
  if (cleanQuestion.length > 1500) {
    const err = new Error('Question is too long. Please keep it under 1500 characters.');
    err.statusCode = 400;
    throw err;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      reply: buildOfflineGuidance({ question: cleanQuestion, context }),
      provider: 'offline-guide',
      geminiConfigured: false,
      fallbackReason: 'missing_api_key',
      model: null,
      disclaimer: HEALTH_DISCLAIMER,
    };
  }

  const sanitizedHistory = Array.isArray(history)
    ? history
        .slice(-8)
        .filter((m) => m && typeof m.text === 'string' && m.text.trim())
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.text.trim().slice(0, 1200) }],
        }))
    : [];

  const contents = [
    ...sanitizedHistory,
    { role: 'user', parts: [{ text: cleanQuestion }] },
  ];

  const body = {
    system_instruction: {
      parts: [{ text: buildSystemInstruction(context) }],
    },
    contents,
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 450,
    },
  };

  const models = getModelCandidates();
  let lastReason = 'network_or_timeout';

  for (let idx = 0; idx < models.length; idx += 1) {
    const model = models[idx];
    try {
      const response = await fetch(
        `${GEMINI_ENDPOINT_BASE}/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        lastReason = `upstream_http_${response.status}`;
        console.warn(`Gemini API error (${response.status}) on ${model}: ${errorText.slice(0, 200)}`);

        if (RETRYABLE_STATUSES.has(response.status) && idx < models.length - 1) {
          await sleep(450);
          continue;
        }
        break;
      }

      const data = await response.json();
      const candidateText =
        data?.candidates?.[0]?.content?.parts
          ?.map((part) => part?.text || '')
          .join('')
          .trim() || '';

      if (!candidateText) {
        lastReason = 'empty_gemini_response';
        if (idx < models.length - 1) {
          await sleep(300);
          continue;
        }
        break;
      }

      return {
        reply: candidateText,
        provider: 'gemini',
        geminiConfigured: true,
        fallbackReason: null,
        model,
        disclaimer: HEALTH_DISCLAIMER,
      };
    } catch (error) {
      lastReason = 'network_or_timeout';
      console.warn(`Gemini request failed on ${model}:`, error?.message || 'unknown error');
      if (idx < models.length - 1) {
        await sleep(350);
        continue;
      }
    }
  }

  return {
    reply: buildOfflineGuidance({ question: cleanQuestion, context }),
    provider: 'offline-guide',
    geminiConfigured: true,
    fallbackReason: lastReason,
    model: null,
    disclaimer: HEALTH_DISCLAIMER,
  };
}
