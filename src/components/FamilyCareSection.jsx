import React, { useState } from 'react';
import { Baby, HeartPulse, Users } from 'lucide-react';
import { FAMILY_GROUPS } from '../data/guidance';

export default function FamilyCareSection({ aqiLevel, sensitivity }) {
  const [selectedGroup, setSelectedGroup] = useState('infants');
  const active = FAMILY_GROUPS.find((g) => g.id === selectedGroup) || FAMILY_GROUPS[0];

  return (
    <section className="feature-section" id="family" aria-label="Family-specific recommendations">
      <div className="section-head">
        <div>
          <div className="eyebrow">
            <Users size={13} aria-hidden="true" /> FAMILY-SPECIFIC CARE
          </div>
          <h2>Tailored protection for every age at home</h2>
        </div>
        <span className="badge-soft">
          {sensitivity === 'sensitive' ? 'Extra sensitivity active' : 'Standard household view'}
        </span>
      </div>

      <div className="family-layout">
        <div className="family-tabs" role="tablist" aria-label="Household age and health groups">
          {FAMILY_GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              role="tab"
              aria-selected={selectedGroup === group.id}
              className={`family-tab ${selectedGroup === group.id ? 'active' : ''}`}
              onClick={() => setSelectedGroup(group.id)}
            >
              <strong>{group.title}</strong>
              <span>{group.subtitle}</span>
            </button>
          ))}
        </div>

        <article className="family-detail-card" role="tabpanel">
          <div className="family-card-head">
            <div className="icon-chip">
              <Baby size={18} aria-hidden="true" />
            </div>
            <div>
              <h3>{active.title}</h3>
              <p className="sub">{active.subtitle}</p>
            </div>
          </div>

          <div className="family-guidance-box">
            <span className="muted-label">
              GUIDANCE FOR {aqiLevel.toUpperCase()} AIR QUALITY
            </span>
            <p>{active.guidance[aqiLevel]}</p>
          </div>

          <div className="watch-callout">
            <HeartPulse size={16} aria-hidden="true" />
            <div>
              <strong>Symptoms to watch for:</strong> {active.watchFor} If symptoms appear or
              worsen, move indoors and contact a clinician.
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

