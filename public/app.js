const pavaEnglish=document.documentElement.lang==='en';
function bookingMessage(message,fallback){
  const messages={
    'Перевірте тариф, імʼя, телефон, дату та час.':'Check your session, name, phone number, date and time.',
    'Перевірте адресу електронної пошти.':'Check your email address.',
    'Цей час не входить у графік роботи студії.':'That time is outside studio hours.',
    'Перевірте код знижки або оновіть тариф.':'Check your discount code or refresh the price.',
    'Цей час недоступний.':'This time is not available.',
    'Час щойно зайняли.':'Someone just booked this slot. Choose another time.',
    'Код уже використано.':'This code has already been used.',
    'Забагато спроб. Спробуйте трохи пізніше.':'Too many attempts. Please try again later.',
    'Не вдалося зарезервувати слот.':'Could not reserve your time. Please try again.',
    'Бронювання не знайдено.':'Booking not found. Please contact the studio.',
    'Не вдалося перевірити оплату.':'Could not verify your payment. Please check again later.',
    'Перенесення недоступне або час зайнятий.':'Rescheduling is closed or the selected time is no longer available.'
  };
  if(typeof message!=='string'||!Object.hasOwn(messages,message))return fallback;
  return pavaEnglish?messages[message]:message;
}
const form = document.getElementById('booking-form');
const statusEl = document.getElementById('form-status');
const packageSelect = document.getElementById('booking-package');
const dateInput = document.getElementById('booking-date');
const timeSelect = document.getElementById('booking-time');
const submitButton = document.getElementById('booking-submit');
const summaryTitle = document.getElementById('booking-summary-title');
const summaryPrice = document.getElementById('booking-summary-price');
const setupNote = document.getElementById('booking-setup-note');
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

function localIsoDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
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
  if (!packageSelect) return;
  try {
    const response = await fetch('api/booking/config');
    if (!response.ok) throw new Error('config');
    const config = await response.json();
    packages = config.packages.map(item=>pavaEnglish?{...item,label:item.durationMinutes+' min'}:item);
    dateInput.min=config.today;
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
    if (dateInput?.value) loadAvailability();
    if (setupNote) setupNote.hidden = config.paymentConfigured;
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
  loadAvailability();
}

function loadAvailability(){
  return window.refreshSchedule?.();
}

function submitToLiqPay(payment) {
  const paymentForm = document.createElement('form');
  paymentForm.method = 'POST';
  paymentForm.action = payment.url;
  paymentForm.innerHTML = `
    <input type="hidden" name="data" value="${payment.data}">
    <input type="hidden" name="signature" value="${payment.signature}">
  `;
  document.body.appendChild(paymentForm);
  paymentForm.submit();
}

if (dateInput) dateInput.min = localIsoDate();
packageSelect?.addEventListener('change', () => {
  pendingPackageId = '';
  updatePackageSummary();
  loadAvailability();
});
dateInput?.addEventListener('change', loadAvailability);

if (form && statusEl) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if(!timeSelect.value||!form.reportValidity())return;
    submitButton.disabled = true;
    statusEl.textContent = (pavaEnglish?'Holding your slot…':'Резервуємо слот…');
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch('api/booking/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) {
        statusEl.textContent=bookingMessage(result?.error,pavaEnglish?'Could not create booking.':'Не вдалося створити бронювання.');
        return;
      }
      showReservation(result);
    } catch {
      statusEl.textContent = pavaEnglish?'Could not confirm your reservation. Check your connection or contact the studio.':'Не вдалося підтвердити резерв. Перевірте з’єднання або зверніться до студії.';
    } finally {
      submitButton.disabled = !!document.querySelector('#reservation');
    }
  });
  loadBookingConfig().then(()=>window.refreshSchedule?.());
}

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
  if (!bookingModal) return;
  lastFocusedElement ??= document.activeElement;
  if (!document.querySelector('#reservation') && window.refreshSchedule) {
    setStep(false);
    refreshSchedule();
  }
  bookingModal.classList.add('is-open');
  bookingModal.setAttribute('aria-hidden', 'false');
  bookingModal.removeAttribute('inert');
  updateBodyScrollState();
  (document.querySelector('#reservation button') || form?.querySelector('select, input, textarea, button'))?.focus();
}

if (bookingModal) {
  bookingOpeners.forEach((opener) => opener.addEventListener('click', (event) => {
    event.preventDefault();
    lastFocusedElement = opener;
    selectBookingPackage(opener.dataset.packageId);
    if (window.location.hash === BOOKING_HASH) openBookingModal();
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
