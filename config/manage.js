const { DateTime } = require('luxon');
const { createHash } = require('node:crypto');
const { PACKAGES, kyivNow, OPEN, CLOSE, STEP, WINDOW_DAYS } = require('./booking');

const grid = Array.from({ length: (CLOSE - OPEN) / STEP }, (_, i) => {
  const start = OPEN + i * STEP;
  const time = [Math.floor(start / 60), start % 60].map(n => String(n).padStart(2, '0')).join(':');
  return { time, start };
});

function inWindow(date, now) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && date >= now.toISODate() && date <= now.plus({ days: WINDOW_DAYS }).toISODate()
    && DateTime.fromISO(date, { zone: now.zone }).isValid;
}

function availability({ date, times }, duration) {
  const slots = [], busy = [];
  const length = duration / STEP;
  for (const [i, { time, status }] of times.entries()) {
    if (status === 'closed' || status === 'past') continue;
    const span = times.slice(i, i + length);
    if (span.length === length && span.every(cell => cell.status === 'free')) slots.push(time);
    else busy.push(time);
  }
  return { date, slots, busy };
}

module.exports = function manage({ app, dbGet, dbAll, dbRun, catalog, requireAdmin }) {
  async function schedule(first, last, now) {
    // Older databases may contain confirmed appointments. Only read occupied intervals.
    const legacy = await dbGet("SELECT 1 FROM sqlite_master WHERE type='table' AND name='booking_orders'");
    const locksSql = `
      SELECT booking_date, start_minutes, end_minutes FROM blocked_slots WHERE booking_date BETWEEN ?1 AND ?2
      ${legacy ? `UNION ALL SELECT booking_date, start_minutes, end_minutes FROM booking_orders
        WHERE booking_date BETWEEN ?1 AND ?2 AND status='paid'` : ''}
      ORDER BY 1,2,3`;
    const locks = await dbAll(locksSql, [first, last]);
    const rows = await dbAll('SELECT * FROM schedule WHERE day BETWEEN ? AND ? ORDER BY day', [first, last]);
    const days = [];
    const today = now.toISODate();
    for (let date = first; date <= last; date = DateTime.fromISO(date, { zone: now.zone }).plus({ days: 1 }).toISODate()) {
      const row = rows.find(r => r.day === date);
      const cells = row ? JSON.parse(row.cells) : {};
      const ranges = locks.filter(l => l.booking_date === date);
      const times = grid.map(({ time, start }) => {
        let status = cells[time] || 'closed';
        if (date === today && start <= now.hour * 60 + now.minute) status = 'past';
        else if (ranges.some(r => start < r.end_minutes && start + STEP > r.start_minutes)) status = 'locked';
        return { time, status };
      });
      days.push({ date, times, revision: row?.revision ?? 0 });
    }
    return { days, rows, locks, locksSql };
  }

  app.get('/api/admin/schedule', requireAdmin, async (req, res) => {
    const { date } = req.query;
    const now = kyivNow();
    if (!inWindow(date, now)) return res.status(400).json({ error: 'Перевірте дату.' });
    const last = DateTime.min(DateTime.fromISO(date, {zone:now.zone}).plus({days:6}), now.plus({days:WINDOW_DAYS}));
    const { days, locks } = await schedule(date, last.toISODate(), now);
    const unfilled = days.filter(d => !d.revision && !locks.some(l => l.booking_date === d.date));
    res.json({ ...days[0], unfilled: unfilled.map(d => d.date) });
  });

  app.put('/api/admin/schedule', requireAdmin, async (req, res) => {
    const { date, revision, free, busy } = req.body || {};
    const now = kyivNow();
    if (!inWindow(date, now) || !Number.isSafeInteger(revision) || revision < 0 ||
        !Array.isArray(free) || !Array.isArray(busy) || free.length + busy.length > grid.length)
      return res.status(400).json({ error: 'Перевірте дату й години.' });

    const { days: [day] } = await schedule(date, date, now);
    const stale = () => res.status(409).json({ error: 'Розклад змінився. Оновіть дані перед збереженням.' });
    if (day.revision !== revision) return stale();
    const editable = new Set(day.times.filter(t => !['past', 'locked'].includes(t.status)).map(t => t.time));
    const cells = {};
    for (const [status, list] of Object.entries({ free, busy })) {
      for (const time of list) {
        if (!editable.delete(time)) return res.status(400).json({ error: 'Час недоступний або дублюється.' });
        cells[time] = status;
      }
    }

    // One conditional write prevents two tabs from overwriting one another, even on the first edit.
    const data = JSON.stringify(cells);
    const result = revision === 0
      ? await dbRun('INSERT INTO schedule(day,revision,cells) VALUES(?,1,?) ON CONFLICT(day) DO NOTHING', [date, data])
      : await dbRun('UPDATE schedule SET revision=revision+1, cells=? WHERE day=? AND revision=?', [data, date, revision]);
    if (!result.changes) return stale();
    for (const cell of day.times) {
      if (!['past', 'locked'].includes(cell.status)) cell.status = cells[cell.time] || 'closed';
    }
    res.json({ ...day, revision: revision + 1 });
  });

  async function weekCopy(req, res) {
    const preview = req.method === 'GET' || req.method === 'HEAD';
    const date = preview ? req.query.date : req.body?.date;
    const now = kyivNow();
    if (!inWindow(date, now)) return res.status(400).json({ error: 'Перевірте дату.' });
    const start = DateTime.fromISO(date, { zone:now.zone });
    const limit = now.plus({ days: WINDOW_DAYS });
    const last = DateTime.min(start.plus({ days:13 }), limit).toISODate();
    const { days, rows, locks, locksSql } = await schedule(date, last, now);
    const plan = days.slice(0,7).map((source,i) => {
      const target = days[i+7];
      const item = { from:source.date, to:start.plus({ days:i+7 }).toISODate() };
      if (!target) return { ...item, skip:'Поза межами 90 днів' };
      if (target.revision || locks.some(l => l.booking_date === target.date))
        return { ...item, skip:'Уже є розклад або блокування' };
      const free = source.times.filter(t => t.status === 'free').map(t => t.time);
      return free.length ? { ...item, free } : { ...item, skip:'Немає вільних годин' };
    });
    const version = createHash('sha256').update(JSON.stringify([days,locks])).digest('hex');
    if (preview) return res.json({ plan, version });
    const stale = () => res.status(409).json({ error:'Розклад змінився. Оновіть дані та перегляньте копію ще раз.' });
    if (req.body.version !== version) return stale();
    const copies = plan.filter(item => item.free);
    if (!copies.length) return res.status(400).json({ error:'Немає годин для копіювання.' });

    // Compare both weeks and all legacy locks inside the same atomic insert.
    const proposed = Object.fromEntries(copies.map(item => [item.to, Object.fromEntries(item.free.map(t => [t,'free']))]));
    const result = await dbRun(`
      INSERT INTO schedule(day,revision,cells) SELECT key,1,value FROM json_each(?5)
      WHERE (SELECT json_group_array(json_array(day,revision)) FROM
        (SELECT day,revision FROM schedule WHERE day BETWEEN ?1 AND ?2 ORDER BY day)) = ?3
      AND (SELECT json_group_array(json_array(booking_date,start_minutes,end_minutes))
        FROM (${locksSql})) = ?4`,
      [date,last,JSON.stringify(rows.map(r => [r.day,r.revision])),
        JSON.stringify(locks.map(l => [l.booking_date,l.start_minutes,l.end_minutes])),JSON.stringify(proposed)]);
    if (!result.changes) return stale();
    res.json({ copied:copies.map(item => item.to) });
  }
  app.get('/api/admin/schedule/week', requireAdmin, weekCopy);
  app.put('/api/admin/schedule/week', requireAdmin, weekCopy);

  app.get('/api/booking/config', async (_, res) => {
    const now = kyivNow();
    res.json({
      packages: (await catalog()).packages,
      today: now.toISODate(),
      lastDate: now.plus({ days: WINDOW_DAYS }).toISODate(),
    });
  });

  function publicSchedule(count) {
    return async (req, res) => {
      const { date, packageId } = req.query;
      const item = Object.values(PACKAGES).find(p => p.id === packageId);
      const now = kyivNow();
      if (!item || !inWindow(date, now)) return res.status(400).json({ error: 'Перевірте дату й тариф.' });
      const end = DateTime.fromISO(date, { zone: now.zone }).plus({ days: count - 1 });
      const last = DateTime.min(end, now.plus({ days: WINDOW_DAYS })).toISODate();
      const { days: rows } = await schedule(date, last, now);
      const days = rows.map(row => availability(row, item.durationMinutes));
      res.json(count === 1 ? days[0] : { days });
    };
  }

  app.get('/api/booking/week', publicSchedule(7));
  app.get('/api/booking/availability', publicSchedule(1));
  // One read across the booking window instead of up to 13 sequential week requests.
  app.get('/api/booking/nearest', async (req, res) => {
    const item = Object.values(PACKAGES).find(p => p.id === req.query.packageId);
    if (!item) return res.status(400).json({ error: 'Перевірте тариф.' });
    const now = kyivNow();
    const today = now.toISODate(), lastDate = now.plus({ days: WINDOW_DAYS }).toISODate();
    const { days } = await schedule(today, lastDate, now);
    for (let start = 0; start < days.length; start += 7) {
      const week = days.slice(start, start + 7).map(day => availability(day, item.durationMinutes));
      if (week.some(day => day.slots.length)) return res.json({ today, lastDate, days: week });
    }
    res.json({ today, lastDate, days: days.slice(0, 7).map(day => availability(day, item.durationMinutes)) });
  });
};
