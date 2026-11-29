import 'dotenv/config';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {
  handleAqi,
  handleChat,
  handleHealth,
  handleLocations,
} from './server/apiHandlers.js';

/**
 * Mounts ClearAir API routes directly inside Vite dev and preview servers
 * so `npm run dev` and `npm run preview` work out-of-the-box with zero extra ports.
 */
function clearAirApiPlugin() {
  const mountApi = (middlewares) => {
    middlewares.use(async (req, res, next) => {
      const pathOnly = (req.url || '').split('?')[0];
      if (pathOnly === '/api/health') return handleHealth(req, res);
      if (pathOnly === '/api/locations') return handleLocations(req, res);
      if (pathOnly === '/api/aqi') return handleAqi(req, res);
      if (pathOnly === '/api/chat') return handleChat(req, res);
      return next();
    });
  };

  return {
    name: 'clearair-api-middleware',
    configureServer(server) {
      mountApi(server.middlewares);
    },
    configurePreviewServer(server) {
      mountApi(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), clearAirApiPlugin()],
});

