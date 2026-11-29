/**
 * Live air quality and geocoding service backed by Open-Meteo.
 * Includes server-side caching, in-flight request deduplication,
 * and strict Retry-After / 429 cooldown handling.
 * Never fabricates pollution readings when upstream data is missing or unavailable.
 */

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const REQUEST_TIMEOUT_MS = 9000;

const DEFAULT_CACHE_TTL_MINUTES = 10;
const GEOCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (city coordinates don't change)
const STALE_FALLBACK_MAX_MS = 2 * 60 * 60 * 1000; // Up to 2 hours for stale-on-429 fallback
const DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS = 120;
const MAX_CACHE_ENTRIES = 200;

// In-memory server caches & rate-limit state
const aqiCache = new Map();
const geocodeCache = new Map();
const inFlightAqi = new Map();
const inFlightGeocode = new Map();
let rateLimitedUntilMs = 0;

function getAqiCacheTtlMs() {
  const mins = Number(process.env.AQI_CACHE_TTL_MINUTES);
  if (Number.isFinite(mins) && mins > 0) {
    return Math.round(mins * 60 * 1000);
  }
  return DEFAULT_CACHE_TTL_MINUTES * 60 * 1000;
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP-date) into whole seconds.
 * @param {string | null} headerValue
 * @returns {number | null}
 */
export function parseRetryAfterSeconds(headerValue, nowMs = Date.now()) {
  if (!headerValue) return null;
  const trimmed = String(headerValue).trim();
  if (!trimmed) return null;

  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs > 0 ? secs : 1;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedDateMs)) {
    const diffSecs = Math.ceil((parsedDateMs - nowMs) / 1000);
    return diffSecs > 0 ? diffSecs : 1;
  }

  return null;
}

function setBoundedCache(map, key, value) {
  if (map.has(key)) {
    map.delete(key);
  } else if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

/**
 * Clears in-memory AQI/geocode caches and cooldown state (intended for tests).
 */
export function resetAqiCacheForTests() {
  aqiCache.clear();
  geocodeCache.clear();
  inFlightAqi.clear();
  inFlightGeocode.clear();
  rateLimitedUntilMs = 0;
}

export function getAqiServiceStats() {
  const now = Date.now();
  return {
    aqiCacheEntries: aqiCache.size,
    geocodeCacheEntries: geocodeCache.size,
    cacheTtlSeconds: Math.round(getAqiCacheTtlMs() / 1000),
    rateLimited: now < rateLimitedUntilMs,
    retryAfterSeconds:
      now < rateLimitedUntilMs ? Math.ceil((rateLimitedUntilMs - now) / 1000) : 0,
  };
}

/**
 * Maps numeric US AQI to EPA category metadata and ClearAir's 3-tier planning key.
 * @param {number | null | undefined} usAqi
 * @returns {{ categoryKey: 'low' | 'moderate' | 'high', epaLabel: string, severityBand: string }}
 */
export function classifyUsAqi(usAqi) {
  if (typeof usAqi !== 'number' || Number.isNaN(usAqi)) {
    return {
      categoryKey: 'moderate',
      epaLabel: 'Unavailable',
      severityBand: 'unknown',
    };
  }
  if (usAqi <= 50) {
    return { categoryKey: 'low', epaLabel: 'Good', severityBand: 'good' };
  }
  if (usAqi <= 100) {
    return { categoryKey: 'moderate', epaLabel: 'Moderate', severityBand: 'moderate' };
  }
  if (usAqi <= 150) {
    return {
      categoryKey: 'high',
      epaLabel: 'Unhealthy for Sensitive Groups',
      severityBand: 'sensitive',
    };
  }
  if (usAqi <= 200) {
    return { categoryKey: 'high', epaLabel: 'Unhealthy', severityBand: 'unhealthy' };
  }
  if (usAqi <= 300) {
    return { categoryKey: 'high', epaLabel: 'Very Unhealthy', severityBand: 'very-unhealthy' };
  }
  return { categoryKey: 'high', epaLabel: 'Hazardous', severityBand: 'hazardous' };
}

/**
 * Formats an ISO local timestamp like "2026-11-29T19:00" into "7 PM".
 * @param {string} isoLocal
 * @returns {string}
 */
function formatHourLabel(isoLocal) {
  const match = /T(\d{2}):(\d{2})/.exec(isoLocal || '');
  if (!match) return isoLocal || '';
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12} ${suffix}`;
}

function createRateLimitError(retryAfterSeconds) {
  const waitText =
    retryAfterSeconds >= 60
      ? `about ${Math.ceil(retryAfterSeconds / 60)} minute(s)`
      : `${retryAfterSeconds} seconds`;
  const err = new Error(
    `Open-Meteo rate limit reached (HTTP 429). Please retry in ${waitText}, or switch to Manual Planning Mode.`
  );
  err.code = 'UPSTREAM_RATE_LIMITED';
  err.statusCode = 429;
  err.retryAfterSeconds = retryAfterSeconds;
  return err;
}

/**
 * Fetches JSON with a hard timeout and strict 429 Retry-After tracking.
 * Never retries 429 continuously.
 * @param {string} url
 */
async function fetchJson(url) {
  const now = Date.now();
  if (now < rateLimitedUntilMs) {
    const remaining = Math.max(1, Math.ceil((rateLimitedUntilMs - now) / 1000));
    throw createRateLimitError(remaining);
  }

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (response.status === 429) {
    const headerVal = response.headers?.get?.('retry-after') || null;
    const retryAfterSeconds =
      parseRetryAfterSeconds(headerVal, Date.now()) || DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS;
    rateLimitedUntilMs = Date.now() + retryAfterSeconds * 1000;
    throw createRateLimitError(retryAfterSeconds);
  }

  if (!response.ok) {
    const err = new Error(`Upstream API returned HTTP ${response.status}`);
    err.statusCode = response.status >= 500 ? 502 : response.status;
    err.code = 'UPSTREAM_ERROR';
    throw err;
  }

  return response.json();
}

/**
 * Searches matching cities via Open-Meteo Geocoding API with 24h caching & deduplication.
 * @param {string} query
 * @returns {Promise<Array<{ name: string, admin1: string, country: string, latitude: number, longitude: number, timezone: string }>>}
 */
export async function searchLocations(query) {
  const trimmed = (query || '').trim();
  if (!trimmed) {
    return [];
  }

  const cacheKey = trimmed.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAtMs) {
    return cached.results;
  }

  if (inFlightGeocode.has(cacheKey)) {
    return inFlightGeocode.get(cacheKey);
  }

  const promise = (async () => {
    const [primaryPart, secondaryPart] = trimmed.split(',').map((s) => s.trim());
    const searchTerm = primaryPart || trimmed;

    const url = `${GEOCODING_URL}?name=${encodeURIComponent(searchTerm)}&count=6&language=en&format=json`;
    const data = await fetchJson(url);
    const results = Array.isArray(data?.results) ? data.results : [];

    const mapped = results.map((item) => ({
      name: item.name,
      admin1: item.admin1 || '',
      country: item.country || '',
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone || 'auto',
    }));

    let finalResults = mapped;
    if (secondaryPart) {
      const hint = secondaryPart.toLowerCase();
      const narrowed = mapped.filter(
        (loc) =>
          loc.country.toLowerCase().includes(hint) ||
          loc.admin1.toLowerCase().includes(hint)
      );
      if (narrowed.length > 0) {
        finalResults = narrowed;
      }
    }

    setBoundedCache(geocodeCache, cacheKey, {
      results: finalResults,
      expiresAtMs: Date.now() + GEOCODE_CACHE_TTL_MS,
    });

    return finalResults;
  })();

  inFlightGeocode.set(cacheKey, promise);
  try {
    return await promise;
  } finally {
    inFlightGeocode.delete(cacheKey);
  }
}

/**
 * Computes upcoming hourly forecast entries and real cleanest/peak windows.
 * Returns null windows if insufficient hourly points exist.
 * @param {object} data
 */
export function extractHourlyInsights(data) {
  const times = data?.hourly?.time;
  const aqis = data?.hourly?.us_aqi;
  const pm25s = data?.hourly?.pm2_5;
  const currentTime = data?.current?.time || '';

  if (!Array.isArray(times) || !Array.isArray(aqis) || times.length === 0) {
    return { hourlyForecast: [], cleanestWindow: null, peakWindow: null };
  }

  const currentHourPrefix = currentTime.slice(0, 13);
  let startIdx = times.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
  if (startIdx < 0) startIdx = 0;

  const hourlyForecast = [];
  for (let i = startIdx; i < Math.min(times.length, startIdx + 16); i += 1) {
    const usAqi = typeof aqis[i] === 'number' ? Math.round(aqis[i]) : null;
    const pm25 = typeof pm25s?.[i] === 'number' ? Number(pm25s[i].toFixed(1)) : null;
    hourlyForecast.push({
      time: times[i],
      hourLabel: formatHourLabel(times[i]),
      usAqi,
      pm25,
    });
  }

  const validHours = hourlyForecast.filter((h) => typeof h.usAqi === 'number');
  if (validHours.length < 2) {
    return { hourlyForecast, cleanestWindow: null, peakWindow: null };
  }

  let cleanest = validHours[0];
  let peak = validHours[0];
  for (const entry of validHours) {
    if (entry.usAqi < cleanest.usAqi) cleanest = entry;
    if (entry.usAqi > peak.usAqi) peak = entry;
  }

  return {
    hourlyForecast,
    cleanestWindow: {
      hourLabel: cleanest.hourLabel,
      time: cleanest.time,
      usAqi: cleanest.usAqi,
    },
    peakWindow: {
      hourLabel: peak.hourLabel,
      time: peak.time,
      usAqi: peak.usAqi,
    },
  };
}

function decorateCachePayload(entry, { hit, stale, reason = null, retryAfterSeconds = null }) {
  const now = Date.now();
  const ageSeconds = Math.max(0, Math.round((now - entry.cachedAtMs) / 1000));
  const ttlSeconds = Math.round(entry.ttlMs / 1000);
  const status = !hit ? 'live' : stale ? 'stale-cached' : 'cached';

  return {
    ...entry.payload,
    cache: {
      status,
      hit,
      stale,
      cachedAt: new Date(entry.cachedAtMs).toISOString(),
      expiresAt: new Date(entry.expiresAtMs).toISOString(),
      ageSeconds,
      ttlSeconds,
      reason,
      retryAfterSeconds,
    },
  };
}

/**
 * Fetches verified live AQI and pollutant concentrations for a city or coordinates,
 * backed by a 10-minute server cache, in-flight deduplication, and Retry-After respect.
 * @param {{ city?: string, lat?: number, lon?: number, label?: string }} params
 */
export async function getLiveAqi({ city, lat, lon, label }) {
  const hasCoords =
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lon);

  let primaryCacheKey = '';

  if (hasCoords) {
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      const err = new Error('Coordinates must be valid latitude (-90..90) and longitude (-180..180).');
      err.code = 'INVALID_COORDS';
      err.statusCode = 400;
      throw err;
    }
    primaryCacheKey = `coords:${lat.toFixed(2)},${lon.toFixed(2)}`;
  } else {
    const cleanCity = (city || '').trim();
    if (!cleanCity) {
      const err = new Error('Please enter a city name or use your current location.');
      err.code = 'EMPTY_CITY';
      err.statusCode = 400;
      throw err;
    }
    primaryCacheKey = `city:${cleanCity.toLowerCase()}`;
  }

  const now = Date.now();
  const cachedEntry = aqiCache.get(primaryCacheKey);

  // Serve fresh cached response within TTL without hitting Open-Meteo
  if (cachedEntry && now < cachedEntry.expiresAtMs) {
    return decorateCachePayload(cachedEntry, { hit: true, stale: false });
  }

  // Deduplicate concurrent upstream fetches for the same location
  if (inFlightAqi.has(primaryCacheKey)) {
    return inFlightAqi.get(primaryCacheKey);
  }

  const fetchTask = (async () => {
    try {
      let resolvedLocation = null;

      if (hasCoords) {
        resolvedLocation = {
          name: (label || '').trim() || `GPS (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
          admin1: '',
          country: '',
          latitude: lat,
          longitude: lon,
          timezone: 'auto',
        };
      } else {
        const cleanCity = (city || '').trim();
        const matches = await searchLocations(cleanCity);
        if (matches.length === 0) {
          const err = new Error(
            `Could not find a matching city for "${cleanCity}". Try another city name or nearby metro area.`
          );
          err.code = 'CITY_NOT_FOUND';
          err.statusCode = 404;
          throw err;
        }
        resolvedLocation = matches[0];
      }

      const aqUrl = new URL(AIR_QUALITY_URL);
      aqUrl.searchParams.set('latitude', String(resolvedLocation.latitude));
      aqUrl.searchParams.set('longitude', String(resolvedLocation.longitude));
      aqUrl.searchParams.set(
        'current',
        'us_aqi,european_aqi,pm10,pm2_5,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide'
      );
      aqUrl.searchParams.set('hourly', 'us_aqi,pm2_5');
      aqUrl.searchParams.set('forecast_days', '2');
      aqUrl.searchParams.set('timezone', 'auto');

      const data = await fetchJson(aqUrl.toString());
      const current = data?.current;
      const units = data?.current_units || {};

      if (!current || typeof current.us_aqi !== 'number') {
        const err = new Error(
          'Air quality provider did not return current AQI measurements for this location.'
        );
        err.code = 'NO_READINGS';
        err.statusCode = 502;
        throw err;
      }

      const usAqi = Math.round(current.us_aqi);
      const classification = classifyUsAqi(usAqi);
      const { hourlyForecast, cleanestWindow, peakWindow } = extractHourlyInsights(data);

      const fetchedAtMs = Date.now();
      const ttlMs = getAqiCacheTtlMs();

      const payload = {
        status: 'ok',
        location: {
          name: resolvedLocation.name,
          admin1: resolvedLocation.admin1,
          country: resolvedLocation.country,
          latitude: Number(data.latitude ?? resolvedLocation.latitude),
          longitude: Number(data.longitude ?? resolvedLocation.longitude),
          timezone: data.timezone || resolvedLocation.timezone || 'UTC',
        },
        current: {
          usAqi,
          europeanAqi:
            typeof current.european_aqi === 'number' ? Math.round(current.european_aqi) : null,
          categoryKey: classification.categoryKey,
          epaLabel: classification.epaLabel,
          severityBand: classification.severityBand,
          pm25: typeof current.pm2_5 === 'number' ? Number(current.pm2_5.toFixed(1)) : null,
          pm10: typeof current.pm10 === 'number' ? Number(current.pm10.toFixed(1)) : null,
          no2:
            typeof current.nitrogen_dioxide === 'number'
              ? Number(current.nitrogen_dioxide.toFixed(1))
              : null,
          o3: typeof current.ozone === 'number' ? Number(current.ozone.toFixed(1)) : null,
          so2:
            typeof current.sulphur_dioxide === 'number'
              ? Number(current.sulphur_dioxide.toFixed(1))
              : null,
          co:
            typeof current.carbon_monoxide === 'number'
              ? Number(current.carbon_monoxide.toFixed(0))
              : null,
          units: {
            pm25: units.pm2_5 || 'μg/m³',
            pm10: units.pm10 || 'μg/m³',
            no2: units.nitrogen_dioxide || 'μg/m³',
            o3: units.ozone || 'μg/m³',
            so2: units.sulphur_dioxide || 'μg/m³',
            co: units.carbon_monoxide || 'μg/m³',
          },
          observedAt: current.time || null,
        },
        hourlyForecast,
        windows: {
          cleanestWindow,
          peakWindow,
        },
        source: {
          name: 'Open-Meteo Air Quality (Copernicus CAMS)',
          url: 'https://open-meteo.com/en/docs/air-quality-api',
          type: 'live-model',
        },
        fetchedAt: new Date(fetchedAtMs).toISOString(),
      };

      const entry = {
        payload,
        cachedAtMs: fetchedAtMs,
        expiresAtMs: fetchedAtMs + ttlMs,
        ttlMs,
      };

      setBoundedCache(aqiCache, primaryCacheKey, entry);
      const coordAliasKey = `coords:${Number(payload.location.latitude).toFixed(2)},${Number(
        payload.location.longitude
      ).toFixed(2)}`;
      if (coordAliasKey !== primaryCacheKey) {
        setBoundedCache(aqiCache, coordAliasKey, entry);
      }

      return decorateCachePayload(entry, { hit: false, stale: false });
    } catch (error) {
      // If upstream is rate-limited or transiently down, serve recent real cached reading if available
      const isTransientFailure =
        error.code === 'UPSTREAM_RATE_LIMITED' ||
        error.code === 'UPSTREAM_ERROR' ||
        error.name === 'TimeoutError' ||
        error.name === 'AbortError' ||
        error instanceof TypeError;

      if (
        isTransientFailure &&
        cachedEntry &&
        Date.now() - cachedEntry.cachedAtMs <= STALE_FALLBACK_MAX_MS
      ) {
        return decorateCachePayload(cachedEntry, {
          hit: true,
          stale: true,
          reason:
            error.code === 'UPSTREAM_RATE_LIMITED'
              ? 'rate_limited'
              : 'upstream_unavailable',
          retryAfterSeconds: error.retryAfterSeconds || null,
        });
      }

      throw error;
    }
  })();

  inFlightAqi.set(primaryCacheKey, fetchTask);
  try {
    return await fetchTask;
  } finally {
    inFlightAqi.delete(primaryCacheKey);
  }
}
