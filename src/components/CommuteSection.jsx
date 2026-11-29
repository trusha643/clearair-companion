import React from 'react';
import { Bike, Clock, Leaf } from 'lucide-react';
import { COMMUTE_MODES } from '../data/guidance';

function getBarColorClass(aqi) {
  if (typeof aqi !== 'number') return 'unknown';
  if (aqi <= 50) return 'good';
  if (aqi <= 100) return 'moderate';
  return 'poor';
}

export default function CommuteSection({ aqiLevel, dataMode, hourlyForecast, windows }) {
  const validHours = Array.isArray(hourlyForecast)
    ? hourlyForecast.filter((h) => typeof h.usAqi === 'number').slice(0, 12)
    : [];
  const maxAqi = validHours.length
    ? Math.max(...validHours.map((h) => h.usAqi), 100)
    : 150;

  return (
    <section className="feature-section" id="commute" aria-label="Low-emission commute guidance">
      <div className="section-head">
        <div>
          <div className="eyebrow">
            <Bike size={13} aria-hidden="true" /> LOW-EMISSION COMMUTE PLANNER
          </div>
          <h2>Lower your exposure &amp; emissions on the move</h2>
        </div>
        {dataMode === 'live' && windows?.cleanestWindow && (
          <span className="badge-soft">
            Cleanest departure: {windows.cleanestWindow.hourLabel} (AQI {windows.cleanestWindow.usAqi})
          </span>
        )}
      </div>

      <div className="hourly-panel">
        <div className="hourly-head">
          <div>
            <strong>Upcoming hourly AQI outlook</strong>
            <span>
              {dataMode === 'live' && validHours.length > 0
                ? 'Real Open-Meteo hourly US AQI forecast for route timing'
                : 'Hourly chart requires live AQI data — manual mode never fabricates forecast bars'}
            </span>
          </div>
          <Clock size={16} aria-hidden="true" />
        </div>

        {dataMode === 'live' && validHours.length > 0 ? (
          <div className="hourly-bars" role="img" aria-label="Upcoming hourly US AQI forecast">
            {validHours.map((slot) => {
              const heightPct = Math.max(16, Math.round((slot.usAqi / maxAqi) * 100));
              const isCleanest = windows?.cleanestWindow?.time === slot.time;
              return (
                <div className={`hour-col ${isCleanest ? 'is-best' : ''}`} key={slot.time}>
                  <span className="hour-val">{slot.usAqi}</span>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${getBarColorClass(slot.usAqi)}`}
                      style={{ height: `${heightPct}%` }}
                      title={`${slot.hourLabel}: US AQI ${slot.usAqi}${slot.pm25 !== null ? `, PM2.5 ${slot.pm25} μg/m³` : ''}`}
                    />
                  </div>
                  <span className="hour-label">{slot.hourLabel}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state-box">
            <p>
              <strong>No live hourly chart in Manual Mode.</strong> Travel outside peak rush hours
              (typically early morning or mid-afternoon) and choose quieter side streets away from
              idling traffic.
            </p>
          </div>
        )}
      </div>

      <div className="commute-cards">
        {COMMUTE_MODES.map((mode) => (
          <article className="commute-card" key={mode.id}>
            <div className="commute-badge">
              <Leaf size={13} aria-hidden="true" /> {mode.emissionImpact}
            </div>
            <h3>{mode.title}</h3>
            <p>{mode.guidance[aqiLevel]}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

