import React, { useState } from 'react';
import {
  MapPin,
  Search,
  LocateFixed,
  RefreshCw,
  SlidersHorizontal,
  Radio,
  AlertCircle,
} from 'lucide-react';
import { QUICK_CITIES } from '../data/guidance';

export default function LocationBar({
  cityInput,
  onCityInputChange,
  onSearchCity,
  onUseMyLocation,
  onRefresh,
  onToggleMode,
  dataMode,
  loading,
  geoLoading,
  error,
  retryCountdown = 0,
  suggestions,
  onSelectSuggestion,
  onClearSuggestions,
}) {
  const [focused, setFocused] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSearchCity(cityInput);
  };

  return (
    <section className="location-bar" aria-label="Location and air quality source controls">
      <div className="location-top">
        <form className="city-search-form" onSubmit={handleSubmit} role="search">
          <label htmlFor="city-search-input" className="sr-only">
            Search city for live air quality
          </label>
          <div className="city-input-wrap">
            <MapPin size={16} className="pin-icon" aria-hidden="true" />
            <input
              id="city-search-input"
              type="text"
              value={cityInput}
              onChange={(e) => onCityInputChange(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 180)}
              placeholder="Enter city (e.g. Nashik, Delhi, London)"
              autoComplete="off"
            />
            {focused && suggestions.length > 0 && (
              <ul className="suggestions-menu" role="listbox" aria-label="Matching cities">
                {suggestions.map((loc) => {
                  const display = [loc.name, loc.admin1, loc.country]
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <li key={`${loc.name}-${loc.latitude}-${loc.longitude}`}>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          onSelectSuggestion(loc);
                          onClearSuggestions();
                        }}
                      >
                        <MapPin size={13} aria-hidden="true" />
                        <span>{display}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="submit"
            className="btn-secondary"
            disabled={loading || !cityInput.trim()}
          >
            <Search size={15} aria-hidden="true" />
            <span>{loading ? 'Checking…' : 'Check AQI'}</span>
          </button>
        </form>

        <div className="location-actions">
          <button
            type="button"
            className="btn-ghost"
            onClick={onUseMyLocation}
            disabled={loading || geoLoading}
            title="Use browser GPS location"
          >
            <LocateFixed size={15} aria-hidden="true" />
            <span>{geoLoading ? 'Locating…' : 'Near me'}</span>
          </button>

          <button
            type="button"
            className="btn-ghost"
            onClick={onRefresh}
            disabled={loading || retryCountdown > 0}
            title={
              retryCountdown > 0
                ? `Cooldown active (${retryCountdown}s remaining)`
                : 'Refresh air quality readings (uses 10-minute server cache)'
            }
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} aria-hidden="true" />
            <span>{retryCountdown > 0 ? `Wait ${retryCountdown}s` : 'Refresh'}</span>
          </button>

          <button
            type="button"
            className={`btn-mode ${dataMode === 'manual' ? 'active' : ''}`}
            onClick={onToggleMode}
            title="Switch between Live AQI API and Manual Planning Mode"
          >
            {dataMode === 'live' ? (
              <>
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>Manual mode</span>
              </>
            ) : (
              <>
                <Radio size={14} aria-hidden="true" />
                <span>Use live AQI</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="quick-cities-row">
        <span className="muted-label">QUICK CITIES</span>
        <div className="quick-chips">
          {QUICK_CITIES.map((cityName) => (
            <button
              key={cityName}
              type="button"
              className="chip-btn"
              onClick={() => onSearchCity(cityName)}
              disabled={loading}
            >
              {cityName}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="inline-alert error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <div className="alert-copy">
            <strong>Unable to load live AQI:</strong> {error}
          </div>
          <div className="alert-actions">
            <button
              type="button"
              className="btn-mini"
              onClick={onRefresh}
              disabled={loading || retryCountdown > 0}
            >
              {retryCountdown > 0 ? `Retry in ${retryCountdown}s` : 'Retry'}
            </button>
            {dataMode === 'live' && (
              <button type="button" className="btn-mini ghost" onClick={onToggleMode}>
                Switch to Manual Mode
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

