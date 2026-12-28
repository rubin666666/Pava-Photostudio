const { DateTime } = require('luxon');

const PACKAGES = Object.freeze({
  '30': { id: '30', label: '30 хв', durationMinutes: 30, priceUah: 959 },
  '60': { id: '60', label: '60 хв', durationMinutes: 60, priceUah: 1599 },
  '90': { id: '90', label: '90 хв', durationMinutes: 90, priceUah: 1999 },
  '120': { id: '120', label: '120 хв', durationMinutes: 120, priceUah: 2299 },
});

const TIME_ZONE = 'Europe/Kyiv';
const kyivNow = () => DateTime.now().setZone(TIME_ZONE);
const currentKyivDate = () => kyivNow().toISODate();

module.exports = {
  PACKAGES,
  kyivNow,
  currentKyivDate,
  OPEN: 9 * 60,
  CLOSE: 21 * 60,
  STEP: 30,
  WINDOW_DAYS: 90,
};
