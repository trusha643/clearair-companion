/**
 * Structured educational guidance, household profiles, family care,
 * indoor prevention, and low-emission commute knowledge base.
 * Never fabricates live pollution readings.
 */

export const QUICK_CITIES = [
  'Nashik',
  'Delhi',
  'Bengaluru',
  'London',
  'San Francisco',
];

export const PROFILES = [
  {
    id: 'family',
    label: 'Family with children',
    shortLabel: 'Family',
    icon: '👨‍👩‍👧',
    note: 'Prioritizes children’s lungs, school travel, and indoor play alternatives.',
  },
  {
    id: 'commuter',
    label: 'Daily commuter',
    shortLabel: 'Commuter',
    icon: '🚶',
    note: 'Focuses on cleaner departure windows, side-street routes, and transit choices.',
  },
  {
    id: 'senior',
    label: 'Older adult',
    shortLabel: 'Older adult',
    icon: '🧓',
    note: 'Favors gentle pacing, cardiovascular protection, and clean indoor rest spaces.',
  },
  {
    id: 'general',
    label: 'General household',
    shortLabel: 'Household',
    icon: '🏡',
    note: 'Builds practical daily habits for home air quality and cleaner local mobility.',
  },
];

export const DAILY_ADVICE = {
  high: {
    title: 'Keep outdoor exposure low',
    badge: 'Poor / Elevated AQI',
    summary:
      'Reduce strenuous outdoor exertion, keep indoor air sealed from traffic peaks, and protect sensitive household members.',
    actions: [
      {
        id: 'indoor-exercise',
        title: 'Shift exercise indoors',
        desc: 'Swap high-intensity outdoor workouts for indoor movement or stretching until air quality improves.',
        tag: 'Activity',
      },
      {
        id: 'offpeak-commute',
        title: 'Time & reroute essential trips',
        desc: 'Travel outside rush hours where possible and pick side streets away from congested arterial roads.',
        tag: 'Commute',
      },
      {
        id: 'clean-room',
        title: 'Maintain a cleaner indoor room',
        desc: 'Close exterior windows during nearby traffic or smoke peaks; run a HEPA purifier if available.',
        tag: 'Home air',
      },
      {
        id: 'respirator-fit',
        title: 'Use a well-fitting N95/FFP2 mask outdoors',
        desc: 'For unavoidable poor-air trips, ensure a snug nose-bridge seal with minimal air gaps.',
        tag: 'Protection',
      },
    ],
  },
  moderate: {
    title: 'Be thoughtful about timing',
    badge: 'Moderate AQI',
    summary:
      'Most people can continue daily routines with smart timing, quieter routes, and attention to sensitive symptoms.',
    actions: [
      {
        id: 'time-outdoor',
        title: 'Time outdoor activity wisely',
        desc: 'Schedule longer walks or workouts during lower-AQI hours and keep intensity flexible.',
        tag: 'Activity',
      },
      {
        id: 'quiet-route',
        title: 'Choose a lower-traffic corridor',
        desc: 'Walk or cycle on residential side streets or parks away from idling intersections.',
        tag: 'Commute',
      },
      {
        id: 'smart-ventilation',
        title: 'Ventilate strategically',
        desc: 'Air out rooms during cleaner hours, then close windows facing busy roads during rush hour.',
        tag: 'Home air',
      },
      {
        id: 'indoor-sources',
        title: 'Cut indoor combustion sources',
        desc: 'Run the kitchen exhaust hood while cooking and avoid incense, candles, or indoor smoking.',
        tag: 'Home air',
      },
    ],
  },
  low: {
    title: 'Supportive air for fresh-air habits',
    badge: 'Good AQI',
    summary:
      'Enjoy outdoor time and refresh indoor air while maintaining low-emission habits that keep your neighborhood cleaner.',
    actions: [
      {
        id: 'active-outside',
        title: 'Enjoy outdoor movement',
        desc: 'Great conditions for walking, cycling, or park play if everyone feels well.',
        tag: 'Activity',
      },
      {
        id: 'cross-ventilate',
        title: 'Cross-ventilate your home',
        desc: 'Open opposite windows for 15–30 minutes to flush stale indoor air and cooking humidity.',
        tag: 'Home air',
      },
      {
        id: 'green-commute',
        title: 'Choose a zero- or low-emission trip',
        desc: 'Walk short errands, cycle, or use public transit to help keep local emissions low.',
        tag: 'Commute',
      },
      {
        id: 'stay-aware',
        title: 'Check back before evening traffic',
        desc: 'Urban AQI can shift quickly around dusk and rush hour—recheck before strenuous plans.',
        tag: 'Awareness',
      },
    ],
  },
};

export const FAMILY_GROUPS = [
  {
    id: 'infants',
    title: 'Infants & toddlers (0–3 yrs)',
    subtitle: 'Higher breathing rate per body weight',
    guidance: {
      low: 'Comfortable for stroller walks on quiet paths. Avoid lingering near idling vehicles at curb height.',
      moderate: 'Keep stroller walks brief and away from busy roads. Never put N95/tight masks on children under 2 years.',
      high: 'Keep infants indoors in a clean, smoke-free room with windows closed during peaks. Avoid masks under age 2.',
    },
    watchFor: 'Fast breathing, unusual fussiness, nasal flaring, or coughing.',
  },
  {
    id: 'school',
    title: 'School-age children (4–17 yrs)',
    subtitle: 'Active play & school commute',
    guidance: {
      low: 'Normal outdoor sports and recess. Encourage walking school buses or shaded side-street drop-offs.',
      moderate: 'Keep outdoor sports hydrated and watch children with asthma; take breaks if air feels dusty.',
      high: 'Ask school staff to move PE and sports indoors. Use a properly sized child FFP2/KN95 only if tolerated well.',
    },
    watchFor: 'Wheezing after running, persistent dry cough, or chest tightness.',
  },
  {
    id: 'pregnancy',
    title: 'Pregnancy care',
    subtitle: 'Extra protection from fine particles (PM2.5)',
    guidance: {
      low: 'Gentle outdoor walks are supportive. Stay hydrated and favor green parks over main roadways.',
      moderate: 'Prefer indoor or low-traffic exercise windows; keep kitchen exhaust running when cooking.',
      high: 'Minimize time near traffic and smoke, rest in a filtered room, and discuss personalized limits with your OB/clinician.',
    },
    watchFor: 'Shortness of breath, dizziness, or unusual fatigue.',
  },
  {
    id: 'seniors',
    title: 'Older adults & chronic care',
    subtitle: 'Heart, lung & respiratory protection',
    guidance: {
      low: 'Supportive conditions for morning walks and social errands; carry routine medications as usual.',
      moderate: 'Choose gentle-paced walks outside rush hour; keep rescue inhalers accessible if prescribed.',
      high: 'Stay indoors during elevated peaks, avoid heavy chores outdoors, and monitor blood pressure/breathing closely.',
    },
    watchFor: 'Chest discomfort, palpitations, wheezing, or shortness of breath at rest.',
  },
];

export const INDOOR_CHECKLIST = [
  {
    id: 'kitchen-exhaust',
    room: 'Kitchen',
    title: 'Run exhaust hood or open a kitchen window when frying/boiling',
    detail: 'Cooking oils and gas burners can spike indoor PM2.5 and NO2 higher than outdoor air.',
  },
  {
    id: 'no-combustion',
    room: 'Living area',
    title: 'Skip incense, scented candles, mosquito coils, and indoor smoking',
    detail: 'Unvented combustion indoors traps concentrated fine particulates inside your home.',
  },
  {
    id: 'wet-cleaning',
    room: 'Floors & surfaces',
    title: 'Damp-mop or wipe with a microfiber cloth instead of dry sweeping',
    detail: 'Dry brooms kick settled PM10 and allergens back into breathing height.',
  },
  {
    id: 'clean-bedroom',
    room: 'Bedroom / Clean room',
    title: 'Keep a designated clean-air sleeping room',
    detail: 'Seal window gaps, run a true-HEPA air cleaner sized for the room (CADR), and keep bedroom doors closed during haze.',
  },
  {
    id: 'shoes-entry',
    room: 'Entryway',
    title: 'Leave shoes at the door',
    detail: 'Reduces tracked-in road dust, brake wear particles, and outdoor pollen.',
  },
];

export const COMMUTE_MODES = [
  {
    id: 'walk-bike',
    title: 'Walk or cycle on side streets',
    emissionImpact: 'Zero tailpipe emissions',
    guidance: {
      low: 'Ideal day to replace short car trips with walking or cycling.',
      moderate: 'Use parallel neighborhood streets or parks—even one block off a main road cuts ultrafine particle exposure substantially.',
      high: 'Avoid vigorous cycling on busy roads; take slow, masked walks only if essential.',
    },
  },
  {
    id: 'transit',
    title: 'Metro, rail, or electric bus',
    emissionImpact: 'Low emissions per passenger',
    guidance: {
      low: 'Great low-emission alternative to solo driving; avoid standing directly beside idling bus exhaust.',
      moderate: 'Stand away from curb edges while waiting and travel slightly before or after peak rush hour if flexible.',
      high: 'Prefer enclosed, air-conditioned rail/metro over open-air roadside waiting; wear a snug N95/FFP2.',
    },
  },
  {
    id: 'car-cabin',
    title: 'Car / rideshare cabin strategy',
    emissionImpact: 'Combine errands or carpool to cut trips',
    guidance: {
      low: 'Combine errands into one trip and turn off the engine rather than idling at pick-up zones.',
      moderate: 'Keep cabin windows closed in heavy traffic and switch HVAC to recirculation mode in tunnels or queues.',
      high: 'Use cabin air recirculation with a clean cabin filter (check replacement schedule) and avoid idling near schools.',
    },
  },
];

export const CHAT_STARTER_PROMPTS = [
  'When is the safest time today for a walk or commute?',
  'How do I keep bedroom air clean for my kids?',
  'What mask type actually helps with PM2.5?',
  'Should I open windows today or keep them shut?',
];

export const HEALTH_DISCLAIMER_TEXT =
  'ClearAir provides educational environmental guidance—not medical advice, diagnosis, or emergency care. If you or a family member has asthma, heart or lung disease, is pregnant, or experiences shortness of breath, wheezing, or chest pain, consult a qualified healthcare professional or seek urgent care.';

