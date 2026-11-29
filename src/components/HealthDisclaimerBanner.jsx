import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { HEALTH_DISCLAIMER_TEXT } from '../data/guidance';

export default function HealthDisclaimerBanner() {
  return (
    <section className="disclaimer-banner" aria-label="Health and data accuracy disclaimer">
      <ShieldAlert size={20} className="disclaimer-icon" aria-hidden="true" />
      <div>
        <strong>Important health &amp; data notice</strong>
        <p>{HEALTH_DISCLAIMER_TEXT}</p>
      </div>
    </section>
  );
}

