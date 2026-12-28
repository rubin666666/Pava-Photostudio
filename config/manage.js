const { DateTime } = require('luxon');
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
    const locks = await dbAll(`
      SELECT booking_date, start_minutes, end_minutes FROM blocked_slots WHERE booking_date BETWEEN ?1 AND ?2
      ${legacy ? `UNION ALL SELECT booking_date, start_minutes, end_minutes FROM booking_orders
        WHERE booking_date BETWEEN ?1 AND ?2 AND status='paid'` : ''}`, [first, last]);
    const rows = await dbAll('SELECT * FROM schedule WHERE day BETWEEN ? AND ?', [first, last]);
    const days = [];
    for (let date = first; date <= last; date = DateTime.fromISO(date, { zone: now.zone }).plus({ days: 1 }).toISODate()) {
      const row = rows.find(r => r.day === date);
      const cells = row ? JSON.parse(row.cells) : {};
      const ranges = locks.filter(l => l.booking_date === date);
      const times = grid.map(({ time, start }) => {
        let status = cells[time] || 'closed';
        if (date === now.toISODate() && start <= now.hour * 60 + now.minute) status = 'past';
        else if (ranges.some(r => start < r.end_minutes && start + STEP > r.start_minutes)) status = 'locked';
        return { time, status };
      });
      days.push({ date, times, revision: row?.revision ?? 0 });
    }
    return days;
  }

  app.get('/api/admin/schedule', requireAdmin, async (req, res) => {
    const { date } = req.query;
    const now = kyivNow();
    if (!inWindow(date, now)) return res.status(400).json({ error: 'Перевірте дату.' });
    const [day] = await schedule(date, date, now);
    res.json(day);
  });

  app.put('/api/admin/schedule', requireAdmin, async (req, res) => {
    const { date, revision, free, busy } = req.body || {};
    const now = kyivNow();
    if (!inWindow(date, now) || !Number.isSafeInteger(revision) || revision < 0 ||
        !Array.isArray(free) || !Array.isArray(busy) || free.length + busy.length > grid.length)
      return res.status(400).json({ error: 'Перевірте дату й години.' });

    const [day] = await schedule(date, date, now);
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
      const rows = await schedule(date, last, now);
      const days = rows.map(row => availability(row, item.durationMinutes));
      res.json(count === 1 ? days[0] : { days });
    };
  }

  app.get('/api/booking/week', publicSchedule(7));
  app.get('/api/booking/availability', publicSchedule(1));
};
