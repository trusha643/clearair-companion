import { handleChat } from '../server/apiHandlers.js';

export default function handler(req, res) {
  return handleChat(req, res);
}

