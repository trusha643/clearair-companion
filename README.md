# ClearAir — Urban Air Quality Assistant

ClearAir is a responsive full-stack urban air quality companion built for daily household planning. It pairs verified live atmospheric readings with personalized action plans, family care, indoor pollution prevention, low-emission commute timing, and a server-side Gemini conversational assistant — while remaining fully usable in transparent Manual Planning Mode if external APIs are unavailable.

## Key Features
- **Live AQI Integration with Attribution**: Queries Open-Meteo Geocoding & Air Quality APIs (Copernicus CAMS) via `/api/aqi` and `/api/locations` with US AQI, European AQI, PM2.5, PM10, NO₂, O₃, source attribution, and observation + fetch timestamps.
- **Never Fabricates Readings**: If the live API is unavailable, a city isn't found, or the user switches to **Manual Planning Mode**, numeric readings display `—` and no simulated sensor values are shown.
- **Preserved Personalized Daily Dashboard**: Choose air quality level (auto-synced in live mode or manually overridden), household profile (`Family with children`, `Daily commuter`, `Older adult`, `General household`), and health sensitivity, with a persistent daily action checklist and progress bar.
- **Server-Side Gemini Assistant**: `POST /api/chat` reads `GEMINI_API_KEY` strictly on the server (never exposed in browser code). If `GEMINI_API_KEY` is unset or Gemini is unreachable, the assistant transparently switches to a context-aware **Offline Guidance Fallback** and labels the response accordingly.
- **Family-Specific Care**: Age- and health-group guidance for infants & toddlers, school-age children, pregnancy care, and older adults.
- **Indoor Pollution Prevention**: Room-by-room prevention checklist plus live cleanest/peak ventilation window insights when live hourly data is active.
- **Low-Emission Commute Planner**: Real 12-hour US AQI outlook bar chart (hidden cleanly in manual mode) plus practical mode/route exposure tips.
- **Clear Health Disclaimers**: Prominent non-diagnostic educational disclaimers across the planner, family guide, assistant, and footer.

## Project Structure
```text
cleanair-companion/
├── api/                    # Vercel serverless function wrappers
│   ├── aqi.js
│   ├── chat.js
│   ├── health.js
│   └── locations.js
├── server/
│   ├── services/
│   │   ├── aqiService.js   # Open-Meteo geocoding, AQI & hourly insights
│   │   └── geminiService.js# Server-side Gemini client + offline fallback
│   ├── apiHandlers.js      # Shared HTTP handlers (Express, Vite, Vercel)
│   └── index.js            # Production Express server (serves dist/ + /api/*)
├── src/
│   ├── components/         # Modular React UI sections
│   ├── data/guidance.js    # Profiles, family care, indoor, commute, disclaimers
│   ├── App.jsx
│   ├── main.jsx
│   └── style.css
├── tests/api.test.js       # Node test suite
├── .env.example
└── vite.config.js          # Includes dev & preview /api/* middleware
```

## Setup & Local Development

### Prerequisites
- Node.js 20+ (tested on Node 22.15.1) and npm 10+

### 1. Install dependencies
```bash
cd cleanair-companion
npm install
```

### 2. Configure environment variables (optional for Gemini AI)
Live AQI via Open-Meteo works out of the box without any API key. To enable Gemini-powered answers in the conversational assistant:

```bash
cp .env.example .env
```
Edit `.env` and add your server-side key:
```env
PORT=3001
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```
> **Security note:** Never put `GEMINI_API_KEY` in a `VITE_*` variable or frontend source file. ClearAir only reads it on the Node.js server.

### 3. Run in development
```bash
npm run dev
```
Vite starts at `http://localhost:5173` and automatically mounts `/api/health`, `/api/locations`, `/api/aqi`, and `/api/chat`.

### 4. Run tests & production build
```bash
npm test
npm run build
```

### 5. Run production server locally
```bash
npm start
```
Serves the built `dist/` bundle and `/api/*` endpoints on `http://localhost:3001` (or `process.env.PORT`).

## Deployment Instructions

### Option A: Render / Railway / Fly.io (Node.js full-stack)
1. Push the `cleanair-companion` directory to your Git repository.
2. Set **Build Command**: `npm install && npm run build`
3. Set **Start Command**: `npm start`
4. Add Environment Variable in host dashboard:
   - `GEMINI_API_KEY` = your Google AI Studio Gemini key
   - (Optional) `GEMINI_MODEL` = `gemini-2.5-flash`
   - (Optional) `AQI_CACHE_TTL_MINUTES` = `10` (server-side AQI cache duration; defaults to `10`)
5. Verify `/api/health` returns `{"status":"ok","geminiConfigured":true,...}` after deploy.

### Option B: Vercel (Static Vite + `/api/*` Serverless Functions)
1. Import the project in Vercel (root directory: `cleanair-companion`).
2. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
3. Add `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) under **Project Settings → Environment Variables**.
4. Deploy — Vercel automatically serves `dist/` and routes `/api/aqi`, `/api/locations`, `/api/chat`, and `/api/health` to the `api/*.js` functions.

> **Note on static-only hosts (e.g., plain GitHub Pages / Netlify drop without functions):** Static-only hosts cannot run `/api/aqi` or `/api/chat` server routes safely with `GEMINI_API_KEY`. Use a full-stack or serverless host (Render, Railway, Vercel) so API keys stay server-side.
