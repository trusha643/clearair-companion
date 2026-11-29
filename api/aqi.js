import { handleAqi } from '../server/apiHandlers.js';

export default function handler(req, res) {
  return handleAqi(req, res);
}

