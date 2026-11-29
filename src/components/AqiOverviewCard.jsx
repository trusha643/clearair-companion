import React from 'react';
import {
  Activity,
  Clock,
  ExternalLink,
  ShieldAlert,
  SlidersHorizontal,
  Wind,
} from 'lucide-react';

function formatTimestamp(isoString) {
  if (!isoString) return 'Unavailable';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatObservedTime(localIso, timezone) {
  if (!localIso) return 'Unavailable';
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(localIso);
  if (!match) return localIso;
  return `${match[1]} · ${match[2]}${timezone ? ` (${timezone})` : ''}`;
}

export default function AqiOverviewCard({
  dataMode,
  aqiData,
  loading,
  manualAqi,
  onEnableLive,
}) {
  if (loading && !aqiData) {
    return (
      <section className="aqi-overview-card loading" aria-busy="true" aria-label="Loading live air quality">
        <div className="skeleton-row">
          <div className="skeleton-box lg" />
          <div className="skeleton-col">
            <div className="skeleton-line wide" />
            <div className="skeleton-line mid" />
            <div className="skeleton-grid">
              <div className="skeleton-pill" />
              <div className="skeleton-pill" />
              <div className="skeleton-pill" />
              <div className="skeleton-pill" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Honest Manual Mode or Offline Unavailable state — never fabricates readings
  if (dataMode === 'manual' || !aqiData) {
    const manualLabel =
      manualAqi === 'low' ? 'Good (Manual)' : manualAqi === 'high' ? 'Poor (Manual)' : 'Moderate (Manual)';
    return (
      <section className="aqi-overview-card manual" aria-label="Manual planning mode status">
        <div className="aqi-manual-body">
          <div className="aqi-badge-box neutral">
            <SlidersHorizontal size={22} aria-hidden="true" />
            <span>—</span>
            <small>NO LIVE READING</small>
          </div>
          <div className="aqi-manual-copy">
            <div className="eyebrow">
              <ShieldAlert size={13} aria-hidden="true" /> MANUAL PLANNING MODE · {manualLabel.toUpperCase()}
            </div>
            <h2>Live sensor values are paused or unavailable</h2>
            <p>
              ClearAir never fabricates AQI or pollutant measurements. Numeric values show{' '}
              <strong>—</strong> until a live check succeeds. Use the controls below to plan for{' '}
              <strong>Good</strong>, <strong>Moderate</strong>, or <strong>Poor</strong> conditions.
            </p>
            <div className="source-meta">
              <span>Source: Manual user selection (no external feed active)</span>
              <button type="button" className="btn-mini" onClick={onEnableLive}>
                Try live AQI fetch
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const { location, current, source, fetchedAt, windows } = aqiData;
  const locationDisplay = [location.name, location.admin1, location.country]
    .filter(Boolean)
    .join(', ');

  const pollutants = [
    { label: 'PM2.5', value: current.pm25, unit: current.units?.pm25 || 'μg/m³' },
    { label: 'PM10', value: current.pm10, unit: current.units?.pm10 || 'μg/m³' },
    { label: 'NO₂', value: current.no2, unit: current.units?.no2 || 'μg/m³' },
    { label: 'Ozone (O₃)', value: current.o3, unit: current.units?.o3 || 'μg/m³' },
  ];

  return (
    <section
      className={`aqi-overview-card band-${current.severityBand} ${loading ? 'is-refreshing' : ''}`}
      aria-label="Live air quality overview"
    >
      <div className="aqi-main-grid">
        <div className={`aqi-score-panel band-${current.severityBand}`}>
          <span className="aqi-scale-label">US AQI (LIVE)</span>
          <div className="aqi-number">{current.usAqi}</div>
          <div className="aqi-epa-pill">{current.epaLabel}</div>
          {typeof current.europeanAqi === 'number' && (
            <span className="eaqi-sub">European AQI: {current.europeanAqi}</span>
          )}
        </div>

        <div className="aqi-details-panel">
          <div className="aqi-location-head">
            <div>
              <span className="eyebrow">
                <Activity size={13} aria-hidden="true" /> LIVE ATMOSPHERIC READING
              </span>
              <h2>{locationDisplay}</h2>
            </div>

            {windows?.cleanestWindow && (
              <div className="window-callout">
                <Wind size={15} aria-hidden="true" />
                <div>
                  <small>CLEANEST UPCOMING HOUR</small>
                  <strong>
                    {windows.cleanestWindow.hourLabel} (AQI {windows.cleanestWindow.usAqi})
                  </strong>
                </div>
              </div>
            )}
          </div>

          <div className="pollutants-grid">
            {pollutants.map((p) => (
              <div className="pollutant-card" key={p.label}>
                <span className="pollutant-name">{p.label}</span>
                <strong className="pollutant-val">
                  {p.value !== null && p.value !== undefined ? p.value : '—'}
                </strong>
                <span className="pollutant-unit">{p.value !== null ? p.unit : 'Unavailable'}</span>
              </div>
            ))}
          </div>

          <div className="source-meta">
            <span className="meta-item">
              <Clock size={13} aria-hidden="true" />
              Observed: <strong>{formatObservedTime(current.observedAt, location.timezone)}</strong>
            </span>
            <span className="meta-item">
              Fetched: <strong>{formatTimestamp(fetchedAt)}</strong>
            </span>
            <a
              className="meta-source-link"
              href={source.url}
              target="_blank"
              rel="noreferrer"
            >
              Source: {source.name} <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

