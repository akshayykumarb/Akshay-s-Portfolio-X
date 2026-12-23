/* GET /api/session → { unlocked: true|false }. Says nothing else. */
'use strict';

const L = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return L.send(res, 405, { error: 'method' }, { Allow: 'GET' });
  return L.send(res, 200, { unlocked: L.isUnlocked(req) });
};
