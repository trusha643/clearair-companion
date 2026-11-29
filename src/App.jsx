import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Leaf, ShieldCheck, Sparkles, Wind } from 'lucide-react';
import Header from './components/Header';
import LocationBar from './components/LocationBar';
import AqiOverviewCard from './components/AqiOverviewCard';
import PersonalizedPlan from './components/PersonalizedPlan';
import FamilyCareSection from './components/FamilyCareSection';
import IndoorAirSection from './components/IndoorAirSection';
import CommuteSection from './components/CommuteSection';
import AssistantPanel from './components/AssistantPanel';
import HealthDisclaimerBanner from './components/HealthDisclaimerBanner';

function readStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState('today');
  const [cityInput, setCityInput] = useState(() => readStored('clearair:city', 'Nashik'));
  const [activeQuery, setActiveQuery] = useState(() => ({
    city: readStored('clearair:city', 'Nashik'),
  }));

  const [dataMode, setDataMode] = useState('live'); // 'live' | 'manual'
  const [manualAqi, setManualAqi] = useState(() => readStored('clearair:manualAqi', 'moderate'));
  const [aqiData, setAqiData] = useState(null);
  const [aqiLoading, setAqiLoading] = useState(true);
  const [geoLoading, setGeoLoading] = useState(false);
  const [aqiError, setAqiError] = useState('');
  const [retryAfterUntilMs, setRetryAfterUntilMs] = useState(0);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [suggestions, setSuggestions] = useState([]);

  // Prevents firing autocomplete geocoding on initial mount or programmatic updates
  const userTypingRef = useRef(false);

  const [profile, setProfile] = useState(() => readStored('clearair:profile', 'family'));
  const [sensitivity, setSensitivity] = useState(() =>
    readStored('clearair:sensitivity', 'standard')
  );
  const [doneIds, setDoneIds] = useState(() => readStored('clearair:doneIds', []));
  const [indoorDone, setIndoorDone] = useState(() => readStored('clearair:indoorDone', []));

  // Persist user preferences locally
  useEffect(() => {
    try {
      localStorage.setItem('clearair:city', JSON.stringify(cityInput));
      localStorage.setItem('clearair:manualAqi', JSON.stringify(manualAqi));
      localStorage.setItem('clearair:profile', JSON.stringify(profile));
      localStorage.setItem('clearair:sensitivity', JSON.stringify(sensitivity));
      localStorage.setItem('clearair:doneIds', JSON.stringify(doneIds));
      localStorage.setItem('clearair:indoorDone', JSON.stringify(indoorDone));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [cityInput, manualAqi, profile, sensitivity, doneIds, indoorDone]);

  // Countdown timer when upstream returned 429 Retry-After
  useEffect(() => {
    if (!retryAfterUntilMs || retryAfterUntilMs <= Date.now()) {
      setRetryCountdown(0);
      return undefined;
    }
    const update = () => {
      const left = Math.max(0, Math.ceil((retryAfterUntilMs - Date.now()) / 1000));
      setRetryCountdown(left);
      if (left <= 0) {
        setRetryAfterUntilMs(0);
      }
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [retryAfterUntilMs]);

  const loadLiveAqi = useCallback(async (queryObj) => {
    setAqiLoading(true);
    setAqiError('');
    try {
      const params = new URLSearchParams();
      if (typeof queryObj.lat === 'number' && typeof queryObj.lon === 'number') {
        params.set('lat', String(queryObj.lat));
        params.set('lon', String(queryObj.lon));
        if (queryObj.label) params.set('label', queryObj.label);
      } else {
        params.set('city', queryObj.city || 'Nashik');
      }

      const res = await fetch(`/api/aqi?${params.toString()}`);
      const payload = await res.json();
      if (!res.ok || payload.status === 'error') {
        const retrySecs =
          Number(payload.retryAfterSeconds) ||
          Number(res.headers.get('Retry-After')) ||
          0;
        if (res.status === 429 && retrySecs > 0) {
          setRetryAfterUntilMs(Date.now() + retrySecs * 1000);
        }
        throw new Error(payload.error || 'Unable to fetch live air quality data.');
      }

      userTypingRef.current = false;
      setRetryAfterUntilMs(0);
      setAqiData(payload);
      setDataMode('live');
      if (payload.location?.name) {
        setCityInput(payload.location.name);
      }
    } catch (err) {
      setAqiError(err.message || 'Live air quality service is unreachable.');
      setAqiData(null);
    } finally {
      setAqiLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveAqi(activeQuery);
  }, [activeQuery, loadLiveAqi]);

  // Debounced city suggestions — only runs when the user actively edits the input
  useEffect(() => {
    if (!userTypingRef.current) {
      return undefined;
    }
    const trimmed = cityInput.trim();
    if (trimmed.length < 3 || retryCountdown > 0) {
      setSuggestions([]);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/locations?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.results)) {
          setSuggestions(data.results);
        }
      } catch {
        // Ignore aborted or background suggestion errors
      }
    }, 420);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cityInput, retryCountdown]);

  const handleCityInputChange = (val) => {
    userTypingRef.current = true;
    setCityInput(val);
  };

  const handleSearchCity = (targetCity) => {
    const clean = (targetCity || '').trim();
    if (!clean) return;
    userTypingRef.current = false;
    setSuggestions([]);
    setCityInput(clean);
    setDataMode('live');
    setActiveQuery({ city: clean });
  };

  const handleSelectSuggestion = (loc) => {
    userTypingRef.current = false;
    setSuggestions([]);
    setCityInput(loc.name);
    setDataMode('live');
    setActiveQuery({
      lat: loc.latitude,
      lon: loc.longitude,
      label: [loc.name, loc.admin1, loc.country].filter(Boolean).join(', '),
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setAqiError('Geolocation is not supported by this browser. Please enter your city manually.');
      return;
    }
    setGeoLoading(true);
    setAqiError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        userTypingRef.current = false;
        setDataMode('live');
        setActiveQuery({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
          label: 'Your current location',
        });
      },
      (geoErr) => {
        setGeoLoading(false);
        const msg =
          geoErr.code === 1
            ? 'Location permission was denied. You can search by city name instead.'
            : 'Could not determine your GPS coordinates. Please search by city name.';
        setAqiError(msg);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleToggleMode = () => {
    if (dataMode === 'live') {
      setDataMode('manual');
      setAqiError('');
    } else {
      setDataMode('live');
      loadLiveAqi(activeQuery);
    }
  };

  const handleSelectManualAqi = (tier) => {
    setManualAqi(tier);
    setDataMode('manual');
    setAqiError('');
    setDoneIds([]);
  };

  const effectiveAqiLevel =
    dataMode === 'live' && aqiData?.current?.categoryKey
      ? aqiData.current.categoryKey
      : manualAqi;

  const toggleDone = (id) => {
    setDoneIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleIndoor = (id) => {
    setIndoorDone((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleNavigate = (sectionId) => {
    setActiveSection(sectionId);
    if (sectionId === 'today') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="app" id="top">
      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        dataMode={dataMode}
        cacheStatus={aqiData?.cache?.status}
      />

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <Sparkles size={14} aria-hidden="true" /> URBAN AIR QUALITY COMPANION
            </div>
            <h1>
              Breathe smarter.
              <br />
              <em>Live better.</em>
            </h1>
            <p>
              Real-time atmospheric tracking paired with calm, personalized daily guidance for
              families, indoor air prevention, and lower-exposure commuting.
            </p>
            <div className="hero-actions">
              <a
                className="primary"
                href="#planner"
                onClick={(e) => {
                  e.preventDefault();
                  handleNavigate('planner');
                }}
              >
                <span>View my daily plan</span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </a>
              <span className="trust">
                <ShieldCheck size={16} aria-hidden="true" /> Verified source &amp; honest offline fallback
              </span>
            </div>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="sun" />
            <div className="orb orb1" />
            <div className="orb orb2" />
            <div className="plant">
              <Leaf size={92} />
            </div>
            <div className="art-label">
              <span>01 / DAILY WELLNESS</span>
              <b>
                Make room
                <br />
                for better air.
              </b>
            </div>
          </div>
        </section>

        <LocationBar
          cityInput={cityInput}
          onCityInputChange={handleCityInputChange}
          onSearchCity={handleSearchCity}
          onUseMyLocation={handleUseMyLocation}
          onRefresh={() => loadLiveAqi(activeQuery)}
          onToggleMode={handleToggleMode}
          dataMode={dataMode}
          loading={aqiLoading}
          geoLoading={geoLoading}
          error={aqiError}
          retryCountdown={retryCountdown}
          suggestions={suggestions}
          onSelectSuggestion={handleSelectSuggestion}
          onClearSuggestions={() => setSuggestions([])}
        />

        <AqiOverviewCard
          dataMode={dataMode}
          aqiData={aqiData}
          loading={aqiLoading}
          manualAqi={manualAqi}
          onEnableLive={() => {
            setDataMode('live');
            loadLiveAqi(activeQuery);
          }}
          onSwitchManual={() => {
            setDataMode('manual');
            setAqiError('');
          }}
        />

        <PersonalizedPlan
          aqiLevel={effectiveAqiLevel}
          dataMode={dataMode}
          liveUsAqi={aqiData?.current?.usAqi}
          liveEpaLabel={aqiData?.current?.epaLabel}
          onSelectManualAqi={handleSelectManualAqi}
          profile={profile}
          onSelectProfile={setProfile}
          sensitivity={sensitivity}
          onSelectSensitivity={setSensitivity}
          doneIds={doneIds}
          onToggleDone={toggleDone}
          onResetDone={() => setDoneIds([])}
        />

        <FamilyCareSection aqiLevel={effectiveAqiLevel} sensitivity={sensitivity} />

        <IndoorAirSection
          aqiLevel={effectiveAqiLevel}
          dataMode={dataMode}
          windows={aqiData?.windows}
          indoorDone={indoorDone}
          onToggleIndoor={toggleIndoor}
        />

        <CommuteSection
          aqiLevel={effectiveAqiLevel}
          dataMode={dataMode}
          hourlyForecast={aqiData?.hourlyForecast}
          windows={aqiData?.windows}
        />

        <AssistantPanel
          city={cityInput}
          dataMode={dataMode}
          aqiLevel={effectiveAqiLevel}
          aqiData={aqiData}
          profile={profile}
          sensitivity={sensitivity}
        />

        <HealthDisclaimerBanner />

        <footer className="site-footer">
          <a
            className="brand"
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('today');
            }}
          >
            <span className="brandmark" aria-hidden="true">
              <Wind size={18} />
            </span>
            <span>
              clearair<span className="dot">.</span>
            </span>
          </a>
          <span>Practical daily guidance for healthier urban breathing.</span>
          <small>
            Live AQI: Open-Meteo (Copernicus CAMS) · Educational guidance only · Not a medical device
          </small>
        </footer>
      </main>
    </div>
  );
}
