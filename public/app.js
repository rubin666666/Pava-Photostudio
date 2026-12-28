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

function updatePackageSummary() {
  const selected = packages.find((item) => item.id === packageSelect?.value);
  if (!selected) {
    if (summaryTitle) summaryTitle.textContent = (pavaEnglish?'Choose a session':'Оберіть тариф');
    if (summaryPrice) summaryPrice.textContent = '—';
    return;
  }
  if (summaryTitle) summaryTitle.textContent = selected.label;
  if (summaryPrice) summaryPrice.textContent = `${selected.priceUah.toLocaleString(pavaEnglish?'en-GB':'uk-UA')} ${pavaEnglish?'UAH':'грн'}`;
}

async function loadBookingConfig() {
  if (document.documentElement.hasAttribute('data-preview')) return;
  if (!packageSelect) return;
  try {
    const response = await fetch('api/booking/config');
    if (!response.ok) throw new Error('config');
    const config = await response.json();
    packages = config.packages.map(item=>pavaEnglish?{...item,label:item.durationMinutes+' min'}:item);
    dateInput.min=config.today;
    dateInput.max=config.lastDate;
    packages.forEach(item=>{
      const card=document.querySelector('[data-package-id="'+item.id+'"]')?.closest('.price-item');
      if(card)card.querySelector('.price-line').textContent=item.priceUah.toLocaleString(pavaEnglish?'en-GB':'uk-UA')+(pavaEnglish?' UAH':' грн');
    });
    packages.forEach((item) => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = `${item.label} — ${item.priceUah.toLocaleString(pavaEnglish?'en-GB':'uk-UA')} ${pavaEnglish?'UAH':'грн'}`;
      packageSelect.appendChild(option);
    });
    if (pendingPackageId && packages.some((item) => item.id === pendingPackageId)) {
      packageSelect.value = pendingPackageId;
      pendingPackageId = '';
    }
    updatePackageSummary();
    if(bookingModal.classList.contains('is-open'))loadAvailability();
  } catch (_) {
    statusEl.textContent = (pavaEnglish?'Unable to load prices. Refresh the page.':'Не вдалося завантажити тарифи. Оновіть сторінку.');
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

function loadAvailability(){
  return window.refreshSchedule?.();
}

packageSelect?.addEventListener('change', () => {
  pendingPackageId = '';
  updatePackageSummary();
  loadAvailability();
});
loadBookingConfig();

function closeBookingModal() {
  if (!bookingModal) return;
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
    if (lastFocusedElement) location.assign('https://t.me/pavaphoto?text='+encodeURIComponent('Вітаю! Хочу забронювати зйомку у Дніпрі'+duration+'. Які є вільні години?'));
    return;
  }
  if (!bookingModal) return;
  lastFocusedElement ??= document.activeElement;
  if (window.refreshSchedule) {
    setStep(false);
    refreshSchedule();
  }
  bookingModal.classList.add('is-open');
  bookingModal.setAttribute('aria-hidden', 'false');
  bookingModal.removeAttribute('inert');
  updateBodyScrollState();
  packageSelect.focus();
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
    rulesModal.querySelector('button')?.focus();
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
