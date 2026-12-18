// Day keys (YYYY-MM-DD) in India time, so "today" means the shop's today
// whatever time zone the phone or computer is set to.
const IST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

export const istDay = (d = new Date()) => IST_DAY.format(d instanceof Date ? d : new Date(d));
export const istToday = () => istDay(new Date());

// A bill (or any record with createdAt) belongs to the India day it was made.
export function recordIstDay(rec) {
  if (rec && rec.createdAt) return istDay(new Date(rec.createdAt));
  return (rec && rec.dateISO) || '';
}

// Manual sales carry the date the shop picked, written as DD/MM/YYYY.
export function manualSaleIstDay(m) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(m?.date || '').trim());
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  return recordIstDay(m);
}
