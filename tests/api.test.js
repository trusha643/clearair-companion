import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {
  classifyUsAqi,
  extractHourlyInsights,
  getLiveAqi,
} from '../server/services/aqiService.js';
import {
  askClearAirAssistant,
  buildOfflineGuidance,
} from '../server/services/geminiService.js';
import {
  handleChat,
  handleHealth,
} from '../server/apiHandlers.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(chunk) {
      this.body += chunk ? chunk.toString() : '';
    },
  };
}

test('classifyUsAqi maps EPA thresholds and ClearAir tiers accurately', () => {
  assert.deepEqual(classifyUsAqi(32), {
    categoryKey: 'low',
    epaLabel: 'Good',
    severityBand: 'good',
  });
  assert.deepEqual(classifyUsAqi(78), {
    categoryKey: 'moderate',
    epaLabel: 'Moderate',
    severityBand: 'moderate',
  });
  assert.deepEqual(classifyUsAqi(124), {
    categoryKey: 'high',
    epaLabel: 'Unhealthy for Sensitive Groups',
    severityBand: 'sensitive',
  });
  assert.deepEqual(classifyUsAqi(175), {
    categoryKey: 'high',
    epaLabel: 'Unhealthy',
    severityBand: 'unhealthy',
  });
  assert.deepEqual(classifyUsAqi(null), {
    categoryKey: 'moderate',
    epaLabel: 'Unavailable',
    severityBand: 'unknown',
  });
});

test('extractHourlyInsights identifies real cleanest and peak windows without fabricating missing data', () => {
  const sample = {
    current: { time: '2026-11-29T10:00' },
    hourly: {
      time: [
        '2026-11-29T09:00',
        '2026-11-29T10:00',
        '2026-11-29T11:00',
        '2026-11-29T12:00',
      ],
      us_aqi: [95, 110, 62, 134],
      pm2_5: [30, 38, 18.4, 46.2],
    },
  };
  const insights = extractHourlyInsights(sample);
  assert.equal(insights.hourlyForecast.length, 3);
  assert.equal(insights.cleanestWindow.usAqi, 62);
  assert.equal(insights.cleanestWindow.hourLabel, '11 AM');
  assert.equal(insights.peakWindow.usAqi, 134);
  assert.equal(insights.peakWindow.hourLabel, '12 PM');

  const emptyInsights = extractHourlyInsights({});
  assert.equal(emptyInsights.hourlyForecast.length, 0);
  assert.equal(emptyInsights.cleanestWindow, null);
  assert.equal(emptyInsights.peakWindow, null);
});

test('getLiveAqi rejects empty city and invalid coordinates with 400 status', async () => {
  await assert.rejects(
    () => getLiveAqi({ city: '   ' }),
    (err) => err.statusCode === 400 && err.code === 'EMPTY_CITY'
  );

  await assert.rejects(
    () => getLiveAqi({ lat: 120, lon: 10 }),
    (err) => err.statusCode === 400 && err.code === 'INVALID_COORDS'
  );
});

test('buildOfflineGuidance adapts to manual mode without fabricating sensor numbers', () => {
  const text = buildOfflineGuidance({
    question: 'Should we wear an N95 mask?',
    context: {
      city: 'Nashik',
      aqiLevel: 'high',
      profile: 'family',
      sensitivity: 'sensitive',
    },
  });
  assert.match(text, /manual planning mode/i);
  assert.match(text, /no live sensor numbers loaded/i);
  assert.match(text, /N95/i);
  assert.match(text, /not a medical diagnosis/i);
});

test('askClearAirAssistant validates input and provides transparent fallback when GEMINI_API_KEY is unset', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    await assert.rejects(
      () => askClearAirAssistant({ question: '   ' }),
      (err) => err.statusCode === 400
    );

    const res = await askClearAirAssistant({
      question: 'How do I keep indoor air clean?',
      context: { city: 'Nashik', aqiLevel: 'moderate', profile: 'family' },
    });
    assert.equal(res.provider, 'offline-guide');
    assert.equal(res.geminiConfigured, false);
    assert.equal(res.fallbackReason, 'missing_api_key');
    assert.match(res.reply, /kitchen exhaust/i);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('HTTP handlers enforce methods, parse JSON safely, and never expose secrets', async () => {
  const healthRes = createMockRes();
  handleHealth({}, healthRes);
  assert.equal(healthRes.statusCode, 200);
  const healthJson = JSON.parse(healthRes.body);
  assert.equal(healthJson.status, 'ok');
  assert.equal('apiKey' in healthJson, false);

  const getChatRes = createMockRes();
  await handleChat({ method: 'GET' }, getChatRes);
  assert.equal(getChatRes.statusCode, 405);

  const badJsonReq = Readable.from(['{not valid json']);
  badJsonReq.method = 'POST';
  const badJsonRes = createMockRes();
  await handleChat(badJsonReq, badJsonRes);
  assert.equal(badJsonRes.statusCode, 400);
});

test('askClearAirAssistant retries across fallback Gemini models on 503 high-demand error', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevModel = process.env.GEMINI_MODEL;
  const prevFallbacks = process.env.GEMINI_FALLBACK_MODELS;
  const originalFetch = globalThis.fetch;

  process.env.GEMINI_API_KEY = 'test-key-placeholder';
  process.env.GEMINI_MODEL = 'gemini-2.5-flash';
  process.env.GEMINI_FALLBACK_MODELS = 'gemini-2.5-flash-lite';

  const calledUrls = [];
  globalThis.fetch = async (url) => {
    calledUrls.push(String(url));
    if (String(url).includes('gemini-2.5-flash:')) {
      return new Response(
        JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE' } }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: 'Keep windows closed during rush hour.' }] } },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const res = await askClearAirAssistant({
      question: 'Should I open windows?',
      context: { city: 'Nashik', aqiLevel: 'high' },
    });
    assert.equal(calledUrls.length, 2);
    assert.equal(res.provider, 'gemini');
    assert.equal(res.model, 'gemini-2.5-flash-lite');
    assert.match(res.reply, /Keep windows closed/);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
    if (prevModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = prevModel;
    if (prevFallbacks === undefined) delete process.env.GEMINI_FALLBACK_MODELS;
    else process.env.GEMINI_FALLBACK_MODELS = prevFallbacks;
  }
});
