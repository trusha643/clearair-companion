import React from 'react';
import { Wind, Radio, SlidersHorizontal, Database } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'today', label: 'Today' },
  { id: 'family', label: 'Family' },
  { id: 'home-air', label: 'Home air' },
  { id: 'commute', label: 'Commute' },
  { id: 'assistant', label: 'Ask AI' },
];

export default function Header({ activeSection, onNavigate, dataMode, cacheStatus }) {
  const isManual = dataMode === 'manual';
  const isCached = !isManual && (cacheStatus === 'cached' || cacheStatus === 'stale-cached');

  const pillClass = isManual ? 'is-manual' : isCached ? 'is-cached' : 'is-live';
  const pillLabel = isManual
    ? 'MANUAL MODE'
    : cacheStatus === 'stale-cached'
      ? 'STALE CACHE'
      : isCached
        ? 'CACHED AQI'
        : 'LIVE AQI';

  return (
    <header className="site-header">
      <a
        className="brand"
        href="#top"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('today');
        }}
      >
        <span className="brandmark" aria-hidden="true">
          <Wind size={20} />
        </span>
        <span>
          clearair<span className="dot">.</span>
        </span>
      </a>

      <nav aria-label="Primary navigation" className="main-nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={activeSection === item.id ? 'active' : ''}
            onClick={() => onNavigate(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div
        className={`mode-pill ${pillClass}`}
        title={
          isManual
            ? 'Manual planning mode (no live readings displayed)'
            : isCached
              ? 'Serving cached Open-Meteo AQI reading from server cache'
              : 'Showing fresh live Open-Meteo AQI readings'
        }
      >
        {isManual ? (
          <SlidersHorizontal size={13} />
        ) : isCached ? (
          <Database size={13} />
        ) : (
          <Radio size={13} />
        )}
        <span>{pillLabel}</span>
      </div>
    </header>
  );
}
