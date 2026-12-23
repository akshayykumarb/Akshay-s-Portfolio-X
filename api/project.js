/* GET /api/project?slug=android-espion → the locked project's page content.
   Sent only with a valid unlock cookie. */
'use strict';

const L = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return L.send(res, 405, { error: 'method' }, { Allow: 'GET' });
  if (!L.isUnlocked(req)) return L.send(res, 401, { error: 'locked' });
  const slug = new URL(req.url, 'http://local').searchParams.get('slug') || '';
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return L.send(res, 400, { error: 'bad request' });
  const all = L.privateProjects();
  if (!all || !Object.prototype.hasOwnProperty.call(all, slug)) return L.send(res, 404, { error: 'not found' });
  return L.send(res, 200, all[slug]);
};
