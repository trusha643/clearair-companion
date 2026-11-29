import {
  getAqiServiceStats,
  getLiveAqi,
  searchLocations,
} from './services/aqiService.js';
import { askClearAirAssistant } from './services/geminiService.js';

/**
 * Reads JSON body from a Node IncomingMessage (Connect / Vercel / Express without body parser).
 * @param {import('http').IncomingMessage & { body?: any }} req
 */
export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  const chunks = [];
  let totalBytes = 0;
  const MAX_BYTES = 32 * 1024;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
    totalBytes += buf.length;
    if (totalBytes > MAX_BYTES) {
      const err = new Error('Request payload too large.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON payload.');
    err.statusCode = 400;
    throw err;
  }
}

/**
 * Writes a JSON response with consistent headers for Express, Connect, or Vercel.
 */
export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function handleHealth(_req, res) {
  sendJson(res, 200, {
    status: 'ok',
    service: 'clearair-api',
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    aqiProvider: 'Open-Meteo Air Quality (Copernicus CAMS)',
    aqiCache: getAqiServiceStats(),
    timestamp: new Date().toISOString(),
  });
}

export async function handleLocations(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const q = url.searchParams.get('q') || '';
    const locations = await searchLocations(q);
    sendJson(res, 200, { status: 'ok', results: locations });
  } catch (error) {
    if (error.retryAfterSeconds) {
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
    }
    sendJson(res, error.statusCode || 502, {
      status: 'error',
      code: error.code || 'LOCATION_SEARCH_FAILED',
      retryAfterSeconds: error.retryAfterSeconds || null,
      error: error.message || 'Failed to search locations.',
    });
  }
}

export async function handleAqi(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const city = url.searchParams.get('city') || undefined;
    const label = url.searchParams.get('label') || undefined;
    const latParam = url.searchParams.get('lat');
    const lonParam = url.searchParams.get('lon');

    const lat = latParam !== null && latParam !== '' ? Number(latParam) : undefined;
    const lon = lonParam !== null && lonParam !== '' ? Number(lonParam) : undefined;

    const payload = await getLiveAqi({ city, lat, lon, label });
    sendJson(res, 200, payload);
  } catch (error) {
    const statusCode = error.statusCode || 502;
    if (error.retryAfterSeconds) {
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
    }
    sendJson(res, statusCode, {
      status: 'error',
      code: error.code || 'AQI_FETCH_FAILED',
      retryAfterSeconds: error.retryAfterSeconds || null,
      error:
        error.message ||
        'Live air quality data is temporarily unavailable. Switch to Manual Planning Mode to continue.',
    });
  }
}

export async function handleChat(req, res) {
  try {
    if (req.method !== 'POST') {
      sendJson(res, 405, { status: 'error', error: 'Method not allowed. Use POST.' });
      return;
    }
    const body = await readJsonBody(req);
    const result = await askClearAirAssistant({
      question: body.question,
      history: body.history,
      context: body.context,
    });
    sendJson(res, 200, { status: 'ok', ...result });
  } catch (error) {
    sendJson(res, error.statusCode || 500, {
      status: 'error',
      error: error.message || 'Unable to process your question right now.',
    });
  }
}

