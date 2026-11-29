import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {
  classifyUsAqi,
  extractHourlyInsights,
  getLiveAqi,
  parseRetryAfterSeconds,
  resetAqiCacheForTests,
} from '../server/services/aqiService.js';
import {
  askClearAirAssistant,
  buildOfflineGuidance,
} from '../server/services/geminiService.js';
import {
  handleAqi,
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

test('parseRetryAfterSeconds handles numeric seconds and HTTP-date headers', () => {
  assert.equal(parseRetryAfterSeconds('45'), 45);
  assert.equal(parseRetryAfterSeconds('0'), 1);
  const futureDate = new Date(Date.now() + 90_000).toUTCString();
  const parsed = parseRetryAfterSeconds(futureDate);
  assert.ok(parsed >= 88 && parsed <= 91);
  assert.equal(parseRetryAfterSeconds(null), null);
});

test('getLiveAqi caches responses, deduplicates concurrent calls, and respects 429 Retry-After without retrying', async () => {
  resetAqiCacheForTests();
  const originalFetch = globalThis.fetch;
  let geocodeCalls = 0;
  let aqCalls = 0;

  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s.includes('geocoding-api.open-meteo.com')) {
      geocodeCalls += 1;
      return new Response(
        JSON.stringify({
          results: [
            {
              name: 'Nashik',
              admin1: 'Maharashtra',
              country: 'India',
              latitude: 20.0,
              longitude: 73.78,
              timezone: 'Asia/Kolkata',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    aqCalls += 1;
    return new Response(
      JSON.stringify({
        latitude: 20.0,
        longitude: 73.78,
        timezone: 'Asia/Kolkata',
        current: {
          time: '2026-11-29T22:00',
          us_aqi: 92,
          european_aqi: 48,
          pm2_5: 31.2,
          pm10: 44.0,
          nitrogen_dioxide: 15.0,
          ozone: 70.0,
        },
        current_units: { pm2_5: 'μg/m³' },
        hourly: {
          time: ['2026-11-29T22:00', '2026-11-29T23:00'],
          us_aqi: [92, 80],
          pm2_5: [31.2, 26.0],
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    // Concurrent calls should deduplicate into 1 geocode + 1 AQI fetch
    const [first, second] = await Promise.all([
      getLiveAqi({ city: 'Nashik' }),
      getLiveAqi({ city: 'Nashik' }),
    ]);
    assert.equal(geocodeCalls, 1);
    assert.equal(aqCalls, 1);
    assert.equal(first.cache.status, 'live');
    assert.equal(first.cache.hit, false);
    assert.equal(second.current.usAqi, 92);

    // Subsequent call within 10-minute cache window must be served from cache
    const third = await getLiveAqi({ city: 'Nashik' });
    assert.equal(geocodeCalls, 1);
    assert.equal(aqCalls, 1);
    assert.equal(third.cache.status, 'cached');
    assert.equal(third.cache.hit, true);
    assert.equal(third.cache.stale, false);

    // Now test 429 Retry-After enforcement with uncached city
    let rateLimitCalls = 0;
    globalThis.fetch = async () => {
      rateLimitCalls += 1;
      return new Response('Too Many Requests', {
        status: 429,
        headers: { 'Retry-After': '75' },
      });
    };

    const res429 = createMockRes();
    await handleAqi({ url: '/api/aqi?city=Pune' }, res429);
    assert.equal(res429.statusCode, 429);
    assert.equal(res429.headers['retry-after'], '75');
    const body429 = JSON.parse(res429.body);
    assert.equal(body429.code, 'UPSTREAM_RATE_LIMITED');
    assert.equal(body429.retryAfterSeconds, 75);
    assert.equal(rateLimitCalls, 1);

    // Calling again during cooldown must NOT hit upstream fetch
    const resCooldown = createMockRes();
    await handleAqi({ url: '/api/aqi?city=Mumbai' }, resCooldown);
    assert.equal(resCooldown.statusCode, 429);
    assert.equal(rateLimitCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    resetAqiCacheForTests();
  }
});
