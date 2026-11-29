/**
 * Live air quality and geocoding service backed by Open-Meteo.
 * Never fabricates pollution readings when upstream data is missing or unavailable.
 */

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const REQUEST_TIMEOUT_MS = 9000;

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
 * Formats an ISO local timestamp like "2026-11-29T19:00" into "19:00" or "7 PM".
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

/**
 * Fetches JSON with a hard timeout and descriptive upstream error handling.
 * @param {string} url
 */
async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const err = new Error(`Upstream API returned HTTP ${response.status}`);
    err.statusCode = response.status;
    throw err;
  }
  return response.json();
}

/**
 * Searches matching cities via Open-Meteo Geocoding API.
 * @param {string} query
 * @returns {Promise<Array<{ name: string, admin1: string, country: string, latitude: number, longitude: number, timezone: string }>>}
 */
export async function searchLocations(query) {
  const trimmed = (query || '').trim();
  if (!trimmed) {
    return [];
  }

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

  if (secondaryPart) {
    const hint = secondaryPart.toLowerCase();
    const narrowed = mapped.filter(
      (loc) =>
        loc.country.toLowerCase().includes(hint) ||
        loc.admin1.toLowerCase().includes(hint)
    );
    if (narrowed.length > 0) {
      return narrowed;
    }
  }

  return mapped;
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

  // Match starting from current observation hour (compare YYYY-MM-DDTHH prefix)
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

/**
 * Fetches verified live AQI and pollutant concentrations for a city or coordinates.
 * @param {{ city?: string, lat?: number, lon?: number, label?: string }} params
 */
export async function getLiveAqi({ city, lat, lon, label }) {
  let resolvedLocation = null;

  const hasCoords =
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lon);

  if (hasCoords) {
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      const err = new Error('Coordinates must be valid latitude (-90..90) and longitude (-180..180).');
      err.code = 'INVALID_COORDS';
      err.statusCode = 400;
      throw err;
    }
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
    if (!cleanCity) {
      const err = new Error('Please enter a city name or use your current location.');
      err.code = 'EMPTY_CITY';
      err.statusCode = 400;
      throw err;
    }

    const matches = await searchLocations(cleanCity);
    if (matches.length === 0) {
      const err = new Error(`Could not find a matching city for "${cleanCity}". Try another city name or nearby metro area.`);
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
    const err = new Error('Air quality provider did not return current AQI measurements for this location.');
    err.code = 'NO_READINGS';
    err.statusCode = 502;
    throw err;
  }

  const usAqi = Math.round(current.us_aqi);
  const classification = classifyUsAqi(usAqi);
  const { hourlyForecast, cleanestWindow, peakWindow } = extractHourlyInsights(data);

  return {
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
      europeanAqi: typeof current.european_aqi === 'number' ? Math.round(current.european_aqi) : null,
      categoryKey: classification.categoryKey,
      epaLabel: classification.epaLabel,
      severityBand: classification.severityBand,
      pm25: typeof current.pm2_5 === 'number' ? Number(current.pm2_5.toFixed(1)) : null,
      pm10: typeof current.pm10 === 'number' ? Number(current.pm10.toFixed(1)) : null,
      no2: typeof current.nitrogen_dioxide === 'number' ? Number(current.nitrogen_dioxide.toFixed(1)) : null,
      o3: typeof current.ozone === 'number' ? Number(current.ozone.toFixed(1)) : null,
      so2: typeof current.sulphur_dioxide === 'number' ? Number(current.sulphur_dioxide.toFixed(1)) : null,
      co: typeof current.carbon_monoxide === 'number' ? Number(current.carbon_monoxide.toFixed(0)) : null,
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
    fetchedAt: new Date().toISOString(),
  };
}

