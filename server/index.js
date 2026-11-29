import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleAqi,
  handleChat,
  handleHealth,
  handleLocations,
} from './apiHandlers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist');

const app = express();
const port = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: '32kb' }));

app.get('/api/health', handleHealth);
app.get('/api/locations', handleLocations);
app.get('/api/aqi', handleAqi);
app.post('/api/chat', handleChat);

app.use(express.static(distDir));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(port, () => {
  console.log(`ClearAir server listening on http://localhost:${port}`);
});

