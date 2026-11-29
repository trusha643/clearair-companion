import React from 'react';
import { CheckCircle2, Home, Wind } from 'lucide-react';
import { INDOOR_CHECKLIST } from '../data/guidance';

export default function IndoorAirSection({
  aqiLevel,
  dataMode,
  windows,
  indoorDone,
  onToggleIndoor,
}) {
  const cleanest = windows?.cleanestWindow;
  const peak = windows?.peakWindow;

  let ventilationNote =
    'Open opposite windows briefly during calmer mid-day or low-traffic hours, and close exterior windows during morning/evening rush hour.';
  if (aqiLevel === 'high') {
    ventilationNote =
      'Keep exterior windows and balcony doors closed during pollution peaks. Focus on indoor source control and HEPA air filtration instead of passive ventilation.';
  } else if (aqiLevel === 'low') {
    ventilationNote =
      'Outdoor air is supportive for 15–30 minutes of cross-ventilation to flush indoor humidity, CO₂, and cooking byproducts.';
  }

  return (
    <section className="feature-section" id="home-air" aria-label="Indoor pollution prevention">
      <div className="section-head">
        <div>
          <div className="eyebrow">
            <Home size={13} aria-hidden="true" /> INDOOR POLLUTION PREVENTION
          </div>
          <h2>Keep your indoor air cleaner than the street</h2>
        </div>
        <span className="badge-soft">
          {indoorDone.length}/{INDOOR_CHECKLIST.length} habits checked
        </span>
      </div>

      <div className="indoor-grid">
        <article className="ventilation-card">
          <div className="icon-chip">
            <Wind size={18} aria-hidden="true" />
          </div>
          <h3>Ventilation &amp; clean-room timing</h3>
          <p>{ventilationNote}</p>

          {dataMode === 'live' && cleanest && peak ? (
            <div className="window-metrics">
              <div className="window-stat good">
                <small>BEST WINDOW TO AIR OUT</small>
                <strong>
                  {cleanest.hourLabel} (AQI {cleanest.usAqi})
                </strong>
              </div>
              <div className="window-stat peak">
                <small>KEEP WINDOWS CLOSED AROUND</small>
                <strong>
                  {peak.hourLabel} (AQI {peak.usAqi})
                </strong>
              </div>
            </div>
          ) : (
            <div className="empty-mini-note">
              Live hourly ventilation windows appear automatically when live AQI data is active.
            </div>
          )}
        </article>

        <div className="indoor-checklist">
          {INDOOR_CHECKLIST.map((item) => {
            const checked = indoorDone.includes(item.id);
            return (
              <button
                type="button"
                key={item.id}
                className={`indoor-item ${checked ? 'checked' : ''}`}
                onClick={() => onToggleIndoor(item.id)}
                aria-pressed={checked}
              >
                <span className="check" aria-hidden="true">
                  {checked ? <CheckCircle2 size={18} /> : <span />}
                </span>
                <span className="indoor-copy">
                  <span className="room-tag">{item.room}</span>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

