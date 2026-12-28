const crypto = require('node:crypto');

// Single PAVA instance: a restart deliberately invalidates all sessions.
module.exports = function adminAccess(app, token) {
  const lifetime = 8 * 60 * 60 * 1000;
  const windowMs = 10 * 60 * 1000;
  const sessions = new Map();
  const failures = new Map();
  const cookieName = 'pavaOwner';
  const cookie = {
    httpOnly: true, sameSite: 'strict', path: '/api/admin',
    secure: process.env.NODE_ENV === 'production',
  };
  const secret = Buffer.from(token.trim());
  const enabled = secret.length && (!cookie.secure || secret.length >= 32);
  if (!enabled && cookie.secure) console.error('Admin disabled: configure a long random ADMIN_TOKEN.');

  function save(map, key, value, max) {
    if (map.size >= max && !map.has(key)) map.delete(map.keys().next().value);
    map.set(key, value);
  }
  function authenticate(req, res, next) {
    if (!enabled) return res.status(503).json({error:'Адмін-доступ ще не налаштовано.'});
    const key = req.ip;
    const now = Date.now();
    const previous = failures.get(key);
    const active = previous?.until > now;
    if (active && previous.count >= 6) {
      res.set('Retry-After', String(Math.ceil((previous.until - now) / 1000)));
      return res.status(429).json({error:'Забагато невдалих спроб. Повторіть за 10 хвилин.'});
    }
    const input = Buffer.from(/^Bearer (.+)$/i.exec(req.get('Authorization') || '')?.[1] || '');
    if (secret.length === input.length && crypto.timingSafeEqual(input, secret)) {
      failures.delete(key);
      return next();
    }
    if (input.length) {
      save(failures, key, active ? { ...previous, count:previous.count + 1 } : { count:1, until:now+windowMs }, 4096);
    }
    return res.status(401).json({error:'Невірний ключ доступу.'});
  }
  function sessionId(req) {
    return /(?:^|;\s*)pavaOwner=([a-f0-9]{64})(?:;|$)/.exec(req.get('Cookie') || '')?.[1];
  }
  function requireAdmin(req,res,next) {
    if (req.get('Authorization')) return authenticate(req,res,next);
    const id = sessionId(req);
    if (!id || !(sessions.get(id) > Date.now())) {
      sessions.delete(id);
      return res.status(401).json({error:'Увійдіть до адмінки ще раз.'});
    }
    // Custom header on cookie-authenticated writes; no cross-origin CORS.
    if (!['GET','HEAD'].includes(req.method) && req.get('X-Pava-Admin') !== '1') {
      return res.status(403).json({error:'Запит відхилено.'});
    }
    next();
  }
  app.get('/api/admin/session', (req,res)=>{
    res.json({active:sessions.get(sessionId(req)) > Date.now()});
  });
  app.post('/api/admin/session', authenticate, (req,res)=>{
    sessions.delete(sessionId(req));
    const id = crypto.randomBytes(32).toString('hex');
    save(sessions, id, Date.now()+lifetime, 32);
    res.cookie(cookieName, id, {...cookie, maxAge:lifetime}).sendStatus(204);
  });
  app.delete('/api/admin/session', (req,res)=>{
    if (req.get('X-Pava-Admin') !== '1') return res.sendStatus(403);
    sessions.delete(sessionId(req));
    res.clearCookie(cookieName, cookie).sendStatus(204);
  });
  return requireAdmin;
};
