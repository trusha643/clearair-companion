import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import { DAILY_ADVICE, PROFILES } from '../data/guidance';

export default function PersonalizedPlan({
  aqiLevel,
  dataMode,
  liveUsAqi,
  liveEpaLabel,
  onSelectManualAqi,
  profile,
  onSelectProfile,
  sensitivity,
  onSelectSensitivity,
  doneIds,
  onToggleDone,
  onResetDone,
}) {
  const plan = useMemo(() => DAILY_ADVICE[aqiLevel] || DAILY_ADVICE.moderate, [aqiLevel]);
  const person = useMemo(
    () => PROFILES.find((p) => p.id === profile) || PROFILES[0],
    [profile]
  );

  const recommendations = useMemo(() => {
    const base = [...plan.actions];
    if (profile === 'family') {
      base.unshift({
        id: 'profile-family',
        title: 'Protect children’s play & school travel',
        desc:
          aqiLevel === 'high'
            ? 'Move active play indoors and coordinate indoor recess or sports with your school.'
            : 'Keep outdoor play away from idling traffic at school gates and busy intersections.',
        tag: 'Family',
      });
    } else if (profile === 'commuter') {
      base.unshift({
        id: 'profile-commuter',
        title: 'Plan a lower-exposure commute',
        desc: 'Pick quieter parallel streets or shift departure toward the cleanest hourly window.',
        tag: 'Commute',
      });
    } else if (profile === 'senior') {
      base.unshift({
        id: 'profile-senior',
        title: 'Pace exertion & rest in clean air',
        desc: 'Keep activity gentle and pause indoors immediately if breathing feels heavy or tight.',
        tag: 'Care',
      });
    }

    if (sensitivity === 'sensitive') {
      base.unshift({
        id: 'sensitivity-extra',
        title: 'Follow your sensitive-group plan early',
        desc: 'Keep prescribed inhalers or medications on hand and lower your outdoor threshold even on Moderate days.',
        tag: 'Sensitive',
      });
    }

    return base.slice(0, 5);
  }, [plan, profile, sensitivity, aqiLevel]);

  const completedCount = recommendations.filter((item) => doneIds.includes(item.id)).length;
  const progressPct =
    recommendations.length > 0 ? Math.round((completedCount / recommendations.length) * 100) : 0;

  return (
    <section className="planner" id="planner" aria-label="Personalized daily air quality plan">
      <div className="section-head">
        <div>
          <div className="eyebrow">PERSONALIZED FOR YOUR HOUSEHOLD</div>
          <h2>Your air-aware daily plan</h2>
        </div>
        <span className="date-pill">
          DAILY CHECK-IN ·{' '}
          {new Date().toLocaleDateString(undefined, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </span>
      </div>

      <div className="controls">
        <div className="control">
          <label id="aqi-tier-label">
            01 — AIR QUALITY LEVEL{' '}
            {dataMode === 'live' ? '(SYNCED FROM LIVE AQI)' : '(MANUAL SELECTION)'}
          </label>
          <div className="seg" role="group" aria-labelledby="aqi-tier-label">
            {[
              ['low', 'Good'],
              ['moderate', 'Moderate'],
              ['high', 'Poor'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={aqiLevel === val ? 'chosen' : ''}
                onClick={() => onSelectManualAqi(val)}
                aria-pressed={aqiLevel === val}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="control">
          <label htmlFor="profile-select">02 — WHO ARE YOU PLANNING FOR?</label>
          <select
            id="profile-select"
            value={profile}
            onChange={(e) => onSelectProfile(e.target.value)}
          >
            {PROFILES.map((p) => (
              <option value={p.id} key={p.id}>
                {p.icon} {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="control">
          <label htmlFor="sensitivity-select">03 — HEALTH SENSITIVITY</label>
          <select
            id="sensitivity-select"
            value={sensitivity}
            onChange={(e) => onSelectSensitivity(e.target.value)}
          >
            <option value="standard">Standard respiratory baseline</option>
            <option value="sensitive">Sensitive (asthma, heart/lung, pregnant, young/older)</option>
          </select>
        </div>
      </div>

      <div className="plan-grid">
        <article className="plan-summary">
          <div className={`aqi-icon ${aqiLevel}`}>
            {aqiLevel === 'high' ? <AlertTriangle size={20} /> : <Wind size={20} />}
          </div>
          <span className="muted-label">TODAY&apos;S APPROACH · {plan.badge.toUpperCase()}</span>
          <h3>{plan.title}</h3>
          <p>{plan.summary}</p>

          <div className="profile-note">
            <span className="profile-emoji" aria-hidden="true">
              {person.icon}
            </span>
            <div>
              <strong>{person.label}</strong>
              <p>{person.note}</p>
            </div>
          </div>

          <div className="summary-footnote">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>
              {dataMode === 'live' && typeof liveUsAqi === 'number'
                ? `Synced to live US AQI ${liveUsAqi} (${liveEpaLabel}). Selecting another tier switches to Manual Mode.`
                : 'Manual planning mode active — recommendations adapt to your chosen category without fabricating sensor data.'}
            </span>
          </div>
        </article>

        <div className="tasks">
          <div className="tasks-head">
            <div>
              <strong>Recommended actions</strong>
              <span className="task-counter">
                {completedCount}/{recommendations.length} completed ({progressPct}%)
              </span>
            </div>
            {completedCount > 0 && (
              <button type="button" className="btn-link" onClick={onResetDone}>
                <RotateCcw size={13} aria-hidden="true" /> Reset
              </button>
            )}
          </div>

          <div className="progress" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${progressPct}%` }} />
          </div>

          <div className="task-list">
            {recommendations.map((item) => {
              const checked = doneIds.includes(item.id);
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`task ${checked ? 'checked' : ''}`}
                  onClick={() => onToggleDone(item.id)}
                  aria-pressed={checked}
                >
                  <span className="check" aria-hidden="true">
                    {checked ? <CheckCircle2 size={19} /> : <span />}
                  </span>
                  <span className="task-copy">
                    <span className="task-title-row">
                      <b>{item.title}</b>
                      <em className="task-tag">{item.tag}</em>
                    </span>
                    <small>{item.desc}</small>
                  </span>
                  <ArrowUpRight size={15} className="task-arrow" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

