// GST on a bill, worked out from each item's own GST rate.
// MRP is GST-inclusive, so the tax inside an amount is amount * rate / (100 + rate).
// CGST and SGST are half each (sale inside Tamil Nadu).
// Old bills whose items have no GST rate saved fall back to 5%, as before.
const FALLBACK_RATE = 5;

export function itemGstRate(it) {
  const r = Number(it?.gst);
  return Number.isFinite(r) && r >= 0 && it?.gst !== '' && it?.gst !== null && it?.gst !== undefined ? r : FALLBACK_RATE;
}

export function billGst(bill) {
  let tax = 0;
  const byRate = {};
  (bill?.items || []).forEach((it) => {
    const amount = (Number(it.mrp) || 0) * (Number(it.saleQty) || 0);
    const rate = itemGstRate(it);
    const t = rate > 0 ? amount * rate / (100 + rate) : 0;
    tax += t;
    byRate[rate] = (byRate[rate] || 0) + t;
  });
  return { tax, cgst: tax / 2, sgst: tax / 2, byRate };
}
