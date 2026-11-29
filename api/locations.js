import { handleLocations } from '../server/apiHandlers.js';

export default function handler(req, res) {
  return handleLocations(req, res);
}

