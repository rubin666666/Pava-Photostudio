const pavaEnglish=document.documentElement.lang==='en';
const form = document.getElementById('booking-form');
const statusEl = document.getElementById('form-status');
const packageSelect = document.getElementById('booking-package');
const dateInput = document.getElementById('booking-date');
const timeSelect = document.getElementById('booking-time');
const submitButton = document.getElementById('booking-submit');
const summaryTitle = document.getElementById('booking-summary-title');
const summaryPrice = document.getElementById('booking-summary-price');
const bookingModal = document.getElementById('booking-modal');
const closeBookingModalButton = document.getElementById('close-booking-modal');
const bookingOpeners = Array.from(document.querySelectorAll('[data-open-booking]'));
const BOOKING_HASH = '#booking';

const rulesModal = document.getElementById('rules-modal');
const closeRulesModalButton = document.getElementById('close-rules-modal');
const rulesOpeners = Array.from(document.querySelectorAll('[data-open-rules]'));
let packages = [];
let loadingPrices = false;
let configRevision = 0;
let lastFocusedElement = null;
let rulesTrigger = null;
function returnFocus(trigger) {
  const target = trigger?.closest('.nav-links') && !trigger.getClientRects().length
    ? document.querySelector('.nav-burger') : trigger;
  target?.focus({ preventScroll: true });
}
let pendingPackageId = '';

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function trapModalFocus(modal, event) {
  if (event.key !== 'Tab' || !modal?.classList.contains('is-open')) return;
  const focusable = Array.from(modal.querySelectorAll(focusableSelector)).filter((item) => item.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function isAnyOverlayOpen() {
  return Boolean(
    document.querySelector('.gallery-lightbox.is-open')
    || bookingModal?.classList.contains('is-open')
    || rulesModal?.classList.contains('is-open')
  );
}

function updateBodyScrollState() {
  document.body.classList.toggle('no-scroll', isAnyOverlayOpen());
}

function bookingAmount(value) {
  return value.toLocaleString(pavaEnglish?'en-GB':'uk-UA')+(pavaEnglish?' UAH':' грн');
}

function updatePackageSummary() {
  const selected = packages.find((item) => item.id === packageSelect?.value);
  if (!selected) {
    if (summaryTitle) summaryTitle.textContent = (pavaEnglish?'Choose a session':'Оберіть тариф');
    if (summaryPrice) summaryPrice.textContent = '—';
    return;
  }
  if (summaryTitle) summaryTitle.textContent = selected.label;
  const guests = document.getElementById('party-size');
  const children = document.getElementById('party-under-three');
  const count = guests.valueAsNumber;
  const free = children.valueAsNumber;
  children.max = guests.validity.valid ? String(count) : '';
  const extra = Math.max(0,count-free-4);
  const total = selected.priceUah + extra*149;
  const valid = guests.validity.valid && children.validity.valid
    && Number.isSafeInteger(count) && Number.isSafeInteger(free) && Number.isSafeInteger(total);
  summaryPrice.textContent = valid ? bookingAmount(total) : '—';
  if (!valid) return null;
  const breakdown = extra ? bookingAmount(selected.priceUah)+' + '+extra+' × '+bookingAmount(149)+' = ' : '';
  return {count,free,price:(pavaEnglish?'Total before discounts: ':'Разом без знижок: ')+breakdown+bookingAmount(total)};
}

// Some in-app browsers have AbortController but no AbortSignal.timeout.
async function readStudioJSON(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url,{cache:'no-store',signal:controller.signal});
    if (!response.ok) throw Error('Studio request failed: '+response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function getBookingConfig() {
  return readStudioJSON('/api/booking/config');
}

function applyBookingConfig(config) {
  const selected = pendingPackageId || packageSelect.value;
  const before = packages.find(item=>item.id===selected);
  const updated = config.packages.map(item=>pavaEnglish?{...item,label:item.durationMinutes+' min'}:item);
  const changed = before && updated.find(item=>item.id===selected)?.priceUah!==before.priceUah;
  dateInput.min=config.today;
  dateInput.max=config.lastDate;
  // Avoid resetting a focused dropdown or announcing unchanged prices every minute.
  if (!pendingPackageId && JSON.stringify(packages)===JSON.stringify(updated)) return;
  packages = updated;
  packageSelect.replaceChildren(packageSelect.options[0]);
  for(const item of packages){
    const card=document.querySelector('[data-package-id="'+item.id+'"]')?.closest('.price-item');
    const price=bookingAmount(item.priceUah);
    if(card)card.querySelector('.price-line').textContent=price;
    packageSelect.add(new Option(item.label+' — '+price,item.id));
  }
  if (packages.some(item=>item.id===selected)) packageSelect.value=selected;
  pendingPackageId='';
  updatePackageSummary();
  if (changed && bookingModal.classList.contains('is-open')) {
    refreshDraft();
    statusEl.textContent=pavaEnglish?'The price has changed. Check the new total before continuing.':'Ціна змінилася. Перевірте нову суму перед переходом у Telegram.';
  }
}

async function loadBookingConfig() {
  if (document.documentElement.hasAttribute('data-preview')) return;
  if (!packageSelect || loadingPrices || submitButton.disabled) return;
  loadingPrices=true;
  const revision=++configRevision;
  const background=!!packages.length;
  const retry=document.getElementById('retry-prices');
  if(!background){
    retry.hidden=true;
    statusEl.textContent=pavaEnglish?'Loading prices…':'Завантажуємо тарифи…';
  }
  try {
    const config=await getBookingConfig();
    if(revision!==configRevision)return;
    if(!background||!retry.hidden)statusEl.textContent='';
    retry.hidden=true;
    applyBookingConfig(config);
    if(bookingModal.classList.contains('is-open'))checkCalendar();
  } catch (_) {
    if(revision!==configRevision)return;
    statusEl.textContent=background
      ? (pavaEnglish?'Could not refresh prices and times. Check your connection.':'Не вдалося оновити ціни та години. Перевірте з’єднання.')
      : (pavaEnglish?'Cannot load prices. Check your connection and try again.':'Не вдалося завантажити тарифи. Перевірте з’єднання та спробуйте ще раз.');
    retry.hidden=false;
  } finally {
    loadingPrices=false;
  }
}

function selectBookingPackage(packageId) {
  if (!packageSelect || !packageId) return;
  if (!packages.some((item) => item.id === packageId)) {
    pendingPackageId = packageId;
    return;
  }
  packageSelect.value = packageId;
  pendingPackageId = '';
  updatePackageSummary();
  if (statusEl) statusEl.textContent = '';
}

packageSelect?.addEventListener('change', () => {
  pendingPackageId = '';
  updatePackageSummary();
  refreshSchedule();
});
document.getElementById('retry-prices')?.addEventListener('click',loadBookingConfig);
function refreshVisibleBooking(){
  if(!document.hidden && navigator.onLine!==false)loadBookingConfig();
}
window.addEventListener('online',refreshVisibleBooking);
window.addEventListener('pageshow',event=>{if(event.persisted)refreshVisibleBooking();});
document.addEventListener('visibilitychange',refreshVisibleBooking);
setInterval(refreshVisibleBooking,60000);

function closeBookingModal() {
  if (!bookingModal) return;
  window.discardBooking?.();
  bookingModal.classList.remove('is-open');
  bookingModal.setAttribute('aria-hidden', 'true');
  bookingModal.setAttribute('inert', '');
  if (window.location.hash === BOOKING_HASH) history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  updateBodyScrollState();
  returnFocus(lastFocusedElement);
  lastFocusedElement = null;
}

function openBookingModal() {
  if (document.documentElement.hasAttribute('data-preview')) {
    const duration = pendingPackageId ? ' на '+pendingPackageId+' хв' : '';
    if (lastFocusedElement) location.assign(telegramURL(pavaEnglish
      ? 'Hello! I would like to book a session in Dnipro'+(pendingPackageId?' for '+pendingPackageId+' min':'')+'. What times are available?'
      : 'Вітаю! Хочу забронювати зйомку у Дніпрі'+duration+'. Які є вільні години?'));
    return;
  }
  if (!bookingModal) return;
  lastFocusedElement ??= document.activeElement;
  bookingModal.classList.add('is-open');
  bookingModal.setAttribute('aria-hidden', 'false');
  bookingModal.removeAttribute('inert');
  if (window.refreshSchedule) {
    setStep(false);
    refreshSchedule();
    saveBookingDraft();
  }
  updateBodyScrollState();
  bookingModal.querySelector('.booking-modal-dialog').scrollTop=0;
  packageSelect.focus({preventScroll:true});
}

if (bookingModal) {
  bookingOpeners.forEach((opener) => opener.addEventListener('click', (event) => {
    event.preventDefault();
    lastFocusedElement = opener;
    selectBookingPackage(opener.dataset.packageId);
    if (document.documentElement.hasAttribute('data-preview') || window.location.hash === BOOKING_HASH) openBookingModal();
    else window.location.hash = BOOKING_HASH;
  }));
  closeBookingModalButton?.addEventListener('click', closeBookingModal);
  bookingModal.addEventListener('click', (event) => {
    if (event.target === bookingModal) closeBookingModal();
  });
  document.addEventListener('keydown', (event) => {
    if (rulesModal?.classList.contains('is-open')) return;
    if (event.key === 'Escape' && bookingModal.classList.contains('is-open')) closeBookingModal();
    trapModalFocus(bookingModal, event);
  });
  const syncBookingModalWithHash = () => {
    if (window.location.hash === BOOKING_HASH) openBookingModal();
    else if (bookingModal.classList.contains('is-open')) closeBookingModal();
  };
  window.addEventListener('hashchange', syncBookingModalWithHash);
  syncBookingModalWithHash();
}

if (rulesModal) {
  const openRulesModal = (trigger) => {
    rulesTrigger = trigger;
    if (bookingModal) bookingModal.inert = true;
    rulesModal.classList.add('is-open');
    rulesModal.setAttribute('aria-hidden', 'false');
    rulesModal.removeAttribute('inert');
    updateBodyScrollState();
    rulesModal.querySelector('.rules-modal-dialog').scrollTop=0;
    rulesModal.querySelector('button')?.focus({preventScroll:true});
  };
  const closeRulesModal = () => {
    rulesModal.classList.remove('is-open');
    rulesModal.setAttribute('aria-hidden', 'true');
    rulesModal.setAttribute('inert', '');
    updateBodyScrollState();
    if (bookingModal?.classList.contains('is-open')) bookingModal.inert = false;
    returnFocus(rulesTrigger);
  };
  rulesOpeners.forEach((opener) => opener.addEventListener('click', (event) => {
    event.preventDefault();
    openRulesModal(opener);
  }));
  closeRulesModalButton?.addEventListener('click', closeRulesModal);
  rulesModal.addEventListener('click', (event) => {
    if (event.target === rulesModal) closeRulesModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && rulesModal.classList.contains('is-open')) closeRulesModal();
    trapModalFocus(rulesModal, event);
  });
}
