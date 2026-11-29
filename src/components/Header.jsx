import React from 'react';
import { Wind, Radio, SlidersHorizontal } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'today', label: 'Today' },
  { id: 'family', label: 'Family' },
  { id: 'home-air', label: 'Home air' },
  { id: 'commute', label: 'Commute' },
  { id: 'assistant', label: 'Ask AI' },
];

export default function Header({ activeSection, onNavigate, dataMode }) {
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
        className={`mode-pill ${dataMode === 'live' ? 'is-live' : 'is-manual'}`}
        title={
          dataMode === 'live'
            ? 'Showing live Open-Meteo AQI readings'
            : 'Manual planning mode (no live readings displayed)'
        }
      >
        {dataMode === 'live' ? <Radio size={13} /> : <SlidersHorizontal size={13} />}
        <span>{dataMode === 'live' ? 'LIVE AQI' : 'MANUAL MODE'}</span>
      </div>
    </header>
  );
}

