import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { C, Icon } from '../lib/constants.jsx';

// Reports centre: pick a date range, pick a report, see it as a dashboard or a
// table, and download it as Excel or PDF (the browser's "Save as PDF").

const EXPIRY_DAYS = 90;
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const showDay = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const money = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const money2 = (n) => (Number(n) || 0).toFixed(2);

// The day a record belongs to, in the shop's own time zone.
function dayOf(rec) {
  if (rec.createdAt) return isoDay(new Date(rec.createdAt));
  return rec.dateISO || '';
}

function presetRange(key) {
  const now = new Date();
  const today = isoDay(now);
  const back = (n) => { const d = new Date(now); d.setDate(d.getDate() - n); return isoDay(d); };
  if (key === 'today') return [today, today];
  if (key === 'yesterday') return [back(1), back(1)];
  if (key === 'week') return [back(6), today];
  if (key === 'month') return [isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), today];
  if (key === 'lastmonth') {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return [isoDay(first), isoDay(last)];
  }
  return [back(29), today];
}

const PRESETS = [['today', 'இன்று'], ['yesterday', 'நேற்று'], ['week', '7 நாள்'], ['month', 'இந்த மாதம்'], ['lastmonth', 'போன மாதம்']];

const REPORTS = [
  { key: 'sales', label: 'விற்பனை', sub: 'Sales Report', icon: 'trend', color: C.blue },
  { key: 'purchase', label: 'வாங்குதல்', sub: 'Purchase Report', icon: 'box', color: C.orange },
  { key: 'customers', label: 'வாடிக்கையாளர்', sub: 'Customer Report', icon: 'handshake', color: C.green },
  { key: 'stock', label: 'Stock', sub: 'இப்போதைய Stock', icon: 'grid', color: C.indigo },
  { key: 'schedule', label: 'Schedule H/H1/X', sub: 'மருந்து Register', icon: 'alert', color: C.coral },
];

function daysBetween(from, to) {
  const out = [];
  const d = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  let guard = 0;
  while (d <= end && guard < 400) { out.push(isoDay(d)); d.setDate(d.getDate() + 1); guard++; }
  return out;
}

// ---------- small building blocks ----------
function Kpi({ label, value, sub }) {
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: '12px 14px', boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
      <div style={{ fontSize: 11, color: C.grey, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: C.ink, fontFamily: "'Baloo 2', sans-serif", marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: 10.5, color: C.grey }}>{sub}</div>}
    </div>
  );
}

// One series per day: thin rounded bars from a shared baseline, a tooltip on hover/tap.
function DayBars({ days, values, color, label }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...values);
  const H = 120;
  const n = days.length;
  const W = 320;
  const slot = W / Math.max(1, n);
  const barW = Math.max(2, Math.min(18, slot - 2));
  const showEvery = Math.ceil(n / 7);
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 8 }}>
        <span>{label}</span>
        <span style={{ color: C.grey, fontWeight: 600 }}>{hover !== null ? `${showDay(days[hover])}: ${money(values[hover])}` : `அதிகபட்சம் ${money(max)}`}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} style={{ width: '100%', height: 'auto', display: 'block' }} onMouseLeave={() => setHover(null)}>
        <line x1="0" y1={H} x2={W} y2={H} stroke="#E6E8EE" strokeWidth="1" />
        {values.map((v, i) => {
          const h = v > 0 ? Math.max(3, (v / max) * (H - 6)) : 0;
          const x = i * slot + (slot - barW) / 2;
          return (
            <g key={days[i]} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} style={{ cursor: 'pointer' }}>
              <rect x={i * slot} y="0" width={slot} height={H} fill="transparent" />
              {h > 0 && <path d={`M${x},${H} V${H - h + 4} Q${x},${H - h} ${x + 4},${H - h} H${x + barW - 4} Q${x + barW},${H - h} ${x + barW},${H - h + 4} V${H} Z`}
                fill={color} opacity={hover === null || hover === i ? 1 : 0.45} />}
              {i % showEvery === 0 && <text x={i * slot + slot / 2} y={H + 13} textAnchor="middle" fontSize="8.5" fill={C.grey}>{days[i].slice(8, 10)}/{days[i].slice(5, 7)}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TopList({ title, rows }) {
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.map(r => r.value));
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.ink, marginBottom: 10 }}>{title}</div>
      {rows.map(r => (
        <div key={r.name} style={{ marginBottom: 9 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
            <span style={{ color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '65%' }}>{r.name}</span>
            <span style={{ fontWeight: 700, color: C.ink }}>{money(r.value)}{r.note ? <span style={{ color: C.grey, fontWeight: 500 }}> · {r.note}</span> : null}</span>
          </div>
          <div style={{ height: 6, background: '#F1F2F6', borderRadius: 4 }}>
            <div style={{ width: `${(r.value / max) * 100}%`, height: 6, background: C.indigo, borderRadius: 4 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Table({ columns, rows, onRowClick, empty }) {
  if (!rows.length) return <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '30px 0' }}>{empty || 'இந்த தேதிகளில் எதுவும் இல்லை'}</div>;
  return (
    <div style={{ overflowX: 'auto', background: C.white, borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
        <thead>
          <tr style={{ background: C.lavender }}>
            {columns.map(c => <th key={c.key} style={{ padding: '8px 9px', textAlign: c.num ? 'right' : 'left', color: C.indigo, fontWeight: 700, whiteSpace: 'nowrap' }}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} onClick={onRowClick ? () => onRowClick(r) : undefined} style={{ borderBottom: '1px solid #F1F2F6', cursor: onRowClick ? 'pointer' : 'default' }}>
              {columns.map(c => <td key={c.key} style={{ padding: '8px 9px', textAlign: c.num ? 'right' : 'left', whiteSpace: c.wrap ? 'normal' : 'nowrap', fontWeight: c.bold ? 700 : 400 }}>{c.fmt ? c.fmt(r[c.key], r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- main ----------
export default function ReportsCenter({ bills, purchases, stock, customers, manualSales, companyProfile, onBack }) {
  const [preset, setPreset] = useState('month');
  const [[from, to], setRange] = useState(() => presetRange('month'));
  const [report, setReport] = useState('sales');
  const [view, setView] = useState('dashboard');
  const [customerFocus, setCustomerFocus] = useState(null);
  const [openBill, setOpenBill] = useState(null);
  const [stockFilter, setStockFilter] = useState('all');

  const choosePreset = (k) => { setPreset(k); setRange(presetRange(k)); };
  const setFrom = (v) => { setPreset('custom'); setRange([v, v > to ? v : to]); };
  const setTo = (v) => { setPreset('custom'); setRange([v < from ? v : from, v]); };
  const inRange = (rec) => { const d = dayOf(rec); return d >= from && d <= to; };
  const days = useMemo(() => daysBetween(from, to), [from, to]);
  const stockById = useMemo(() => Object.fromEntries(stock.map(s => [s.id, s])), [stock]);

  // ---- sales ----
  const salesBills = useMemo(() => bills.filter(inRange).sort((a, b) => (dayOf(b) + (b.time || '')).localeCompare(dayOf(a) + (a.time || ''))), [bills, from, to]);
  const manualInRange = useMemo(() => manualSales.filter(m => m.createdAt && inRange(m)), [manualSales, from, to]);
  const billTotal = salesBills.reduce((s, b) => s + b.total, 0);
  const manualTotal = manualInRange.reduce((s, m) => s + m.amount, 0);
  const salesCost = salesBills.reduce((s, b) => s + b.items.reduce((t, it) => t + (stockById[it.id]?.rate ?? it.mrp * 0.75) * it.saleQty, 0), 0);
  const salesByDay = days.map(d => salesBills.filter(b => dayOf(b) === d).reduce((s, b) => s + b.total, 0) + manualInRange.filter(m => dayOf(m) === d).reduce((s, m) => s + m.amount, 0));
  const topMeds = useMemo(() => {
    const map = {};
    salesBills.forEach(b => b.items.forEach(it => { map[it.name] = map[it.name] || { value: 0, qty: 0 }; map[it.name].value += it.mrp * it.saleQty; map[it.name].qty += it.saleQty; }));
    return Object.entries(map).map(([name, v]) => ({ name, value: v.value, note: `${v.qty} எண்ணிக்கை` })).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [salesBills]);

  // ---- purchase ----
  const buys = useMemo(() => purchases.filter(inRange).sort((a, b) => dayOf(b).localeCompare(dayOf(a))), [purchases, from, to]);
  const buyTotal = buys.reduce((s, p) => s + p.total, 0);
  const buyByDay = days.map(d => buys.filter(p => dayOf(p) === d).reduce((s, p) => s + p.total, 0));
  const topSuppliers = useMemo(() => {
    const map = {};
    buys.forEach(p => { const n = p.supplier?.name || 'தெரியாத Supplier'; map[n] = (map[n] || 0) + p.total; });
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
  }, [buys]);

  // ---- customers ----
  const customerRows = useMemo(() => {
    const phoneOf = Object.fromEntries(customers.map(c => [c.name.trim().toLowerCase(), c.phone]));
    const map = {};
    salesBills.forEach(b => {
      const name = (b.customerName || '').trim() || 'Walk-in';
      const k = name.toLowerCase();
      map[k] = map[k] || { name, phone: phoneOf[k] || '', bills: 0, total: 0, last: '' };
      map[k].bills += 1; map[k].total += b.total;
      if (dayOf(b) > map[k].last) map[k].last = dayOf(b);
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [salesBills, customers]);
  const named = customerRows.filter(c => c.name !== 'Walk-in');

  // ---- stock ----
  const now = Date.now();
  const daysLeft = (s) => (s.expiry ? Math.floor((new Date(s.expiry) - now) / 86400000) : null);
  const stockRows = stock.map(s => ({ ...s, value: s.qty * s.rate, mrpValue: s.qty * s.mrp, left: daysLeft(s) }));
  const lowRows = stockRows.filter(s => s.qty <= 10);
  const expRows = stockRows.filter(s => s.left !== null && s.left < EXPIRY_DAYS);
  const shownStock = stockFilter === 'low' ? lowRows : stockFilter === 'expiring' ? expRows : stockRows;

  // ---- schedule register ----
  const scheduleRows = useMemo(() => {
    const out = [];
    salesBills.forEach(b => b.items.forEach(it => {
      if (it.schedule && it.schedule !== 'None') out.push({ date: dayOf(b), bill: b.id, customer: b.customerName || 'Walk-in', age: b.customerAge || '', doctor: b.doctor || '', medicine: it.name, schedule: it.schedule, qty: it.saleQty, rx: it.rxNumber || '' });
    }));
    return out;
  }, [salesBills]);

  // ---- columns per report (also used for Excel and PDF) ----
  const COLS = {
    sales: [
      { key: 'id', label: 'Bill No', bold: true },
      { key: 'date', label: 'தேதி', fmt: (_, r) => showDay(dayOf(r)) },
      { key: 'time', label: 'நேரம்' },
      { key: 'customerName', label: 'வாடிக்கையாளர்', fmt: v => v || 'Walk-in' },
      { key: 'doctor', label: 'Doctor' },
      { key: 'items', label: 'Items', num: true, fmt: v => v.length },
      { key: 'total', label: 'தொகை', num: true, bold: true, fmt: v => money2(v) },
    ],
    purchase: [
      { key: 'id', label: 'No', bold: true },
      { key: 'date', label: 'தேதி', fmt: (_, r) => showDay(dayOf(r)) },
      { key: 'supplier', label: 'Supplier', fmt: v => v?.name || '' },
      { key: 'invoice', label: 'Invoice', fmt: (_, r) => r.supplier?.invoiceNo || '' },
      { key: 'items', label: 'Items', num: true, fmt: v => v.length },
      { key: 'total', label: 'தொகை', num: true, bold: true, fmt: v => money2(v) },
    ],
    customers: [
      { key: 'name', label: 'பெயர்', bold: true },
      { key: 'phone', label: 'Phone' },
      { key: 'bills', label: 'Bills', num: true },
      { key: 'total', label: 'மொத்தம்', num: true, bold: true, fmt: v => money2(v) },
      { key: 'last', label: 'கடைசி வருகை', fmt: v => showDay(v) },
    ],
    stock: [
      { key: 'name', label: 'மருந்து', bold: true },
      { key: 'batch', label: 'Batch' },
      { key: 'expiry', label: 'Expiry', fmt: v => showDay(v) },
      { key: 'qty', label: 'Qty', num: true },
      { key: 'rate', label: 'Rate', num: true, fmt: v => money2(v) },
      { key: 'mrp', label: 'MRP', num: true, fmt: v => money2(v) },
      { key: 'value', label: 'மதிப்பு', num: true, bold: true, fmt: v => money2(v) },
    ],
    schedule: [
      { key: 'date', label: 'தேதி', fmt: v => showDay(v) },
      { key: 'bill', label: 'Bill No' },
      { key: 'customer', label: 'வாடிக்கையாளர்' },
      { key: 'age', label: 'வயது' },
      { key: 'doctor', label: 'Doctor' },
      { key: 'medicine', label: 'மருந்து', bold: true },
      { key: 'schedule', label: 'Sch.' },
      { key: 'qty', label: 'Qty', num: true },
    ],
  };
  const customerBills = customerFocus ? salesBills.filter(b => ((b.customerName || '').trim() || 'Walk-in').toLowerCase() === customerFocus.name.toLowerCase()) : [];
  const ROWS = { sales: salesBills, purchase: buys, customers: customerRows, stock: shownStock, schedule: scheduleRows };
  const rows = report === 'customers' && customerFocus ? customerBills : ROWS[report];
  const cols = report === 'customers' && customerFocus ? COLS.sales : COLS[report];
  const meta = REPORTS.find(r => r.key === report);
  const rangeText = report === 'stock' ? `இன்று (${showDay(isoDay(new Date()))})` : `${showDay(from)} முதல் ${showDay(to)} வரை`;
  const title = customerFocus ? `${customerFocus.name} வாங்கியது` : `${meta.label} (${meta.sub})`;

  const plain = (c, r) => { const v = c.fmt ? c.fmt(r[c.key], r) : r[c.key]; return typeof v === 'number' ? v : (v ?? ''); };
  const downloadExcel = () => {
    const sheetRows = rows.map(r => Object.fromEntries(cols.map(c => [c.label, c.num && !isNaN(parseFloat(plain(c, r))) ? parseFloat(plain(c, r)) : plain(c, r)])));
    const wb = XLSX.utils.book_new();
    const head = [[companyProfile?.name || ''], [title], [rangeText], []];
    const ws = XLSX.utils.aoa_to_sheet(head);
    XLSX.utils.sheet_add_json(ws, sheetRows, { origin: 'A5' });
    XLSX.utils.book_append_sheet(wb, ws, meta.sub.slice(0, 30));
    const safe = (s) => String(s || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    XLSX.writeFile(wb, `${safe(companyProfile?.name) || 'shop'}-${meta.key}-${report === 'stock' ? isoDay(new Date()) : `${from}_to_${to}`}.xlsx`);
  };
  const downloadPdf = () => window.print();

  const kpis = {
    sales: [
      ['மொத்த விற்பனை', money(billTotal + manualTotal), manualTotal ? `Bill ${money(billTotal)} + Manual ${money(manualTotal)}` : `${salesBills.length} Bills`],
      ['Bills', salesBills.length, `சராசரி ${money(salesBills.length ? billTotal / salesBills.length : 0)}`],
      ['Gross லாபம் (மதிப்பீடு)', money(billTotal - salesCost), 'Stock Rate வைத்து'],
      ['Schedule மருந்து', scheduleRows.length, 'H / H1 / X விற்பனை'],
    ],
    purchase: [
      ['மொத்த வாங்குதல்', money(buyTotal), `${buys.length} Bills`],
      ['Suppliers', new Set(buys.map(p => p.supplier?.name || '')).size, ''],
    ],
    customers: [
      ['வாடிக்கையாளர்கள்', named.length, 'பெயருடன் வந்தவர்கள்'],
      ['மீண்டும் வந்தவர்கள்', named.filter(c => c.bills > 1).length, '2+ Bills'],
      ['Walk-in Bills', customerRows.find(c => c.name === 'Walk-in')?.bills || 0, 'பெயர் இல்லாத Bills'],
      ['அதிகம் வாங்கியவர்', named[0] ? named[0].name : '-', named[0] ? money(named[0].total) : ''],
    ],
    stock: [
      ['மருந்துகள்', stockRows.length, `${stockRows.reduce((s, x) => s + x.qty, 0)} எண்ணிக்கை`],
      ['Stock மதிப்பு', money(stockRows.reduce((s, x) => s + x.value, 0)), `MRP-ல் ${money(stockRows.reduce((s, x) => s + x.mrpValue, 0))}`],
      ['குறைவான Stock', lowRows.length, '10 அல்லது குறைவு'],
      ['Expiry அருகில்', expRows.length, `${EXPIRY_DAYS} நாளுக்குள் / முடிந்தது`],
    ],
    schedule: [
      ['Entries', scheduleRows.length, ''],
      ['H1', scheduleRows.filter(r => r.schedule === 'H1').length, 'Register கட்டாயம்'],
      ['X', scheduleRows.filter(r => r.schedule === 'X').length, ''],
      ['H', scheduleRows.filter(r => r.schedule === 'H').length, ''],
    ],
  }[report];

  const chip = (active, onClick, text, key) => (
    <button key={key || text} onClick={onClick} style={{ padding: '7px 12px', borderRadius: 18, border: `1.5px solid ${active ? C.indigo : '#E6E8EE'}`, background: active ? C.indigo : C.white, color: active ? C.white : C.ink, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>{text}</button>
  );

  return (
    <div style={{ maxWidth: 760, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #report-print, #report-print * { visibility: visible !important; }
          #report-print { position: absolute; left: 0; top: 0; width: 100%; padding: 12mm; display: block !important; }
          @page { size: A4; margin: 10mm; }
        }
      `}</style>

      <div style={{ position: 'sticky', top: 0, zIndex: 5, background: C.white, borderBottom: '1px solid #EEF0F4', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={customerFocus ? () => setCustomerFocus(null) : onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}><Icon name="back" size={20} color={C.ink} /></button>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700 }}>Reports</div>
      </div>

      <div style={{ padding: 14 }}>
        {/* report picker */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, marginBottom: 12 }}>
          {REPORTS.map(r => (
            <button key={r.key} onClick={() => { setReport(r.key); setCustomerFocus(null); setOpenBill(null); }} style={{ flex: '0 0 auto', minWidth: 118, textAlign: 'left', padding: '10px 12px', borderRadius: 14, border: `1.5px solid ${report === r.key ? r.color : '#EEF0F4'}`, background: report === r.key ? C.white : '#FBFBFD', cursor: 'pointer', boxShadow: report === r.key ? '0 4px 14px rgba(0,0,0,0.06)' : 'none' }}>
              <Icon name={r.icon} size={16} color={r.color} />
              <div style={{ fontSize: 12.5, fontWeight: 800, color: C.ink, marginTop: 4 }}>{r.label}</div>
              <div style={{ fontSize: 10, color: C.grey }}>{r.sub}</div>
            </button>
          ))}
        </div>

        {/* date range */}
        {report !== 'stock' ? (
          <div style={{ background: C.white, borderRadius: 14, padding: 12, marginBottom: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.04)' }}>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 10 }}>
              {PRESETS.map(([k, t]) => chip(preset === k, () => choosePreset(k), t, k))}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <label style={{ flex: 1, fontSize: 11, color: C.grey, fontWeight: 700 }}>முதல்
                <input type="date" value={from} max={to} onChange={e => e.target.value && setFrom(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 10, border: '1.5px solid #EEF0F4', fontSize: 13 }} />
              </label>
              <label style={{ flex: 1, fontSize: 11, color: C.grey, fontWeight: 700 }}>வரை
                <input type="date" value={to} min={from} onChange={e => e.target.value && setTo(e.target.value)} style={{ display: 'block', width: '100%', marginTop: 4, padding: '8px 10px', borderRadius: 10, border: '1.5px solid #EEF0F4', fontSize: 13 }} />
              </label>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {chip(stockFilter === 'all', () => setStockFilter('all'), `எல்லாம் (${stockRows.length})`)}
            {chip(stockFilter === 'low', () => setStockFilter('low'), `குறைவு (${lowRows.length})`)}
            {chip(stockFilter === 'expiring', () => setStockFilter('expiring'), `Expiry (${expRows.length})`)}
          </div>
        )}

        {/* title + view + downloads */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: C.ink }}>{title}</div>
            <div style={{ fontSize: 11, color: C.grey }}>{rangeText}</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {!customerFocus && chip(view === 'dashboard', () => setView('dashboard'), 'Dashboard')}
            {!customerFocus && chip(view === 'table', () => setView('table'), 'Table')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
          <button onClick={downloadExcel} disabled={!rows.length} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: rows.length ? C.green : '#C3C8D6', color: C.white, border: 'none', borderRadius: 12, padding: 11, fontSize: 12.5, fontWeight: 700, cursor: rows.length ? 'pointer' : 'default' }}>
            <Icon name="download" size={15} color={C.white} /> Excel
          </button>
          <button onClick={downloadPdf} disabled={!rows.length} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: rows.length ? C.coral : '#C3C8D6', color: C.white, border: 'none', borderRadius: 12, padding: 11, fontSize: 12.5, fontWeight: 700, cursor: rows.length ? 'pointer' : 'default' }}>
            <Icon name="download" size={15} color={C.white} /> PDF
          </button>
        </div>

        {/* body */}
        {!customerFocus && view === 'dashboard' && (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              {kpis.map(([l, v, s]) => <Kpi key={l} label={l} value={v} sub={s} />)}
            </div>
            {report === 'sales' && days.length > 1 && <DayBars days={days} values={salesByDay} color={C.blue} label="நாள்வாரி விற்பனை" />}
            {report === 'sales' && <TopList title="அதிகம் விற்ற மருந்துகள்" rows={topMeds} />}
            {report === 'purchase' && days.length > 1 && <DayBars days={days} values={buyByDay} color={C.orange} label="நாள்வாரி வாங்குதல்" />}
            {report === 'purchase' && <TopList title="அதிகம் வாங்கிய Suppliers" rows={topSuppliers} />}
            {report === 'customers' && <TopList title="அதிகம் வாங்கிய வாடிக்கையாளர்கள்" rows={named.slice(0, 5).map(c => ({ name: c.name, value: c.total, note: `${c.bills} Bills` }))} />}
            {report === 'stock' && <TopList title="அதிக மதிப்புள்ள Stock" rows={[...stockRows].sort((a, b) => b.value - a.value).slice(0, 5).map(s => ({ name: s.name, value: s.value, note: `${s.qty} எண்ணிக்கை` }))} />}
            {report === 'schedule' && <Table columns={COLS.schedule} rows={scheduleRows.slice(0, 8)} empty="இந்த தேதிகளில் Schedule மருந்து விற்பனை இல்லை" />}
            <button onClick={() => setView('table')} style={{ background: 'none', border: `1.5px solid ${C.indigo}33`, color: C.indigo, borderRadius: 12, padding: 11, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>முழு Table பார்க்க</button>
          </div>
        )}

        {(customerFocus || view === 'table') && (
          <>
            {report === 'customers' && !customerFocus && <div style={{ fontSize: 11, color: C.grey, marginBottom: 8 }}>ஒரு வாடிக்கையாளரை தொட்டா அவங்க வாங்கின Bills வரும்.</div>}
            {report === 'sales' && <div style={{ fontSize: 11, color: C.grey, marginBottom: 8 }}>ஒரு Bill-ஐ தொட்டா அதோட மருந்துகள் வரும்.</div>}
            <Table columns={cols} rows={rows}
              onRowClick={report === 'customers' && !customerFocus ? (r) => setCustomerFocus(r) : (report === 'sales' || customerFocus) ? (r) => setOpenBill(openBill?.id === r.id ? null : r) : undefined} />
            {openBill && (
              <div style={{ background: C.white, borderRadius: 14, padding: 12, marginTop: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
                <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 6 }}>Bill {openBill.id} · {showDay(dayOf(openBill))} {openBill.time}</div>
                {openBill.items.map((it, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '4px 0', borderBottom: '1px solid #F4F5F8' }}>
                    <span>{it.name} × {it.saleQty}{it.schedule && it.schedule !== 'None' ? ` [${it.schedule}]` : ''}</span>
                    <span style={{ fontWeight: 700 }}>{money2(it.mrp * it.saleQty)}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* print-only copy for PDF */}
      <div id="report-print" style={{ display: 'none', fontFamily: "'Poppins', sans-serif", color: '#111' }}>
        <div style={{ borderBottom: '2px solid #3D1E6D', paddingBottom: 8, marginBottom: 10 }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>{companyProfile?.name}</div>
          <div style={{ fontSize: 10 }}>{[companyProfile?.address, companyProfile?.town, companyProfile?.phone && `Ph: ${companyProfile.phone}`, companyProfile?.gstin && `GSTIN: ${companyProfile.gstin}`].filter(Boolean).join(' · ')}</div>
        </div>
        <div style={{ fontSize: 14, fontWeight: 800 }}>{title}</div>
        <div style={{ fontSize: 10.5, marginBottom: 8 }}>{rangeText}</div>
        {!customerFocus && <div style={{ fontSize: 10.5, marginBottom: 10 }}>{kpis.map(([l, v]) => `${l}: ${v}`).join('   |   ')}</div>}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
          <thead><tr>{cols.map(c => <th key={c.key} style={{ border: '1px solid #999', padding: '4px 5px', textAlign: c.num ? 'right' : 'left', background: '#EEE' }}>{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{cols.map(c => <td key={c.key} style={{ border: '1px solid #ccc', padding: '3px 5px', textAlign: c.num ? 'right' : 'left' }}>{c.fmt ? c.fmt(r[c.key], r) : r[c.key]}</td>)}</tr>)}</tbody>
        </table>
        <div style={{ fontSize: 9, marginTop: 8, color: '#555' }}>அச்சிட்டது: {new Date().toLocaleString('en-IN')}</div>
      </div>
    </div>
  );
}
