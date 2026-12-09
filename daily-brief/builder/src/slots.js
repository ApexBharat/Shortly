import { SLOT_HOURS_IST } from './config.js';

const IST_MS = 5.5 * 3600e3;

// Start of the edition slot that `now` falls in, as an ISO string (UTC).
export function currentSlot(now = Date.now(), hours = SLOT_HOURS_IST) {
  const ist = new Date(now + IST_MS);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  const h = ist.getUTCHours();
  const slotHour = [...hours].sort((a, b) => b - a).find((x) => x <= h);
  const startIst = slotHour === undefined ? day - 24 * 3600e3 + Math.max(...hours) * 3600e3 : day + slotHour * 3600e3;
  return new Date(startIst - IST_MS).toISOString();
}

export function isDue(published, now = Date.now()) {
  return !published?.slot || published.slot < currentSlot(now);
}
