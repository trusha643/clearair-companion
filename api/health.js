import { handleHealth } from '../server/apiHandlers.js';

export default function handler(req, res) {
  return handleHealth(req, res);
}

