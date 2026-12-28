const tokenInput = document.getElementById('admin-token');
const connectButton = document.getElementById('admin-connect');
const statusElement = document.getElementById('admin-status');
const content = document.getElementById('admin-content');
const login = document.getElementById('admin-login');
const dateInput = document.getElementById('schedule-date');
const grid = document.getElementById('schedule-grid');
const controls = document.getElementById('schedule-controls');
const save = document.getElementById('schedule-save');
const message = document.getElementById('schedule-status');
const logout = document.getElementById('admin-logout');
const blocksHost = document.getElementById('admin-blocks');
const weekCopy = document.getElementById('week-copy');
const weekDialog = document.getElementById('week-preview');
const weekCancel = document.getElementById('week-cancel');
const weekConfirm = document.getElementById('week-confirm');
const weekResult = document.getElementById('week-result');
// Discard keys left in the browser by older versions of the dashboard.
try { sessionStorage.removeItem('pavaAdminToken'); } catch {}

const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Kyiv'}).format(new Date());
dateInput.value = dateInput.min = today;
dateInput.max = new Date(Date.parse(today) + 90 * 86400000).toISOString().slice(0,10);
let schedule;
const labels = { closed:'Закрито', free:'Вільно', busy:'Зайнято', past:'Минуло', locked:'Блок' };
const next = {closed:'free', free:'busy', busy:'closed'};

async function adminFetch(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Pava-Admin':'1', ...(options.headers || {}) },
  });
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Помилка запиту.');
  return result;
}

function escapeText(value) {
  const span = document.createElement('span');
  span.textContent = value ?? '';
  return span.innerHTML;
}

function minutesToTime(value) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function renderBlocks(items) {
  blocksHost.innerHTML = items.map((item) => `<div class="admin-block"><strong>${escapeText(item.booking_date)} · ${minutesToTime(item.start_minutes)}–${minutesToTime(item.end_minutes)}</strong><span>${escapeText(item.reason)}</span><button class="admin-action" data-block-id="${item.id}">Видалити</button></div>`).join('') || '<p class="section-text">Заблокованих інтервалів немає.</p>';
}

function paint(cell, status) {
  cell.dataset.status = status;
  cell.lastChild.textContent = labels[status];
  save.disabled = ![...grid.children].some((el,i) => el.dataset.status !== schedule.times[i].status);
  weekCopy.disabled = !save.disabled;
  message.textContent = save.disabled ? '' : 'Є незбережені зміни';
}

function renderDay(data) {
  schedule = data;
  dateInput.value = data.date;
  grid.replaceChildren(...data.times.map(({time,status}) => {
    const cell = document.createElement('button');
    cell.dataset.time = time;
    cell.dataset.status = status;
    cell.disabled = !next[status];
    const label = document.createElement('small');
    label.textContent = labels[status];
    cell.append(time,label);
    cell.onclick = () => paint(cell, next[cell.dataset.status]);
    return cell;
  }));
  controls.querySelectorAll('[data-bulk]').forEach(button => {
    button.disabled = !data.times.some(slot => next[slot.status]);
    button.onclick = () => {
      for (const cell of grid.children) if (!cell.disabled) paint(cell, button.dataset.bulk);
    };
  });
  save.disabled = true;
  weekCopy.disabled = false;
  document.getElementById('week-warning').textContent = data.unfilled?.length
    ? 'Розклад не заповнено: ' + data.unfilled.map(weekDate).join(', ') + '. Ці дні закриті для клієнтів.' : '';
}

function weekDate(date) {
  return date.slice(8) + '.' + date.slice(5,7);
}

function weekHours(free) {
  const ranges = [];
  for (const time of free) {
    const [hours,minutes] = time.split(':').map(Number);
    const end = minutesToTime(hours * 60 + minutes + 30);
    if (ranges.at(-1)?.end === time) ranges.at(-1).end = end;
    else ranges.push({time,end});
  }
  return ranges.map(range => range.time + '–' + range.end).join(', ');
}

weekCancel.onclick = () => weekDialog.close();
weekDialog.oncancel = event => { if (weekCancel.disabled) event.preventDefault(); };
weekCopy.onclick = async () => {
  const date = schedule.date;
  const url = '/api/admin/schedule/week';
  controls.disabled = logout.disabled = true;
  try {
    const { plan,version } = await adminFetch(url+'?date='+date);
    document.getElementById('week-plan').replaceChildren(...plan.map(item => {
      const row = document.createElement('li');
      const text = document.createElement(item.skip ? 'small' : 'strong');
      text.textContent = item.skip || weekHours(item.free);
      row.append(weekDate(item.from) + ' → ' + weekDate(item.to) + ' · ',text);
      return row;
    }));
    const count = plan.filter(item => item.free).length;
    weekResult.textContent = count ? 'Днів до публікації: ' + count : 'Немає вільних годин для копіювання.';
    weekConfirm.hidden = !count;
    weekConfirm.disabled = false;
    weekConfirm.onclick = async () => {
      weekCancel.disabled = weekConfirm.disabled = true;
      weekResult.textContent = 'Зберігаємо…';
      try {
        const { copied } = await adminFetch(url,{method:'PUT',body:JSON.stringify({date,version})});
        weekDialog.close();
        notifyUser('Розклад опубліковано: ' + copied.map(weekDate).join(', '));
      } catch (error) {
        weekResult.textContent = error.message;
      } finally {
        weekCancel.disabled = false;
      }
    };
    weekDialog.showModal();
    weekDialog.scrollTop = 0;
  } catch (error) {
    notifyUser(error.message,true);
  } finally {
    controls.disabled = logout.disabled = false;
  }
};

function canDiscard() {
  return save.disabled || studioDialog('Відкинути незбережені зміни в розкладі?');
}

async function loadDay(date, submit = false) {
  controls.disabled = logout.disabled = true;
  message.textContent = submit ? 'Зберігаємо…' : 'Завантажуємо…';
  try {
    if (submit) {
      const payload = {date, revision:schedule.revision, free:[], busy:[]};
      for (const {dataset} of grid.children) payload[dataset.status]?.push(dataset.time);
      renderDay(await adminFetch('/api/admin/schedule', {method:'PUT', body:JSON.stringify(payload)}));
    }
    const data = await adminFetch('/api/admin/schedule?date=' + date);
    renderDay(data);
    message.textContent = submit ? 'Розклад збережено' : '';
  } catch (error) {
    dateInput.value = schedule?.date || today;
    message.textContent = error.message + ' Натисніть «Оновити», щоб отримати актуальні дані.';
    notifyUser(message.textContent,true);
  } finally {
    controls.disabled = logout.disabled = false;
  }
}

dateInput.onchange = async () => {
  const date = dateInput.value;
  if (!date || date < today || date > dateInput.max) {
    dateInput.value = schedule?.date || today;
    notifyUser('Оберіть дату в межах наступних 90 днів.',true);
    return;
  }
  if (await canDiscard()) loadDay(date);
  else dateInput.value = schedule.date;
};
save.onclick = () => loadDay(schedule.date,true);
window.addEventListener('beforeunload', event => {
  if (save.disabled) return;
  event.preventDefault();
  event.returnValue = true;
});

async function loadAdmin(key) {
  connectButton.disabled = true;
  try {
    if (key) await adminFetch('/api/admin/session',{method:'POST',headers:{Authorization:'Bearer '+key}});
    else if (!(await adminFetch('/api/admin/session')).active) return;
    renderBlocks(await adminFetch('/api/admin/blocks'));
    tokenInput.value = '';
    statusElement.textContent = '';
    login.hidden = true;
    content.hidden = false;
    loadDay(dateInput.value);
    window.loadEditor?.();
  } catch (error) {
    if (key) statusElement.textContent = error.message;
  } finally {
    connectButton.disabled = false;
  }
}

connectButton.addEventListener('click', () => {
  const key = tokenInput.value.trim();
  if (!key) return tokenInput.focus();
  loadAdmin(key);
});
tokenInput.addEventListener('keydown',event=>{if(event.key==='Enter')connectButton.click();});
document.getElementById('admin-refresh').onclick = async () => {
  if (await canDiscard()) loadDay(dateInput.value);
};
logout.onclick = async () => {
  if (!await canDiscard()) return;
  try { await adminFetch('/api/admin/session',{method:'DELETE'}); }
  catch { return notifyUser('Не вдалося вийти. Перевірте з’єднання і спробуйте ще раз.',true); }
  save.disabled = true;
  location.reload();
};

blocksHost.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-block-id]');
  if (!button || !await studioDialog('Видалити блокування?')) return;
  if (!save.disabled) return notifyUser('Спершу збережіть розклад.',true);
  try {
    controls.disabled = true;
    await adminFetch(`api/admin/blocks/${button.dataset.blockId}`, { method: 'DELETE' });
    notifyUser('Час розблоковано');
    button.parentElement.remove();
    loadDay(dateInput.value);
  } catch(error){controls.disabled = false;notifyUser(error.message,true);}
});

loadAdmin();
