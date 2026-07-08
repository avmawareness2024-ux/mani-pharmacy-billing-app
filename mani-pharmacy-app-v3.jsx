import React, { useState } from 'react';

// ============ DESIGN TOKENS (v4 — "Productivity" palette applied to pharmacy) ============
// Source palette: Indigo #4B0082(ish), Blue #4285F1(ish), Green #22A559(ish), Gold #F5A623(ish), Orange #F2861D(ish)
// Role mapping: Indigo = Deep structural (headers/nav), Blue = Primary actions, Green = Success/Money,
// Gold = Accent/Rack-Alert, Orange = Warning/Attention. Cream neutral base keeps it a pharmacy app, not a dashboard toy.
const C = {
  indigo: '#3D1E6D',
  indigoDeep: '#2A1350',
  blue: '#4285F1',
  green: '#1FA35C',
  gold: '#F0A623',
  orange: '#EE7D1F',
  ink: '#1C2430',
  cream: '#FAF9F6',
  mint: '#EAF3EC',
  lavender: '#F1EDFA',
  coral: '#E14F42',
  white: '#FFFFFF',
  grey: '#7C8590',
};

const RACKS = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2'];

const initialStock = [
  { id: 1, name: 'Paracetamol 500mg', category: 'Fever & Pain', composition: 'Paracetamol (500mg)', mfr: 'CIP', batch: 'PCM2401', hsn: '30049099', pack: '10S', qty: 240, mrp: 2.5, rate: 1.8, gst: 5, expiry: '2027-03-01', schedule: 'None', rack: 'A1', catalogue: false },
  { id: 2, name: 'Amoxicillin 250mg', category: 'Antibiotics', composition: 'Amoxicillin (250mg)', mfr: 'CIP', batch: 'AMX0925', hsn: '30049091', pack: '10S', qty: 180, mrp: 8.0, rate: 6.2, gst: 5, expiry: '2026-11-15', schedule: 'H', rack: 'B1', catalogue: false },
  { id: 3, name: 'ORS Sachet', category: 'General Health', composition: 'Oral Rehydration Salts (20.5g)', mfr: 'IND', batch: 'ORS0511', hsn: '30049039', pack: '1U', qty: 500, mrp: 15.0, rate: 11.0, gst: 5, expiry: '2027-08-20', schedule: 'None', rack: 'A2', catalogue: true },
  { id: 4, name: 'Cetirizine 10mg', category: 'Allergy', composition: 'Cetirizine Hydrochloride (10mg)', mfr: 'SKN', batch: 'CTZ1178', hsn: '30049021', pack: '10S', qty: 320, mrp: 1.5, rate: 1.0, gst: 5, expiry: '2026-09-05', schedule: 'None', rack: 'A1', catalogue: false },
  { id: 5, name: 'Diclotal AQ Inj', category: 'Fever & Pain', composition: 'Diclofenac Sodium (25mg/ml)', mfr: 'BLUE', batch: 'ZQ2586', hsn: '30049035', pack: '1ML', qty: 60, mrp: 27.65, rate: 6.75, gst: 5, expiry: '2027-08-01', schedule: 'H', rack: 'C1', catalogue: false },
  { id: 6, name: 'Theo Asthalin Tab', category: 'Respiratory', composition: 'Theophylline (150mg) + Salbutamol (2mg)', mfr: 'CIP', batch: 'SA70486', hsn: '30049091', pack: '30S', qty: 90, mrp: 21.50, rate: 16.38, gst: 5, expiry: '2028-10-01', schedule: 'H1', rack: 'B2', catalogue: false },
  { id: 7, name: 'Cyclopam Vial Inj', category: 'Digestive', composition: 'Dicyclomine (10mg) + Paracetamol (500mg)', mfr: 'IND', batch: '25DA0008', hsn: '30049039', pack: '30ML', qty: 15, mrp: 67.41, rate: 51.36, gst: 5, expiry: '2027-05-01', schedule: 'H', rack: 'C1', catalogue: false },
  { id: 8, name: 'Alprazolam 0.5mg', category: 'Mental Health', composition: 'Alprazolam (0.5mg)', mfr: 'TORR', batch: 'ALP0091', hsn: '30049031', pack: '10S', qty: 25, mrp: 18.0, rate: 13.5, gst: 5, expiry: '2027-01-10', schedule: 'X', rack: 'C2', catalogue: false },
  { id: 9, name: 'Baby Diapers (M) 40s', category: 'Baby Care', composition: 'Baby Care Product', mfr: 'HUG', batch: 'DIA5521', hsn: '96190010', pack: '40S', qty: 45, mrp: 450, rate: 350, gst: 12, expiry: '2029-01-01', schedule: 'None', rack: 'A3', catalogue: true },
  { id: 10, name: 'Multivitamin Syrup 200ml', category: 'General Health', composition: 'Multivitamins + Minerals', mfr: 'IND', batch: 'MVT2201', hsn: '30049099', pack: '200ML', qty: 70, mrp: 145, rate: 110, gst: 12, expiry: '2027-11-01', schedule: 'None', rack: 'A2', catalogue: true },
];
const CATEGORY_COLORS = { 'Fever & Pain': '#E14F42', 'Antibiotics': '#B8352A', 'General Health': '#1FA35C', 'Allergy': '#F0A623', 'Respiratory': '#4285F1', 'Digestive': '#EE7D1F', 'Mental Health': '#7A1F17', 'Baby Care': '#3D1E6D', 'Other': '#7C8590' };
const ALL_CATEGORIES = Object.keys(CATEGORY_COLORS);

const initialSuppliers = [
  { id: 1, name: 'AGS PHARMACEUTICALS PVT LTD', gstin: '33AAGCA1234B1ZP', address: 'Tirupattur, Tamil Nadu', phone: '9876543210' },
  { id: 2, name: 'MedPlus Distributors', gstin: '33BBHDX5678C1ZQ', address: 'Vellore, Tamil Nadu', phone: '9843211234' },
];
const initialCustomers = [
  { id: 1, name: 'ராமு', age: '45', phone: '9876500001' },
  { id: 2, name: 'செல்வி', age: '30', phone: '9876500002' },
];

const SCHEDULE_INFO = {
  'H': { label: 'Schedule H', desc: 'Prescription-only மருந்து — Doctor Prescription கட்டாயம்', color: '#E14F42' },
  'H1': { label: 'Schedule H1', desc: 'High Surveillance மருந்து (Antibiotics) — Prescription + Register Entry கட்டாயம்', color: '#B8352A' },
  'X': { label: 'Schedule X', desc: 'Narcotic/Psychotropic மருந்து — சிறப்பு Licence + Special Register கட்டாயம்', color: '#7A1F17' },
  'None': null,
};

const doctors = ['Dr. Krishnan MBBS', 'Dr. Selvi', 'Walk-in Customer'];

const Icon = ({ name, size = 20, color = 'currentColor' }) => {
  const icons = {
    camera: <path d="M4 8h3l2-2h6l2 2h3v11H4V8z M12 12a3 3 0 100 6 3 3 0 000-6z" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    bill: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z M8 8h8M8 12h8M8 16h5" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    box: <path d="M3 8l9-5 9 5-9 5-9-5z M3 8v9l9 5 9-5V8 M12 13v9" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    home: <path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1v-9z" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    printer: <path d="M6 9V3h12v6 M6 18H4a1 1 0 01-1-1v-6a1 1 0 011-1h16a1 1 0 011 1v6a1 1 0 01-1 1h-2 M6 14h12v7H6v-7z" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    bluetooth: <path d="M7 7l10 10-5 5V2l5 5L7 17" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    usb: <path d="M12 3v6 M8 6l4-4 4 4 M7 15a2.5 2.5 0 105 0 2.5 2.5 0 00-5 0z M15 17a2.5 2.5 0 105 0 2.5 2.5 0 00-5 0z M12 9v3l-2.5 3M12 12l2.5 3" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round"/>,
    check: <path d="M5 13l4 4L19 7" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>,
    plus: <path d="M12 5v14M5 12h14" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round"/>,
    x: <path d="M6 6l12 12M18 6L6 18" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round"/>,
    alert: <path d="M12 9v4m0 4h.01M10.3 3.86L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.86a2 2 0 00-3.4 0z" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
    arrow: <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>,
    search: <path d="M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round"/>,
    back: <path d="M19 12H5M11 18l-6-6 6-6" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>,
    sparkle: <path d="M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6L12 3z" fill={color} stroke="none"/>,
    money: <path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round"/>,
    trend: <path d="M3 17l6-6 4 4 8-8M21 7v6h-6" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>,
    pin: <path d="M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z M12 13a3 3 0 100-6 3 3 0 000 6z" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    filter: <path d="M4 6h16M7 12h10M10 18h4" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round"/>,
    calendar: <path d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    grid: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    flash: <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" fill={color} stroke="none"/>,
    share: <path d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7 M16 6l-4-4-4 4 M12 2v14" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>,
    download: <path d="M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4 M7 10l5 5 5-5 M12 15V3" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>,
    trash: <path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m2 0v14a1 1 0 01-1 1H7a1 1 0 01-1-1V6h12z" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    store: <path d="M3 9l1.5-5h15L21 9 M4 9v10a1 1 0 001 1h14a1 1 0 001-1V9 M4 9h16 M9 20v-6h6v6" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    truck: <path d="M2 8h11v8H2z M13 11h4l3 3v2h-7v-5z M6 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z M17 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round"/>,
    bus: <path d="M4 5h16v11a1 1 0 01-1 1H5a1 1 0 01-1-1V5z M4 12h16 M7 20l-1.5-3 M17 20l1.5-3 M7.5 9h.01M16.5 9h.01" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round"/>,
    handshake: <path d="M2 12l4-4 4 3 3-3 4 4-3 3-1-1-3 3-4-4" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round"/>,
    qr: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM16 14h1.5v1.5M20 14v3M14 18v2M17.5 17.5H20M14 14h.01" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round"/>,
    gallery: <path d="M4 4h16v16H4z M4 15l4-4 3 3 5-5 4 4 M9 9a1 1 0 100-2 1 1 0 000 2z" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round"/>,
    edit: <path d="M12 20h9 M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    upload: <path d="M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4 M17 9l-5-5-5 5 M12 4v13" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>,
    google: <path d="M21.6 12.2c0-.7-.06-1.4-.18-2H12v3.8h5.4a4.6 4.6 0 01-2 3v2.5h3.2c1.9-1.75 3-4.3 3-7.3z M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.75-5.6-4.1H3.1v2.6A10 10 0 0012 22z M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1A10 10 0 002 12c0 1.6.4 3.2 1.1 4.6l3.3-2.6z M12 5.8c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.9 14.7 2 12 2 8.1 2 4.7 4.2 3.1 7.4l3.3 2.6C7.2 7.6 9.4 5.8 12 5.8z" fill={color} stroke="none"/>,
    logout: <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4 M16 17l5-5-5-5 M21 12H9" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24">{icons[name]}</svg>;
};

export default function App() {
  const [screen, setScreen] = useState('login');
  const [user, setUser] = useState(null);
  const [stock, setStock] = useState(initialStock);
  const [suppliers, setSuppliers] = useState(initialSuppliers);
  const [customers, setCustomers] = useState(initialCustomers);
  const [bills, setBills] = useState([
    { id: 'MP1001', date: new Date().toLocaleDateString('ta-IN'), time: '10:20 AM', doctor: 'Dr. Krishnan MBBS', customerName: 'ராமு', customerAge: '45', items: [{ ...initialStock[1], saleQty: 2 }, { ...initialStock[0], saleQty: 3 }], total: 23.5 },
    { id: 'MP1002', date: new Date().toLocaleDateString('ta-IN'), time: '11:05 AM', doctor: 'Walk-in Customer', customerName: 'செல்வி', customerAge: '30', items: [{ ...initialStock[2], saleQty: 1 }], total: 15.0 },
  ]);
  const [scanState, setScanState] = useState('idle');
  const [scannedItems, setScannedItems] = useState([]);
  const [scannedSupplier, setScannedSupplier] = useState(null);
  const [purchases, setPurchases] = useState([
    { id: 'PUR201', supplier: { name: 'AGS PHARMACEUTICALS PVT LTD', gstin: '33AAGCA1234B1ZP', address: 'Tirupattur, Tamil Nadu', invoiceNo: 'INV-2607-0498', invoiceDate: new Date().toLocaleDateString('ta-IN') }, items: [{ name: 'Diclotal AQ Inj', qty: 10, rate: 6.75 }, { name: 'Theo Asthalin Tab', qty: 10, rate: 16.38 }], total: 758.46, date: new Date().toLocaleDateString('ta-IN') },
  ]);
  const [cart, setCart] = useState([]);
  const [rxWarning, setRxWarning] = useState(null);
  const [selectedDoctor, setSelectedDoctor] = useState(doctors[2]);
  const [customerName, setCustomerName] = useState('');
  const [customerAge, setCustomerAge] = useState('');
  const [printMode, setPrintMode] = useState('bluetooth');
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [lastBill, setLastBill] = useState(null);
  const [showCoach, setShowCoach] = useState(true);
  const [showA4Print, setShowA4Print] = useState(false);
  const [expenses, setExpenses] = useState([
    { id: 1, type: 'கடை வாடகை', amount: 8000, freq: 'monthly', icon: 'home' },
    { id: 2, type: 'சம்பளம் (Staff)', amount: 12000, freq: 'monthly', icon: 'money' },
    { id: 3, type: 'மின்சாரம் (Electricity)', amount: 1500, freq: 'monthly', icon: 'flash' },
    { id: 4, type: 'இதர செலவுகள்', amount: 500, freq: 'daily', icon: 'grid' },
  ]);
  const [manualSales, setManualSales] = useState([]);
  const addManualSale = (entry) => setManualSales([{ ...entry, id: manualSales.length + 1 }, ...manualSales]);
  const removeManualSale = (id) => setManualSales(manualSales.filter(m => m.id !== id));
  const [catalogueProduct, setCatalogueProduct] = useState(null);
  const [orders, setOrders] = useState([
    { id: 'ORD501', productName: 'Multivitamin Syrup 200ml', customerName: 'கார்த்திக்', amount: 145, delivery: 'pickup', status: 'paid', date: new Date().toLocaleDateString('ta-IN') },
  ]);
  const [reorderList, setReorderList] = useState([]);
  const addToReorder = (item) => {
    if (reorderList.find(r => r.productId === item.id)) return;
    setReorderList([...reorderList, { productId: item.id, name: item.name, currentQty: item.qty, orderQty: 100, supplier: '', reminderDate: '' }]);
  };
  const removeFromReorder = (productId) => setReorderList(reorderList.filter(r => r.productId !== productId));
  const updateReorder = (productId, patch) => setReorderList(reorderList.map(r => r.productId === productId ? { ...r, ...patch } : r));

  const simulateScan = () => {
    setScanState('scanning');
    setTimeout(() => {
      setScannedItems([
        { name: 'Fenlong MR Roll-On', mfr: 'SKN', batch: 'FRN276', hsn: '30049021', pack: '50ML', qty: 5, mrp: 89.06, rate: 67.86, gst: 5, expiry: '2027-04-01', schedule: 'None', rack: 'A3', confidence: 97 },
        { name: 'Eldervit-12 Inj', mfr: 'TORR', batch: 'IEW-1583', hsn: '30049099', pack: '1S', qty: 6, mrp: 30.00, rate: 22.75, gst: 5, expiry: '2027-02-01', schedule: 'H', rack: 'C1', confidence: 94 },
        { name: 'Digene Tablet (15s)', mfr: 'IND', batch: 'DGN0344', hsn: '30049099', pack: '15S', qty: 150, mrp: 22.0, rate: 17.5, gst: 5, expiry: '2026-10-15', schedule: 'None', rack: 'A2', confidence: 99 },
      ]);
      setScannedSupplier({ name: 'AGS PHARMACEUTICALS PVT LTD', gstin: '33AAGCA1234B1ZP', address: 'Tirupattur, Tamil Nadu', invoiceNo: 'INV-2607-0512', invoiceDate: new Date().toLocaleDateString('ta-IN') });
      setScanState('review');
    }, 1700);
  };

  const confirmScannedStock = () => {
    const newItems = scannedItems.map((it, i) => ({ ...it, id: stock.length + i + 1 }));
    setStock([...stock, ...newItems]);
    const purchaseTotal = scannedItems.reduce((s, it) => s + it.rate * it.qty, 0);
    setPurchases([{ id: 'PUR' + (200 + purchases.length + 1), supplier: scannedSupplier, items: scannedItems.map(it => ({ name: it.name, qty: it.qty, rate: it.rate })), total: purchaseTotal, date: new Date().toLocaleDateString('ta-IN') }, ...purchases]);
    setScanState('idle');
    setScannedItems([]);
    setScannedSupplier(null);
    setScreen('added');
  };

  const addToCart = (item) => {
    const existing = cart.find(c => c.id === item.id);
    if (existing) { setCart(cart.map(c => c.id === item.id ? { ...c, saleQty: c.saleQty + (item.saleQty || 1) } : c)); return; }
    if ((item.schedule === 'H' || item.schedule === 'H1' || item.schedule === 'X') && !item.rxConfirmed) {
      setRxWarning(item);
      return;
    }
    setCart([...cart, { ...item, saleQty: item.saleQty || 1 }]);
  };
  const confirmRxAndAdd = (rxData) => {
    setCart([...cart, { ...rxWarning, saleQty: 1, rxConfirmed: true, rxPhoto: rxData.photo, rxNumber: rxData.number }]);
    setRxWarning(null);
  };
  const updateCartQty = (id, delta) => setCart(cart.map(c => c.id === id ? { ...c, saleQty: Math.max(1, c.saleQty + delta) } : c));
  const removeFromCart = (id) => setCart(cart.filter(c => c.id !== id));
  const cartTotal = cart.reduce((s, c) => s + c.mrp * c.saleQty, 0);

  const finalizeBill = () => {
    const bill = { id: 'MP' + (1000 + bills.length + 1), date: new Date().toLocaleDateString('ta-IN'), time: new Date().toLocaleTimeString('ta-IN', { hour: '2-digit', minute: '2-digit' }), doctor: selectedDoctor, customerName: customerName.trim(), customerAge: customerAge.trim(), items: cart, total: cartTotal };
    setBills([bill, ...bills]);
    setLastBill(bill);
    setStock(stock.map(s => { const sold = cart.find(c => c.id === s.id); return sold ? { ...s, qty: s.qty - sold.saleQty } : s; }));
    setCart([]);
    setCustomerName('');
    setCustomerAge('');
    setShowPrintPreview(true);
  };

  return (
    <div style={{ minHeight: '100vh', background: C.cream, fontFamily: "'Poppins', system-ui, sans-serif", color: C.ink }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&display=swap');
        * { box-sizing: border-box; }
        button { font-family: inherit; }
      `}</style>

      {screen === 'login' && <GoogleLoginScreen onLogin={(u) => { setUser(u); setScreen('home'); }} />}

      {screen === 'home' && (
        <HomeScreen stock={stock} bills={bills} setScreen={setScreen} showCoach={showCoach} setShowCoach={setShowCoach} user={user} onLogout={() => { setUser(null); setScreen('login'); }} />
      )}
      {screen === 'purchase' && (
        <PurchaseScreen scanState={scanState} scannedItems={scannedItems} scannedSupplier={scannedSupplier} onScan={simulateScan} onConfirm={confirmScannedStock} onBack={() => { setScreen('home'); setScanState('idle'); setScannedItems([]); setScannedSupplier(null); }} />
      )}
      {screen === 'added' && <AddedSuccessScreen count={scannedItems.length || 3} onDone={() => setScreen('home')} />}
      {screen === 'billing' && (
        <BillingScreen stock={stock} cart={cart} addToCart={addToCart} updateCartQty={updateCartQty} removeFromCart={removeFromCart}
          doctors={doctors} selectedDoctor={selectedDoctor} setSelectedDoctor={setSelectedDoctor}
          customerName={customerName} setCustomerName={setCustomerName}
          customerAge={customerAge} setCustomerAge={setCustomerAge} cartTotal={cartTotal}
          finalizeBill={finalizeBill} onBack={() => setScreen('home')}
          rxWarning={rxWarning} setRxWarning={setRxWarning} confirmRxAndAdd={confirmRxAndAdd}
          onOpenPrescriptionBill={() => setScreen('prescription-bill')} />
      )}
      {screen === 'prescription-bill' && (
        <PrescriptionBillScreen stock={stock} onBack={() => setScreen('billing')}
          onAddAllToCart={(items) => { items.forEach(it => addToCart(it)); setScreen('billing'); }} />
      )}
      {screen === 'stock' && <StockScreen stock={stock} setStock={setStock} onBack={() => setScreen('home')} reorderList={reorderList} addToReorder={addToReorder} removeFromReorder={removeFromReorder} updateReorder={updateReorder} suppliers={suppliers} setSuppliers={setSuppliers} customers={customers} setCustomers={setCustomers} />}
      {screen === 'catalogue' && <CatalogueScreen stock={stock} setStock={setStock} onBack={() => setScreen('home')} onOpenProduct={(p) => { setCatalogueProduct(p); setScreen('product-detail'); }} />}
      {screen === 'product-detail' && catalogueProduct && (
        <ProductDetailScreen product={catalogueProduct} onBack={() => setScreen('catalogue')} orders={orders} setOrders={setOrders} />
      )}
      {screen === 'orders' && <OrdersScreen orders={orders} setOrders={setOrders} onBack={() => setScreen('home')} />}
      {screen === 'reports' && <ReportsScreen bills={bills} stock={stock} expenses={expenses} setExpenses={setExpenses} manualSales={manualSales} addManualSale={addManualSale} removeManualSale={removeManualSale} onBack={() => setScreen('home')} onOpenA4={() => setShowA4Print(true)} />}

      {showPrintPreview && lastBill && (
        <PrintPreviewModal bill={lastBill} printMode={printMode} setPrintMode={setPrintMode} onClose={() => { setShowPrintPreview(false); setScreen('home'); }} />
      )}
      {showA4Print && <A4PrintModal bills={bills} stock={stock} purchases={purchases} onClose={() => setShowA4Print(false)} />}
    </div>
  );
}

// ============ SHARED: TOP BAR ============
function TopBar({ title, onBack, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 20px', background: C.white, borderBottom: `1px solid #EEF0F4` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {onBack && (
          <button onClick={onBack} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: C.lavender, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="back" size={17} color={C.indigo} />
          </button>
        )}
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 19, fontWeight: 700, color: C.ink }}>{title}</div>
      </div>
      {right}
    </div>
  );
}

// ============ GOOGLE LOGIN SCREEN ============
function GoogleLoginScreen({ onLogin }) {
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('choose'); // choose, manual
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleGoogleLogin = () => {
    setLoading(true);
    setTimeout(() => { onLogin({ name: 'முருகன்', email: 'murugan.pharmacy@gmail.com', photo: null }); }, 1400);
  };
  const handleManualLogin = () => {
    if (!email || !password) return;
    onLogin({ name: 'முருகன்', email, photo: null });
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `linear-gradient(160deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`,
      fontFamily: "'Poppins', system-ui, sans-serif", padding: 20,
    }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&display=swap'); @keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ width: '100%', maxWidth: 380, background: C.white, borderRadius: 24, padding: '40px 30px', boxShadow: '0 30px 60px rgba(0,0,0,0.35)' }}>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
          <span style={{ color: C.indigoDeep, fontSize: 26, fontWeight: 800 }}>℞</span>
        </div>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 24, fontWeight: 700, color: C.ink, marginBottom: 4 }}>மணி பார்மசி</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 28 }}>PharmaLedger App-ல் Login பண்ணுங்க</div>

        {mode === 'choose' && (
          <>
            <button onClick={handleGoogleLogin} disabled={loading} style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
              padding: '13px', borderRadius: 14, border: '1.5px solid #E5E7EB', background: C.white, cursor: 'pointer',
              fontSize: 14, fontWeight: 600, color: C.ink, marginBottom: 12, opacity: loading ? 0.7 : 1,
            }}>
              {loading ? (
                <div style={{ width: 18, height: 18, borderRadius: '50%', border: `2.5px solid ${C.mint}`, borderTopColor: C.blue, animation: 'spin 0.7s linear infinite' }} />
              ) : (
                <Icon name="google" size={19} />
              )}
              {loading ? 'Sign in ஆகுது...' : 'Google மூலம் Sign in'}
            </button>
            <div style={{ fontSize: 11, color: '#B0B8C4', textAlign: 'center', margin: '4px 0 16px' }}>உங்க Gmail-ஐ பயன்படுத்தி உள்நுழையுங்க</div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0' }}>
              <div style={{ flex: 1, height: 1, background: '#EEF0F4' }} />
              <span style={{ fontSize: 11, color: '#B0B8C4' }}>அல்லது</span>
              <div style={{ flex: 1, height: 1, background: '#EEF0F4' }} />
            </div>

            <button onClick={() => setMode('manual')} style={{ width: '100%', padding: '13px', borderRadius: 14, border: `1.5px solid ${C.blue}44`, background: '#EFF4FE', cursor: 'pointer', fontSize: 13.5, fontWeight: 700, color: C.blue }}>
              Email + Password மூலம் Login
            </button>
          </>
        )}

        {mode === 'manual' && (
          <>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 11.5, color: '#6B7A72', fontWeight: 600, display: 'block', marginBottom: 6 }}>EMAIL / USERNAME</label>
              <input value={email} onChange={e => setEmail(e.target.value)} placeholder="murugan@gmail.com" style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: '1.5px solid #EEF0F4', fontSize: 13.5 }} />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 11.5, color: '#6B7A72', fontWeight: 600, display: 'block', marginBottom: 6 }}>PASSWORD</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: '1.5px solid #EEF0F4', fontSize: 13.5 }} />
            </div>
            <button disabled={!email || !password} onClick={handleManualLogin} style={{ width: '100%', background: (!email || !password) ? '#C3C8D6' : C.blue, color: C.white, border: 'none', borderRadius: 14, padding: '13px', fontSize: 14, fontWeight: 700, cursor: (!email || !password) ? 'default' : 'pointer', marginBottom: 10 }}>
              நுழையவும்
            </button>
            <button onClick={() => setMode('choose')} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 12.5, padding: '6px 0', cursor: 'pointer' }}>← Google Login-க்கு திரும்பு</button>
          </>
        )}

        <div style={{ textAlign: 'center', marginTop: 20, fontSize: 11, color: '#9AA69E' }}>Play Store App-ல் Gmail மூலம் Sign in பண்ணலாம்</div>
      </div>
    </div>
  );
}

// ============ HOME ============
function HomeScreen({ stock, bills, setScreen, showCoach, setShowCoach, user, onLogout }) {
  const lowStock = stock.filter(s => s.qty < 100).length;
  const expiring = stock.filter(s => (new Date(s.expiry) - new Date()) / 86400000 < 150).length;
  const todaySales = bills.reduce((s, b) => s + b.total, 0);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: `linear-gradient(135deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`, padding: '28px 20px 60px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -30, right: -30, width: 140, height: 140, borderRadius: '50%', background: 'rgba(66,133,241,0.18)' }} />
        <div style={{ position: 'absolute', bottom: -50, left: -20, width: 100, height: 100, borderRadius: '50%', background: 'rgba(240,166,35,0.14)' }} />
        <div style={{ position: 'absolute', top: 40, right: 60, width: 8, height: 8, borderRadius: '50%', background: 'rgba(240,166,35,0.6)' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 38, height: 38, borderRadius: 11, background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 17, color: C.indigoDeep, boxShadow: '0 4px 12px rgba(240,166,35,0.4)' }}>℞</div>
            <div>
              <div style={{ color: C.white, fontFamily: "'Baloo 2', sans-serif", fontSize: 19, fontWeight: 700 }}>மணி பார்மசி</div>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11.5 }}>உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு</div>
            </div>
          </div>
          {user && (
            <button onClick={onLogout} title={user.email} style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,0.15)', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <Icon name="logout" size={15} color={C.white} />
            </button>
          )}
        </div>
      </div>

      <div style={{ padding: '0 16px', marginTop: -40, position: 'relative', display: 'flex', gap: 10 }}>
        <MiniStat label="இன்று Sales" value={`₹${todaySales.toFixed(0)}`} icon="money" accent={C.blue} />
        <MiniStat label="Low Stock" value={lowStock} icon="alert" accent={C.orange} warn={lowStock > 0} />
        <MiniStat label="Expiry Soon" value={expiring} icon="alert" accent={C.coral} warn={expiring > 0} />
      </div>

      {showCoach && (
        <div style={{ margin: '20px 16px 0', background: C.lavender, border: `1.5px dashed ${C.indigo}55`, borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="sparkle" size={18} color={C.indigo} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, marginBottom: 2 }}>எப்படி Use பண்றது?</div>
            <div style={{ fontSize: 12, color: '#4A4560', lineHeight: 1.5 }}>Bill வந்தா → "Photo எடு" Button அழுத்துங்க. விற்கணுமா → "புதிய Bill" அழுத்துங்க. அவ்வளவுதான்! 😊</div>
          </div>
          <button onClick={() => setShowCoach(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={14} color="#B0A8CC" /></button>
        </div>
      )}

      <div style={{ padding: '20px 16px 8px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <BigAction icon="camera" title="Purchase Bill Photo எடு" desc="புது Stock வந்ததா? Photo எடுத்தா போதும்" bg={C.blue} iconBg="rgba(255,255,255,0.22)" onClick={() => setScreen('purchase')} />
        <BigAction icon="bill" title="புதிய Bill போடு" desc="Customer-க்கு Billing செய்யுங்க" bg={C.gold} gradientEnd={C.orange} textColor={C.indigoDeep} iconBg="rgba(45,20,80,0.12)" iconColor={C.indigoDeep} onClick={() => setScreen('billing')} />
      </div>

      <div style={{ padding: '10px 16px 100px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <SmallCard icon="box" label="Stock பார்க்க" sub={`${stock.length} Products`} onClick={() => setScreen('stock')} accent={C.green} />
        <SmallCard icon="trend" label="Reports & Profit" sub={`${bills.length} Bills இன்று`} onClick={() => setScreen('reports')} accent={C.indigo} />
        <SmallCard icon="store" label="Online Catalogue" sub="Social Media Share" onClick={() => setScreen('catalogue')} accent={C.gold} />
        <SmallCard icon="handshake" label="Online Orders" sub="Customer Orders" onClick={() => setScreen('orders')} accent={C.blue} />
      </div>

      <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: '1px solid #EEF0F4', display: 'flex', padding: '10px 8px', boxShadow: '0 -4px 16px rgba(0,0,0,0.04)' }}>
        <NavBtn icon="home" label="முகப்பு" active onClick={() => {}} />
        <NavBtn icon="camera" label="Purchase" onClick={() => setScreen('purchase')} />
        <NavBtn icon="bill" label="Billing" onClick={() => setScreen('billing')} />
        <NavBtn icon="box" label="Stock" onClick={() => setScreen('stock')} />
      </div>
    </div>
  );
}

function MiniStat({ label, value, icon, warn, accent }) {
  return (
    <div style={{ flex: 1, background: C.white, borderRadius: 16, padding: '14px 12px', boxShadow: '0 8px 20px rgba(45,20,80,0.10)' }}>
      <Icon name={icon} size={16} color={warn ? C.coral : accent} />
      <div style={{ fontSize: 18, fontWeight: 800, color: warn ? C.coral : C.ink, marginTop: 6, fontFamily: "'Baloo 2', sans-serif" }}>{value}</div>
      <div style={{ fontSize: 10, color: C.grey, marginTop: 1 }}>{label}</div>
    </div>
  );
}

function BigAction({ icon, title, desc, bg, gradientEnd, textColor = C.white, iconBg, iconColor = C.white, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 16, background: gradientEnd ? `linear-gradient(135deg, ${bg}, ${gradientEnd})` : bg, border: 'none', borderRadius: 18, padding: '18px 18px', cursor: 'pointer', textAlign: 'left', boxShadow: `0 10px 24px ${bg}44` }}>
      <div style={{ width: 48, height: 48, borderRadius: 14, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={22} color={iconColor} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ color: textColor, fontSize: 15.5, fontWeight: 700 }}>{title}</div>
        <div style={{ color: textColor === C.white ? 'rgba(255,255,255,0.85)' : '#5A5270', fontSize: 12, marginTop: 2 }}>{desc}</div>
      </div>
      <Icon name="arrow" size={18} color={textColor === C.white ? 'rgba(255,255,255,0.85)' : C.indigoDeep} />
    </button>
  );
}

function SmallCard({ icon, label, sub, onClick, accent }) {
  return (
    <button onClick={onClick} style={{ background: C.white, border: '1.5px solid #EEF0F4', borderRadius: 16, padding: '16px 14px', cursor: 'pointer', textAlign: 'left' }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: accent + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
        <Icon name={icon} size={17} color={accent} />
      </div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{label}</div>
      <div style={{ fontSize: 11, color: C.grey, marginTop: 2 }}>{sub}</div>
    </button>
  );
}

function NavBtn({ icon, label, active, onClick }) {
  return (
    <button onClick={onClick} style={{ flex: 1, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '4px 0' }}>
      <Icon name={icon} size={20} color={active ? C.blue : '#C3C8D6'} />
      <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, color: active ? C.blue : '#C3C8D6' }}>{label}</span>
    </button>
  );
}

// ============ PURCHASE ============
function PurchaseScreen({ scanState, scannedItems, scannedSupplier, onScan, onConfirm, onBack }) {
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Purchase Bill Photo" onBack={onBack} />
      <div style={{ padding: 20 }}>
        {scanState === 'idle' && (
          <div onClick={onScan} style={{ border: `2.5px dashed ${C.blue}55`, borderRadius: 20, padding: '54px 24px', textAlign: 'center', cursor: 'pointer', background: '#EFF4FE' }}>
            <div style={{ width: 76, height: 76, borderRadius: '50%', background: C.white, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px', boxShadow: '0 8px 20px rgba(66,133,241,0.22)' }}>
              <Icon name="camera" size={32} color={C.blue} />
            </div>
            <div style={{ fontSize: 16.5, fontWeight: 700, color: C.ink, marginBottom: 6 }}>Bill-ஐ Photo எடுங்க</div>
            <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 22 }}>Table Mேல வையுங்க, தெளிவா Photo எடுங்க</div>
            <button style={{ background: C.blue, color: C.white, border: 'none', borderRadius: 26, padding: '13px 26px', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={(e) => { e.stopPropagation(); onScan(); }}>
              <Icon name="camera" size={16} color={C.white} /> Photo எடு
            </button>
          </div>
        )}

        {scanState === 'scanning' && (
          <div style={{ background: C.white, borderRadius: 20, padding: '56px 24px', textAlign: 'center' }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', border: `4px solid #EFF4FE`, borderTopColor: C.blue, margin: '0 auto 20px', animation: 'spin 0.8s linear infinite' }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 4 }}>ஒரு நிமிடம்... படிக்கிறோம்</div>
            <div style={{ fontSize: 12, color: C.grey }}>Product பெயர், Quantity, Rate எல்லாம் எடுக்கிறோம்</div>
          </div>
        )}

        {scanState === 'review' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, padding: '11px 14px', background: C.mint, borderRadius: 12 }}>
              <Icon name="check" size={16} color={C.green} />
              <span style={{ fontSize: 13, fontWeight: 700, color: C.green }}>{scannedItems.length} Products கிடைச்சது!</span>
            </div>

            {scannedSupplier && (
              <div style={{ background: C.white, borderRadius: 16, padding: '14px 16px', marginBottom: 14, border: `1.5px solid ${C.indigo}22` }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: C.indigo, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Icon name="store" size={13} color={C.indigo} /> SUPPLIER DETAILS
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{scannedSupplier.name}</div>
                <div style={{ fontSize: 11.5, color: C.grey, marginTop: 2 }}>{scannedSupplier.address}</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 8, fontSize: 11 }}>
                  <span style={{ color: C.grey }}>GSTIN: <b style={{ color: C.ink }}>{scannedSupplier.gstin}</b></span>
                  <span style={{ color: C.grey }}>Invoice: <b style={{ color: C.ink }}>{scannedSupplier.invoiceNo}</b></span>
                </div>
              </div>
            )}
            {scannedItems.map((item, i) => (
              <div key={i} style={{ background: C.white, borderRadius: 16, padding: '14px 16px', marginBottom: 10, border: '1.5px solid #EEF0F4' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{item.name}</div>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: C.blue, background: '#EFF4FE', padding: '3px 8px', borderRadius: 20 }}>{item.confidence}%</span>
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
                  {SCHEDULE_INFO[item.schedule] && (
                    <span style={{ fontSize: 10, fontWeight: 700, color: SCHEDULE_INFO[item.schedule].color, background: SCHEDULE_INFO[item.schedule].color + '18', padding: '2px 8px', borderRadius: 20 }}>{SCHEDULE_INFO[item.schedule].label}</span>
                  )}
                  <span style={{ fontSize: 10, fontWeight: 700, color: C.gold, background: '#FEF3E0', padding: '2px 8px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 3 }}>
                    <Icon name="pin" size={10} color={C.gold} /> Rack {item.rack}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 9, fontSize: 11.5, color: C.grey }}>
                  <span>MFR: <b style={{ color: C.ink }}>{item.mfr}</b></span>
                  <span>Pack: <b style={{ color: C.ink }}>{item.pack}</b></span>
                  <span>Qty: <b style={{ color: C.ink }}>{item.qty}</b></span>
                  <span>Rate: <b style={{ color: C.ink }}>₹{item.rate}</b></span>
                  <span>MRP: <b style={{ color: C.ink }}>₹{item.mrp}</b></span>
                  <span>GST: <b style={{ color: C.ink }}>{item.gst}%</b></span>
                </div>
                <div style={{ fontSize: 10.5, color: C.grey, marginTop: 6, borderTop: '1px dashed #EEF0F4', paddingTop: 6 }}>
                  HSN: {item.hsn} · Batch: {item.batch} · Expiry: {item.expiry}
                </div>
              </div>
            ))}
            <button onClick={onConfirm} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 16, padding: '15px', fontSize: 15, fontWeight: 700, cursor: 'pointer', marginTop: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Icon name="check" size={17} color={C.white} /> Stock-ல் சேர்க்கவும்
            </button>
            <div style={{ marginTop: 14, fontSize: 11, color: '#B0B8AE', textAlign: 'center' }}>💡 Demo Simulation — Stage 2-ல் Real AI Reading வேலை செய்யும்</div>
          </div>
        )}
      </div>
    </div>
  );
}

function AddedSuccessScreen({ count, onDone }) {
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, textAlign: 'center' }}>
      <div style={{ width: 90, height: 90, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 22 }}>
        <Icon name="check" size={40} color={C.green} />
      </div>
      <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Super! Stock சேர்த்தாச்சு</div>
      <div style={{ fontSize: 13.5, color: C.grey, marginBottom: 30 }}>{count} Products உங்கள் Stock-ல் Update ஆனது</div>
      <button onClick={onDone} style={{ background: C.blue, color: C.white, border: 'none', borderRadius: 26, padding: '13px 32px', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>முகப்புக்கு செல்</button>
    </div>
  );
}

// ============ BILLING ============
function BillingScreen({ stock, cart, addToCart, updateCartQty, removeFromCart, doctors, selectedDoctor, setSelectedDoctor, customerName, setCustomerName, customerAge, setCustomerAge, cartTotal, finalizeBill, onBack, rxWarning, setRxWarning, confirmRxAndAdd, onOpenPrescriptionBill }) {
  const [search, setSearch] = useState('');
  const filtered = stock.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) && s.qty > 0);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, paddingBottom: cart.length ? 190 : 20 }}>
      <TopBar title="புதிய Bill" onBack={onBack} />
      <div style={{ padding: 16 }}>
        <button onClick={onOpenPrescriptionBill} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: `1.5px solid ${C.orange}44`, background: '#FEF3E0', cursor: 'pointer', marginBottom: 14, textAlign: 'left' }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: C.orange, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="camera" size={17} color={C.white} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>Prescription Photo எடுத்து Bill போடு</div>
            <div style={{ fontSize: 10.5, color: C.grey }}>Doctor Prescription-ல் இருந்து Medicine Add பண்ணுங்க</div>
          </div>
          <Icon name="arrow" size={16} color={C.orange} />
        </button>
        <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
          <input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Customer பெயர் (உதா: ராமு)"
            style={{ flex: 2, boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, fontWeight: 600, color: C.ink }} />
          <input value={customerAge} onChange={e => setCustomerAge(e.target.value.replace(/[^0-9]/g, ''))} placeholder="வயது" inputMode="numeric"
            style={{ flex: 1, boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, fontWeight: 600, color: C.ink }} />
        </div>
        <select value={selectedDoctor} onChange={e => setSelectedDoctor(e.target.value)} style={{ width: '100%', padding: '12px 14px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white, marginBottom: 12, fontWeight: 600, color: C.ink }}>
          {doctors.map(d => <option key={d}>{d}</option>)}
        </select>

        <div style={{ position: 'relative', marginBottom: 12 }}>
          <div style={{ position: 'absolute', left: 14, top: 13 }}><Icon name="search" size={16} color={C.grey} /></div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Medicine பெயர் Type பண்ணுங்க..." style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px 12px 40px', borderRadius: 14, border: `1.5px solid #EEF0F4`, fontSize: 13.5, background: C.white }} />
        </div>

        {filtered.map(item => (
          <div key={item.id} onClick={() => addToCart(item)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.white, borderRadius: 14, padding: '13px 16px', marginBottom: 8, cursor: 'pointer', border: '1.5px solid #EEF0F4' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.name}</div>
                {SCHEDULE_INFO[item.schedule] && (
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: SCHEDULE_INFO[item.schedule].color, background: SCHEDULE_INFO[item.schedule].color + '18', padding: '1px 6px', borderRadius: 20 }}>{item.schedule}</span>
                )}
              </div>
              <div style={{ fontSize: 10.5, color: '#A8AFBB', marginTop: 1, fontStyle: 'italic' }}>{item.composition}</div>
              <div style={{ fontSize: 11, color: C.grey, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>Stock: {item.qty} · ₹{item.mrp}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 2, color: C.gold, fontWeight: 700 }}><Icon name="pin" size={10} color={C.gold} />{item.rack}</span>
              </div>
            </div>
            <div style={{ width: 30, height: 30, borderRadius: 9, background: '#EFF4FE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plus" size={15} color={C.blue} />
            </div>
          </div>
        ))}

        {rxWarning && <PrescriptionModal item={rxWarning} onCancel={() => setRxWarning(null)} onConfirm={confirmRxAndAdd} />}
      </div>

      {cart.length > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: `1.5px solid #EEF0F4`, padding: 16, boxShadow: '0 -8px 24px rgba(0,0,0,0.06)' }}>
          <div style={{ maxHeight: 110, overflowY: 'auto', marginBottom: 10 }}>
            {cart.map(item => (
              <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0' }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>{item.name}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button onClick={() => updateCartQty(item.id, -1)} style={qBtn}>−</button>
                  <span style={{ fontSize: 12, width: 16, textAlign: 'center' }}>{item.saleQty}</span>
                  <button onClick={() => updateCartQty(item.id, 1)} style={qBtn}>+</button>
                  <span style={{ fontSize: 12.5, fontWeight: 700, width: 50, textAlign: 'right' }}>₹{(item.mrp * item.saleQty).toFixed(0)}</span>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 13, color: C.grey, fontWeight: 600 }}>Total</span>
            <span style={{ fontSize: 20, fontWeight: 800, color: C.indigo, fontFamily: "'Baloo 2', sans-serif" }}>₹{cartTotal.toFixed(2)}</span>
          </div>
          <button onClick={finalizeBill} style={{ width: '100%', background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, color: C.indigoDeep, border: 'none', borderRadius: 16, padding: '15px', fontSize: 15, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Icon name="printer" size={17} color={C.indigoDeep} /> Bill Print பண்ணு
          </button>
        </div>
      )}
    </div>
  );
}
const qBtn = { width: 24, height: 24, borderRadius: 7, border: `1px solid #DDE1EA`, background: C.white, cursor: 'pointer', fontSize: 13 };

// ============ PRESCRIPTION CAPTURE (Photo required + Number optional) ============
function PrescriptionModal({ item, onCancel, onConfirm }) {
  const [photoTaken, setPhotoTaken] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [rxNumber, setRxNumber] = useState('');

  const capturePhoto = () => {
    setCapturing(true);
    setTimeout(() => { setCapturing(false); setPhotoTaken(true); }, 1200);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#FDEDEA', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
          <Icon name="alert" size={24} color={C.coral} />
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{SCHEDULE_INFO[item.schedule].label} மருந்து!</div>
        <div style={{ fontSize: 12.5, color: C.grey, lineHeight: 1.6, marginBottom: 4 }}>
          <b style={{ color: C.ink }}>{item.name}</b> — Prescription இருக்கா?
        </div>
        <div style={{ fontSize: 11, color: '#B0B8C4', marginBottom: 16 }}>{SCHEDULE_INFO[item.schedule].desc}</div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Prescription Photo (கட்டாயம்)</div>
        {!photoTaken && !capturing && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <button onClick={capturePhoto} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '16px 10px', borderRadius: 14, border: `2px dashed ${C.blue}55`, background: '#EFF4FE', cursor: 'pointer' }}>
              <Icon name="camera" size={20} color={C.blue} />
              <span style={{ fontSize: 12, fontWeight: 700, color: C.blue }}>Photo எடு</span>
            </button>
            <button onClick={capturePhoto} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '16px 10px', borderRadius: 14, border: `2px dashed ${C.green}55`, background: C.mint, cursor: 'pointer' }}>
              <Icon name="gallery" size={20} color={C.green} />
              <span style={{ fontSize: 12, fontWeight: 700, color: C.green }}>Gallery-ல் இருந்து</span>
            </button>
          </div>
        )}
        {capturing && (
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '14px', borderRadius: 14, background: '#F4F5F8', marginBottom: 14 }}>
            <div style={{ width: 18, height: 18, borderRadius: '50%', border: `2.5px solid ${C.mint}`, borderTopColor: C.blue, animation: 'spin 0.7s linear infinite' }} />
            <span style={{ fontSize: 12.5, color: C.grey }}>Photo Save ஆகுது...</span>
          </div>
        )}
        {photoTaken && (
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 14, background: C.mint, marginBottom: 14 }}>
            <Icon name="check" size={16} color={C.green} />
            <span style={{ fontSize: 12.5, fontWeight: 700, color: C.green }}>Prescription Photo Save ஆனது!</span>
          </div>
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Prescription Number (Optional)</div>
        <input value={rxNumber} onChange={e => setRxNumber(e.target.value)} placeholder="உதா: RX-2026-0451"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 20 }} />

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button
            disabled={!photoTaken}
            onClick={() => onConfirm({ photo: photoTaken, number: rxNumber })}
            style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !photoTaken ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !photoTaken ? 'default' : 'pointer' }}
          >Add பண்ணு</button>
        </div>
        {!photoTaken && <div style={{ fontSize: 10.5, color: '#C3C8D6', marginTop: 8, textAlign: 'center' }}>Photo எடுத்த பிறகுதான் Continue பண்ண முடியும்</div>}
      </div>
    </div>
  );
}

// ============ PRESCRIPTION → BILL (Photo + Manual Medicine Entry + Stock Match) ============
function PrescriptionBillScreen({ stock, onBack, onAddAllToCart }) {
  const [photoTaken, setPhotoTaken] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [medInput, setMedInput] = useState('');
  const [rxItems, setRxItems] = useState([]); // { name, matched: stockItem|null, editedPrice, qty }

  const capturePhoto = () => { setCapturing(true); setTimeout(() => { setCapturing(false); setPhotoTaken(true); }, 1200); };

  const addMedicine = () => {
    if (!medInput.trim()) return;
    const matched = stock.find(s => s.name.toLowerCase().includes(medInput.trim().toLowerCase()));
    setRxItems([...rxItems, { key: Date.now(), name: medInput.trim(), matched: matched || null, editedPrice: matched ? matched.mrp : 0, qty: 1 }]);
    setMedInput('');
  };
  const removeItem = (key) => setRxItems(rxItems.filter(r => r.key !== key));
  const updatePrice = (key, price) => setRxItems(rxItems.map(r => r.key === key ? { ...r, editedPrice: price } : r));
  const updateQty = (key, delta) => setRxItems(rxItems.map(r => r.key === key ? { ...r, qty: Math.max(1, r.qty + delta) } : r));

  const total = rxItems.reduce((s, r) => s + r.editedPrice * r.qty, 0);
  const availableCount = rxItems.filter(r => r.matched).length;
  const unavailableCount = rxItems.filter(r => !r.matched).length;

  const handleAddAll = () => {
    const cartItems = rxItems.filter(r => r.matched).map(r => ({ ...r.matched, mrp: r.editedPrice, saleQty: r.qty, rxConfirmed: true, rxPhoto: photoTaken }));
    onAddAllToCart(cartItems);
  };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, paddingBottom: rxItems.length ? 100 : 20 }}>
      <TopBar title="Prescription Bill" onBack={onBack} />
      <div style={{ padding: 16 }}>

        {!photoTaken && !capturing && (
          <div onClick={capturePhoto} style={{ border: `2.5px dashed ${C.orange}55`, borderRadius: 18, padding: '36px 20px', textAlign: 'center', cursor: 'pointer', background: '#FEF3E0', marginBottom: 18 }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: C.white, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', boxShadow: '0 6px 16px rgba(238,125,31,0.2)' }}>
              <Icon name="camera" size={26} color={C.orange} />
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: C.ink, marginBottom: 4 }}>Doctor Prescription Photo எடுங்க</div>
            <div style={{ fontSize: 11.5, color: C.grey }}>Reference-க்காக Save ஆகும்</div>
          </div>
        )}
        {capturing && (
          <div style={{ background: C.white, borderRadius: 18, padding: '30px 20px', textAlign: 'center', marginBottom: 18 }}>
            <div style={{ width: 40, height: 40, borderRadius: '50%', border: `3px solid #FEF3E0`, borderTopColor: C.orange, margin: '0 auto 12px', animation: 'spin 0.8s linear infinite' }} />
            <div style={{ fontSize: 12.5, color: C.grey }}>Photo Save ஆகுது...</div>
          </div>
        )}
        {photoTaken && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 14, background: C.mint, marginBottom: 18 }}>
            <Icon name="check" size={16} color={C.green} />
            <span style={{ fontSize: 12.5, fontWeight: 700, color: C.green }}>Prescription Photo Save ஆனது</span>
          </div>
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Medicine பெயர்களை Type பண்ணுங்க</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <input value={medInput} onChange={e => setMedInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMedicine()}
            placeholder="உதா: Paracetamol"
            style={{ flex: 1, boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, background: C.white }} />
          <button onClick={addMedicine} style={{ width: 44, borderRadius: 12, border: 'none', background: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="plus" size={18} color={C.white} />
          </button>
        </div>

        {rxItems.length > 0 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: C.green, background: C.mint, padding: '4px 10px', borderRadius: 20 }}>✓ {availableCount} Stock-ல் உண்டு</span>
            {unavailableCount > 0 && <span style={{ fontSize: 10.5, fontWeight: 700, color: C.coral, background: '#FDEDEA', padding: '4px 10px', borderRadius: 20 }}>✕ {unavailableCount} இல்லை</span>}
          </div>
        )}

        {rxItems.map(r => (
          <div key={r.key} style={{ background: C.white, borderRadius: 14, padding: '13px 14px', marginBottom: 9, border: `1.5px solid ${r.matched ? '#EEF0F4' : C.coral + '44'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{r.matched ? r.matched.name : r.name}</div>
                {r.matched ? (
                  <div style={{ fontSize: 10.5, color: C.grey, marginTop: 2 }}>Stock: {r.matched.qty} · {r.matched.composition}</div>
                ) : (
                  <div style={{ fontSize: 10.5, color: C.coral, marginTop: 2, fontWeight: 600 }}>Stock-ல் இல்லை — Available இல்லை</div>
                )}
              </div>
              <button onClick={() => removeItem(r.key)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={14} color="#C3C8D6" /></button>
            </div>

            {r.matched && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button onClick={() => updateQty(r.key, -1)} style={qBtn}>−</button>
                  <span style={{ fontSize: 12, width: 16, textAlign: 'center' }}>{r.qty}</span>
                  <button onClick={() => updateQty(r.key, 1)} style={qBtn}>+</button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
                  <span style={{ fontSize: 12, color: C.grey }}>₹</span>
                  <input type="number" value={r.editedPrice} onChange={e => updatePrice(r.key, Number(e.target.value))}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', borderRadius: 8, border: `1.5px solid #EEF0F4`, fontSize: 12.5, fontWeight: 700 }} />
                </div>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: C.indigo, width: 55, textAlign: 'right' }}>₹{(r.editedPrice * r.qty).toFixed(0)}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {rxItems.length > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: `1.5px solid #EEF0F4`, padding: 16, boxShadow: '0 -8px 24px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 13, color: C.grey, fontWeight: 600 }}>Total ({availableCount} Available)</span>
            <span style={{ fontSize: 18, fontWeight: 800, color: C.indigo, fontFamily: "'Baloo 2', sans-serif" }}>₹{total.toFixed(2)}</span>
          </div>
          <button disabled={availableCount === 0} onClick={handleAddAll} style={{ width: '100%', background: availableCount === 0 ? '#C3C8D6' : C.blue, color: C.white, border: 'none', borderRadius: 14, padding: '14px', fontSize: 14, fontWeight: 700, cursor: availableCount === 0 ? 'default' : 'pointer' }}>
            Available Items-ஐ Bill-ல் சேர்க்கவும்
          </button>
        </div>
      )}
    </div>
  );
}

// ============ STOCK — AI Category Grouping + Reorder Selection ============
function StockScreen({ stock, setStock, onBack, reorderList, addToReorder, removeFromReorder, updateReorder, suppliers, setSuppliers, customers, setCustomers }) {
  const [openCategory, setOpenCategory] = useState(null);
  const [showReorderCart, setShowReorderCart] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showExcelUpload, setShowExcelUpload] = useState(false);
  const [showManagePeople, setShowManagePeople] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const categories = [...new Set(stock.map(s => s.category))];

  const addProduct = (product) => { setStock([...stock, { ...product, id: stock.length + 1 }]); setShowAddProduct(false); };
  const updateQty = (id, newQty) => { setStock(stock.map(s => s.id === id ? { ...s, qty: newQty } : s)); setEditItem(null); };

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream, paddingBottom: reorderList.length ? 90 : 20 }}>
      <TopBar title="Stock" onBack={onBack} />
      <div style={{ padding: 16 }}>

        {/* Action row: Add Product / Excel Upload / Manage People */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
          <button onClick={() => setShowAddProduct(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: 'none', background: C.blue, color: C.white, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="plus" size={14} color={C.white} /> புதிய Product
          </button>
          <button onClick={() => setShowExcelUpload(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px solid ${C.green}44`, background: C.mint, color: C.green, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="upload" size={14} color={C.green} /> Excel Upload
          </button>
        </div>
        <button onClick={() => setShowManagePeople(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px', borderRadius: 12, border: `1.5px solid ${C.indigo}33`, background: C.lavender, color: C.indigo, fontSize: 12, fontWeight: 700, cursor: 'pointer', marginBottom: 14 }}>
          <Icon name="handshake" size={14} color={C.indigo} /> Supplier / Customer சேர்க்க
        </button>

        <div style={{ background: C.lavender, borderRadius: 14, padding: '11px 14px', marginBottom: 14, fontSize: 11.5, color: '#4A4560' }}>
          🤖 AI Category-வாரியாக பிரிக்கப்பட்டுள்ளது — Category Click பண்ணா Products வரும்
        </div>

        {categories.map(cat => {
          const items = stock.filter(s => s.category === cat);
          const lowCount = items.filter(s => s.qty < 100).length;
          const isOpen = openCategory === cat;
          return (
            <div key={cat} style={{ marginBottom: 10 }}>
              <button onClick={() => setOpenCategory(isOpen ? null : cat)} style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '13px 16px',
                borderRadius: 14, border: `1.5px solid ${isOpen ? CATEGORY_COLORS[cat] : '#EEF0F4'}`,
                background: isOpen ? CATEGORY_COLORS[cat] + '12' : C.white, cursor: 'pointer',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: CATEGORY_COLORS[cat] }} />
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{cat}</span>
                  <span style={{ fontSize: 10.5, color: C.grey }}>({items.length})</span>
                  {lowCount > 0 && <span style={{ fontSize: 9.5, fontWeight: 700, color: C.coral, background: '#FDEDEA', padding: '2px 7px', borderRadius: 20 }}>{lowCount} Low</span>}
                </div>
                <Icon name="arrow" size={15} color={isOpen ? CATEGORY_COLORS[cat] : '#C3C8D6'} />
              </button>

              {isOpen && (
                <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {items.map(item => {
                    const days = Math.round((new Date(item.expiry) - new Date()) / 86400000);
                    const low = item.qty < 100;
                    const inReorder = reorderList.find(r => r.productId === item.id);
                    return (
                      <div key={item.id} style={{ background: C.white, borderRadius: 14, padding: '12px 14px', border: `1.5px solid ${low ? C.coral + '44' : '#EEF0F4'}`, marginLeft: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <div style={{ fontSize: 13, fontWeight: 700 }}>{item.name}</div>
                            {SCHEDULE_INFO[item.schedule] && (
                              <span style={{ fontSize: 9, fontWeight: 700, color: SCHEDULE_INFO[item.schedule].color, background: SCHEDULE_INFO[item.schedule].color + '18', padding: '1px 6px', borderRadius: 20 }}>{item.schedule}</span>
                            )}
                            <span style={{ fontSize: 9, fontWeight: 700, color: C.gold, background: '#FEF3E0', padding: '1px 6px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 2 }}>
                              <Icon name="pin" size={9} color={C.gold} />{item.rack}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: low ? C.coral : C.ink }}>{item.qty} units</div>
                            <button onClick={() => setEditItem(item)} style={{ width: 24, height: 24, borderRadius: 7, border: 'none', background: '#EFF4FE', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                              <Icon name="edit" size={12} color={C.blue} />
                            </button>
                          </div>
                        </div>
                        <div style={{ fontSize: 10, color: '#A8AFBB', marginTop: 3, fontStyle: 'italic' }}>{item.composition}</div>
                        <div style={{ fontSize: 10.5, color: days < 150 ? C.coral : C.grey, marginTop: 3 }}>MFR: {item.mfr} · Batch: {item.batch} · Expiry: {item.expiry} {days < 150 && '⚠️'}</div>
                        {low && (
                          <button onClick={() => inReorder ? removeFromReorder(item.id) : addToReorder(item)} style={{
                            marginTop: 8, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px', borderRadius: 10,
                            border: 'none', background: inReorder ? C.mint : '#FEF3E0', color: inReorder ? C.green : C.orange, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                          }}>
                            {inReorder ? <><Icon name="check" size={13} color={C.green} /> Reorder List-ல் சேர்த்தாச்சு</> : <><Icon name="plus" size={13} color={C.orange} /> Reorder List-ல் சேர்</>}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {reorderList.length > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: C.white, borderTop: `1.5px solid #EEF0F4`, padding: 14, boxShadow: '0 -8px 24px rgba(0,0,0,0.06)' }}>
          <button onClick={() => setShowReorderCart(true)} style={{ width: '100%', background: C.orange, color: C.white, border: 'none', borderRadius: 14, padding: '13px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Icon name="box" size={16} color={C.white} /> Reorder List பாருங்க ({reorderList.length} Products)
          </button>
        </div>
      )}

      {showReorderCart && <ReorderCartModal reorderList={reorderList} updateReorder={updateReorder} removeFromReorder={removeFromReorder} onClose={() => setShowReorderCart(false)} />}
      {showAddProduct && <AddProductModal onAdd={addProduct} onClose={() => setShowAddProduct(false)} />}
      {showExcelUpload && <ExcelUploadModal onClose={() => setShowExcelUpload(false)} onImport={(items) => { setStock([...stock, ...items.map((it, i) => ({ ...it, id: stock.length + i + 1 }))]); setShowExcelUpload(false); }} />}
      {showManagePeople && <ManagePeopleModal suppliers={suppliers} setSuppliers={setSuppliers} customers={customers} setCustomers={setCustomers} onClose={() => setShowManagePeople(false)} />}
      {editItem && <EditQtyModal item={editItem} onSave={(newQty) => updateQty(editItem.id, newQty)} onClose={() => setEditItem(null)} />}
    </div>
  );
}

function EditQtyModal({ item, onSave, onClose }) {
  const [qty, setQty] = useState(item.qty);
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 320, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{item.name}</div>
        <div style={{ fontSize: 11.5, color: C.grey, marginBottom: 16 }}>Quantity Edit பண்ணுங்க</div>
        <input type="number" value={qty} onChange={e => setQty(Number(e.target.value))} autoFocus
          style={{ width: '100%', boxSizing: 'border-box', padding: '13px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 18, fontWeight: 700, textAlign: 'center', marginBottom: 18 }} />
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button onClick={() => onSave(qty)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Save பண்ணு</button>
        </div>
      </div>
    </div>
  );
}

function AddProductModal({ onAdd, onClose }) {
  const [form, setForm] = useState({ name: '', category: 'Other', composition: '', mfr: '', batch: '', hsn: '', pack: '', qty: '', mrp: '', rate: '', gst: '5', expiry: '', schedule: 'None', rack: '' });
  const set = (k, v) => setForm({ ...form, [k]: v });
  const valid = form.name && form.qty && form.mrp && form.rate;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>புதிய Product சேர்</div>

        <FieldInput label="Product Name *" value={form.name} onChange={v => set('name', v)} placeholder="உதா: Dolo 650" />
        <FieldInput label="Composition" value={form.composition} onChange={v => set('composition', v)} placeholder="உதா: Paracetamol (650mg)" />

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Category</div>
        <select value={form.category} onChange={e => set('category', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 12, background: C.white }}>
          {ALL_CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>

        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="MFR" value={form.mfr} onChange={v => set('mfr', v)} placeholder="CIP" flex />
          <FieldInput label="Batch" value={form.batch} onChange={v => set('batch', v)} placeholder="PCM01" flex />
          <FieldInput label="Rack" value={form.rack} onChange={v => set('rack', v)} placeholder="A1" flex />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Pack" value={form.pack} onChange={v => set('pack', v)} placeholder="10S" flex />
          <FieldInput label="HSN Code" value={form.hsn} onChange={v => set('hsn', v)} placeholder="30049099" flex />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Quantity *" value={form.qty} onChange={v => set('qty', v.replace(/[^0-9]/g, ''))} placeholder="100" flex numeric />
          <FieldInput label="GST %" value={form.gst} onChange={v => set('gst', v.replace(/[^0-9]/g, ''))} placeholder="5" flex numeric />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <FieldInput label="Rate (Purchase) *" value={form.rate} onChange={v => set('rate', v)} placeholder="10.00" flex numeric />
          <FieldInput label="MRP *" value={form.mrp} onChange={v => set('mrp', v)} placeholder="15.00" flex numeric />
        </div>

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Expiry Date</div>
        <input type="date" value={form.expiry} onChange={e => set('expiry', e.target.value)} style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, marginBottom: 12 }} />

        <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Schedule Type</div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 20 }}>
          {['None', 'H', 'H1', 'X'].map(s => (
            <button key={s} onClick={() => set('schedule', s)} style={{ flex: 1, padding: '9px', borderRadius: 9, border: `1.5px solid ${form.schedule === s ? C.blue : '#EEF0F4'}`, background: form.schedule === s ? '#EFF4FE' : C.white, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', color: form.schedule === s ? C.blue : C.grey }}>{s}</button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '13px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button disabled={!valid} onClick={() => onAdd({ ...form, qty: Number(form.qty), mrp: Number(form.mrp), rate: Number(form.rate), gst: Number(form.gst), catalogue: false })}
            style={{ flex: 1, padding: '13px', borderRadius: 12, border: 'none', background: !valid ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !valid ? 'default' : 'pointer' }}>
            Product சேர்க்கவும்
          </button>
        </div>
      </div>
    </div>
  );
}

function FieldInput({ label, value, onChange, placeholder, flex, numeric }) {
  return (
    <div style={{ flex: flex ? 1 : undefined, marginBottom: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.grey, marginBottom: 6 }}>{label}</div>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} inputMode={numeric ? 'decimal' : 'text'}
        style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
    </div>
  );
}

function ExcelUploadModal({ onClose, onImport }) {
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);

  const handleUpload = () => {
    setUploading(true);
    setTimeout(() => {
      setUploading(false);
      setUploaded(true);
    }, 1600);
  };
  const finish = () => {
    // Demo: simulate 3 rows parsed from an uploaded Excel sheet
    onImport([
      { name: 'Crocin Advance 500mg', category: 'Fever & Pain', composition: 'Paracetamol (500mg)', mfr: 'GSK', batch: 'CRC0091', hsn: '30049099', pack: '15S', qty: 200, mrp: 30, rate: 22, gst: 5, expiry: '2027-12-01', schedule: 'None', rack: 'A1', catalogue: false },
      { name: 'Sinarest Tablet', category: 'General Health', composition: 'Paracetamol + Phenylephrine + Chlorpheniramine', mfr: 'CENTAUR', batch: 'SNR0221', hsn: '30049099', pack: '10S', qty: 150, mrp: 25, rate: 19, gst: 5, expiry: '2027-06-01', schedule: 'None', rack: 'A2', catalogue: false },
      { name: 'Zerodol-SP Tablet', category: 'Fever & Pain', composition: 'Aceclofenac + Paracetamol + Serratiopeptidase', mfr: 'IPCA', batch: 'ZRD0451', hsn: '30049099', pack: '10S', qty: 80, mrp: 95, rate: 76, gst: 12, expiry: '2027-09-01', schedule: 'H', rack: 'B1', catalogue: false },
    ]);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Excel Sheet Upload</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 18 }}>உங்க Product List Excel File-ஐ Upload பண்ணுங்க — எல்லா Products-உம் ஒரே நேரத்தில் சேரும்</div>

        {!uploading && !uploaded && (
          <div onClick={handleUpload} style={{ border: `2px dashed ${C.green}55`, borderRadius: 16, padding: '30px 20px', textAlign: 'center', cursor: 'pointer', background: C.mint, marginBottom: 16 }}>
            <Icon name="upload" size={28} color={C.green} />
            <div style={{ fontSize: 13, fontWeight: 700, color: C.ink, marginTop: 10 }}>Excel File Select பண்ணுங்க</div>
            <div style={{ fontSize: 10.5, color: C.grey, marginTop: 4 }}>.xlsx அல்லது .csv Format</div>
          </div>
        )}
        {uploading && (
          <div style={{ textAlign: 'center', padding: '24px 0', marginBottom: 16 }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', border: `3px solid ${C.mint}`, borderTopColor: C.green, margin: '0 auto 12px', animation: 'spin 0.8s linear infinite' }} />
            <div style={{ fontSize: 12.5, color: C.grey }}>Products படிக்கிறோம்...</div>
          </div>
        )}
        {uploaded && (
          <div style={{ background: C.mint, borderRadius: 14, padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Icon name="check" size={15} color={C.green} />
              <span style={{ fontSize: 12.5, fontWeight: 700, color: C.green }}>3 Products கிடைச்சது!</span>
            </div>
            <div style={{ fontSize: 11, color: '#4A5A52' }}>Crocin Advance, Sinarest Tablet, Zerodol-SP</div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          {uploaded && (
            <button onClick={finish} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: C.green, color: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Stock-ல் சேர்க்கவும்</button>
          )}
        </div>
        <div style={{ fontSize: 10.5, color: '#B0B8C4', marginTop: 12, textAlign: 'center' }}>💡 Demo — Real App-ல் Excel Column Headers Auto-Match ஆகும்</div>
      </div>
    </div>
  );
}

function ManagePeopleModal({ suppliers, setSuppliers, customers, setCustomers, onClose }) {
  const [tab, setTab] = useState('supplier');
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({ name: '', gstin: '', address: '', phone: '', age: '' });

  const addSupplier = () => { setSuppliers([...suppliers, { id: suppliers.length + 1, name: form.name, gstin: form.gstin, address: form.address, phone: form.phone }]); setForm({ name: '', gstin: '', address: '', phone: '', age: '' }); setShowAddForm(false); };
  const addCustomer = () => { setCustomers([...customers, { id: customers.length + 1, name: form.name, age: form.age, phone: form.phone }]); setForm({ name: '', gstin: '', address: '', phone: '', age: '' }); setShowAddForm(false); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Supplier / Customer</div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button onClick={() => { setTab('supplier'); setShowAddForm(false); }} style={{ flex: 1, padding: '10px', borderRadius: 12, border: `1.5px solid ${tab === 'supplier' ? C.indigo : '#EEF0F4'}`, background: tab === 'supplier' ? C.lavender : C.white, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: tab === 'supplier' ? C.indigo : C.grey }}>Suppliers</button>
          <button onClick={() => { setTab('customer'); setShowAddForm(false); }} style={{ flex: 1, padding: '10px', borderRadius: 12, border: `1.5px solid ${tab === 'customer' ? C.indigo : '#EEF0F4'}`, background: tab === 'customer' ? C.lavender : C.white, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', color: tab === 'customer' ? C.indigo : C.grey }}>Customers</button>
        </div>

        {!showAddForm && (
          <>
            {tab === 'supplier' && suppliers.map(s => (
              <div key={s.id} style={{ background: '#F7F7F9', borderRadius: 12, padding: '11px 14px', marginBottom: 8 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{s.name}</div>
                <div style={{ fontSize: 10.5, color: C.grey, marginTop: 2 }}>GSTIN: {s.gstin} · {s.phone}</div>
              </div>
            ))}
            {tab === 'customer' && customers.map(c => (
              <div key={c.id} style={{ background: '#F7F7F9', borderRadius: 12, padding: '11px 14px', marginBottom: 8 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{c.name} {c.age && `(${c.age})`}</div>
                <div style={{ fontSize: 10.5, color: C.grey, marginTop: 2 }}>{c.phone}</div>
              </div>
            ))}
            <button onClick={() => setShowAddForm(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '12px', borderRadius: 12, border: `1.5px dashed ${C.blue}55`, background: '#EFF4FE', color: C.blue, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', marginTop: 10 }}>
              <Icon name="plus" size={14} color={C.blue} /> புதிய {tab === 'supplier' ? 'Supplier' : 'Customer'} சேர்
            </button>
          </>
        )}

        {showAddForm && (
          <>
            <FieldInput label="பெயர்" value={form.name} onChange={v => setForm({ ...form, name: v })} placeholder="பெயர்" />
            {tab === 'supplier' ? (
              <>
                <FieldInput label="GSTIN" value={form.gstin} onChange={v => setForm({ ...form, gstin: v })} placeholder="33ABCDE1234F1Z5" />
                <FieldInput label="Address" value={form.address} onChange={v => setForm({ ...form, address: v })} placeholder="ஊர்" />
              </>
            ) : (
              <FieldInput label="வயது" value={form.age} onChange={v => setForm({ ...form, age: v.replace(/[^0-9]/g, '') })} placeholder="வயது" />
            )}
            <FieldInput label="Phone" value={form.phone} onChange={v => setForm({ ...form, phone: v.replace(/[^0-9]/g, '') })} placeholder="9876543210" />
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button onClick={() => setShowAddForm(false)} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
              <button disabled={!form.name} onClick={tab === 'supplier' ? addSupplier : addCustomer} style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !form.name ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: !form.name ? 'default' : 'pointer' }}>சேர்க்கவும்</button>
            </div>
          </>
        )}

        {!showAddForm && <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '16px 0 4px', cursor: 'pointer' }}>மூடு</button>}
      </div>
    </div>
  );
}

function ReorderCartModal({ reorderList, updateReorder, removeFromReorder, onClose }) {
  const [saved, setSaved] = useState(false);
  const suppliers = ['AGS Pharmaceuticals', 'MedPlus Distributors', 'Sri Balaji Agencies', 'வேறு Supplier'];

  const handleSave = () => { setSaved(true); setTimeout(() => { setSaved(false); onClose(); }, 1300); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Order List — Reorder Plan</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 18 }}>Quantity, Supplier, Reminder Date Set பண்ணுங்க</div>

        {!saved ? (
          <>
            {reorderList.map(r => (
              <div key={r.productId} style={{ background: '#F7F7F9', borderRadius: 14, padding: 14, marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{r.name}</div>
                  <button onClick={() => removeFromReorder(r.productId)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><Icon name="x" size={14} color="#C3C8D6" /></button>
                </div>
                <div style={{ fontSize: 10.5, color: C.grey, marginBottom: 8 }}>தற்போதைய Stock: {r.currentQty} units</div>

                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Order Quantity</div>
                    <input type="number" value={r.orderQty} onChange={e => updateReorder(r.productId, { orderQty: Number(e.target.value) })}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Reminder Date</div>
                    <input type="date" value={r.reminderDate} onChange={e => updateReorder(r.productId, { reminderDate: e.target.value })}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5 }} />
                  </div>
                </div>

                <div style={{ fontSize: 10, fontWeight: 700, color: C.grey, marginBottom: 4 }}>Supplier</div>
                <select value={r.supplier} onChange={e => updateReorder(r.productId, { supplier: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 10, border: `1.5px solid #EEF0F4`, fontSize: 12.5, background: C.white }}>
                  <option value="">Select பண்ணுங்க</option>
                  {suppliers.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            ))}
            <button onClick={handleSave} style={{ width: '100%', background: C.orange, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 6 }}>
              Order Plan Save + Reminder Set
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.mint, borderRadius: 16, padding: 18 }}>
            <Icon name="check" size={18} color={C.green} /><span style={{ fontWeight: 700, color: C.green, fontSize: 14 }}>Reminder Set ஆனது!</span>
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 4px', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

// ============ REPORTS + PROFIT/LOSS DASHBOARD (with expenses) ============
function ReportsScreen({ bills, stock, expenses, setExpenses, manualSales, addManualSale, removeManualSale, onBack, onOpenA4 }) {
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showSalesForm, setShowSalesForm] = useState(false);

  const billSales = bills.reduce((s, b) => s + b.total, 0);
  const manualSalesTotal = manualSales.reduce((s, m) => s + m.amount, 0);
  const totalSales = billSales + manualSalesTotal;
  const stockValue = stock.reduce((s, x) => s + x.qty * x.rate, 0);

  const billCogs = bills.reduce((sum, b) => sum + b.items.reduce((s, it) => {
    const stockItem = stock.find(x => x.id === it.id);
    return s + (stockItem ? stockItem.rate * it.saleQty : it.mrp * 0.75 * it.saleQty);
  }, 0), 0);
  const manualCogs = manualSalesTotal * 0.75; // estimated cost ratio for manually entered sales
  const cogs = billCogs + manualCogs;
  const grossProfit = totalSales - cogs;

  // Normalize all expenses to "today's share"
  const dailyExpenseTotal = expenses.reduce((s, e) => s + (e.freq === 'monthly' ? e.amount / 30 : e.amount), 0);
  const monthlyExpenseTotal = expenses.reduce((s, e) => s + (e.freq === 'monthly' ? e.amount : e.amount * 30), 0);
  const netProfit = grossProfit - dailyExpenseTotal;
  const netMarginPct = totalSales > 0 ? (netProfit / totalSales * 100) : 0;
  const expiringValue = stock.filter(s => (new Date(s.expiry) - new Date()) / 86400000 < 150).reduce((s, x) => s + x.qty * x.rate, 0);

  // Mock 7-day trend for visual "ups & downs" — anchored to today's real net profit
  const trend = [62, 74, 55, 88, 70, 95, Math.max(20, Math.round(netProfit))];
  const trendMax = Math.max(...trend, 1);

  const addExpense = (exp) => { setExpenses([...expenses, { ...exp, id: expenses.length + 1 }]); setShowExpenseForm(false); };
  const removeExpense = (id) => setExpenses(expenses.filter(e => e.id !== id));

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Reports & Profit/Loss" onBack={onBack} right={
        <button onClick={() => setShowShare(true)} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: C.lavender, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <Icon name="share" size={16} color={C.indigo} />
        </button>
      } />
      <div style={{ padding: 16 }}>

        {/* Net Profit hero card with mini trend */}
        <div style={{ background: `linear-gradient(135deg, ${C.indigo}, ${C.indigoDeep})`, borderRadius: 20, padding: 20, marginBottom: 14, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -20, right: -20, width: 90, height: 90, borderRadius: '50%', background: 'rgba(240,166,35,0.15)' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Icon name="trend" size={16} color={C.gold} />
                <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.8)', fontWeight: 600 }}>நிகர லாபம் (Net Profit)</span>
              </div>
              <div style={{ fontSize: 30, fontWeight: 800, color: netProfit >= 0 ? C.white : '#FF9B8F', fontFamily: "'Baloo 2', sans-serif" }}>
                {netProfit >= 0 ? '₹' : '-₹'}{Math.abs(netProfit).toFixed(0)}
              </div>
              <div style={{ fontSize: 12, color: C.gold, fontWeight: 700, marginTop: 2 }}>{netMarginPct.toFixed(1)}% Net Margin</div>
            </div>
            {/* Mini 7-bar trend */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 50 }}>
              {trend.map((v, i) => (
                <div key={i} style={{
                  width: 7, height: Math.max(6, (v / trendMax) * 50), borderRadius: 3,
                  background: i === trend.length - 1 ? C.gold : 'rgba(255,255,255,0.35)',
                }} />
              ))}
            </div>
          </div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 10, position: 'relative' }}>கடந்த 7 நாட்கள் Trend · இன்று Highlight</div>
        </div>

        {/* Sales - Expense - Profit breakdown */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 10 }}>
          <StatBox label={`மொத்த Sales${manualSalesTotal > 0 ? ' (+Manual)' : ''}`} value={`₹${totalSales.toFixed(0)}`} accent={C.blue} icon="trend" />
          <StatBox label="Purchase Cost" value={`₹${cogs.toFixed(0)}`} accent={C.orange} icon="box" />
          <StatBox label="இன்று Expense" value={`₹${dailyExpenseTotal.toFixed(0)}`} accent={C.coral} icon="money" />
          <StatBox label="Stock Value" value={`₹${stockValue.toFixed(0)}`} accent={C.green} icon="box" />
        </div>

        {/* Monthly overview strip */}
        <div style={{ background: C.white, borderRadius: 16, border: '1.5px solid #EEF0F4', padding: '14px 16px', marginBottom: 14 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>மாத மதிப்பீடு (Monthly Estimate)</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 0' }}>
            <span style={{ color: C.grey }}>Sales × 30</span><span style={{ fontWeight: 700 }}>₹{(totalSales * 30).toFixed(0)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 0' }}>
            <span style={{ color: C.grey }}>மொத்த Monthly Expense</span><span style={{ fontWeight: 700, color: C.coral }}>₹{monthlyExpenseTotal.toFixed(0)}</span>
          </div>
          <div style={{ height: 1, background: '#EEF0F4', margin: '6px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
            <span style={{ fontWeight: 700 }}>மதிப்பீடு நிகர லாபம்/மாதம்</span>
            <span style={{ fontWeight: 800, color: C.green }}>₹{((totalSales * 30) - cogs * 30 - monthlyExpenseTotal).toFixed(0)}</span>
          </div>
        </div>

        {/* Expenses list */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: C.grey }}>Expenses</div>
          <button onClick={() => setShowExpenseForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#EFF4FE', border: 'none', borderRadius: 20, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, color: C.blue, cursor: 'pointer' }}>
            <Icon name="plus" size={12} color={C.blue} /> Expense சேர்
          </button>
        </div>
        {expenses.map(e => (
          <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.white, borderRadius: 12, padding: '11px 14px', marginBottom: 7, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: '#FEF3E0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={e.icon} size={14} color={C.orange} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{e.type}</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>{e.freq === 'monthly' ? 'மாதம்' : 'தினமும்'}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.coral }}>₹{e.amount}</div>
              <button onClick={() => removeExpense(e.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={13} color="#C3C8D6" /></button>
            </div>
          </div>
        ))}

        {/* Manual Sales Entry */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: C.grey }}>Manual Sales Entry</div>
          <button onClick={() => setShowSalesForm(true)} style={{ display: 'flex', alignItems: 'center', gap: 5, background: C.mint, border: 'none', borderRadius: 20, padding: '5px 12px', fontSize: 11.5, fontWeight: 700, color: C.green, cursor: 'pointer' }}>
            <Icon name="plus" size={12} color={C.green} /> Sales சேர்
          </button>
        </div>
        {manualSales.length === 0 && (
          <div style={{ fontSize: 11.5, color: '#B0B8C4', textAlign: 'center', padding: '10px 0 16px' }}>Bill போடாம நேரடியா Sales Amount பதிவிட "Sales சேர்" Click பண்ணுங்க</div>
        )}
        {manualSales.map(m => (
          <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.white, borderRadius: 12, padding: '11px 14px', marginBottom: 7, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 30, height: 30, borderRadius: 9, background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="calendar" size={14} color={C.green} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{m.date}</div>
                {m.note && <div style={{ fontSize: 10.5, color: C.grey }}>{m.note}</div>}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.green }}>₹{m.amount}</div>
              <button onClick={() => removeManualSale(m.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><Icon name="x" size={13} color="#C3C8D6" /></button>
            </div>
          </div>
        ))}

        <button onClick={onOpenA4} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.white, border: `1.5px solid ${C.indigo}33`, borderRadius: 14, padding: '13px', fontSize: 13.5, fontWeight: 700, color: C.indigo, cursor: 'pointer', margin: '18px 0' }}>
          <Icon name="printer" size={16} color={C.indigo} /> A4 Report Print பண்ணு
        </button>

        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.grey, marginBottom: 10 }}>சமீபத்திய Bills</div>
        {bills.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '30px 0' }}>இன்னும் Bills இல்லை</div>}
        {bills.map(b => (
          <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', background: C.white, borderRadius: 12, padding: '12px 16px', marginBottom: 8, border: '1.5px solid #EEF0F4' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{b.id}{b.customerName ? ` · ${b.customerName}` : ''}</div>
              <div style={{ fontSize: 11, color: C.grey }}>{b.doctor} · {b.time}</div>
            </div>
            <div style={{ fontSize: 14, fontWeight: 800, color: C.indigo }}>₹{b.total.toFixed(2)}</div>
          </div>
        ))}
      </div>

      {showExpenseForm && <ExpenseFormModal onAdd={addExpense} onClose={() => setShowExpenseForm(false)} />}
      {showSalesForm && <SalesEntryModal onAdd={(e) => { addManualSale(e); setShowSalesForm(false); }} onClose={() => setShowSalesForm(false)} />}
      {showShare && <ShareReportModal onClose={() => setShowShare(false)} netProfit={netProfit} totalSales={totalSales} />}
    </div>
  );
}

function StatBox({ label, value, accent, icon }) {
  return (
    <div style={{ background: C.white, borderRadius: 14, padding: '13px 14px', border: '1.5px solid #EEF0F4', borderLeft: `3px solid ${accent}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
        {icon && <Icon name={icon} size={11} color={accent} />}
        <div style={{ fontSize: 10.5, color: C.grey, fontWeight: 600 }}>{label}</div>
      </div>
      <div style={{ fontSize: 17, fontWeight: 800, color: C.ink, fontFamily: "'Baloo 2', sans-serif" }}>{value}</div>
    </div>
  );
}

function SalesEntryModal({ onAdd, onClose }) {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Manual Sales பதிவு</div>
        <div style={{ fontSize: 12, color: C.grey, marginBottom: 18 }}>Bill போடாம மொத்த Sales Amount பதிவு பண்ணுங்க</div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தேதி</div>
        <input type="date" value={date} onChange={e => setDate(e.target.value)}
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>மொத்த Sales Amount (₹)</div>
        <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" inputMode="numeric"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>குறிப்பு (Optional)</div>
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="உதா: மதியம் Cash Sales"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 20 }} />

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button
            disabled={!amount}
            onClick={() => onAdd({ date: new Date(date).toLocaleDateString('ta-IN'), amount: Number(amount), note })}
            style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: !amount ? '#C3C8D6' : C.green, color: C.white, fontSize: 13, fontWeight: 700, cursor: !amount ? 'default' : 'pointer' }}
          >பதிவு செய்</button>
        </div>
      </div>
    </div>
  );
}

function ExpenseFormModal({ onAdd, onClose }) {
  const [type, setType] = useState('');
  const [amount, setAmount] = useState('');
  const [freq, setFreq] = useState('monthly');
  const presets = ['கடை வாடகை', 'சம்பளம் (Staff)', 'மின்சாரம்', 'Transport', 'இதர செலவுகள்'];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 360, width: '100%' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 16 }}>புதிய Expense சேர்</div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>வகை (Type)</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {presets.map(p => (
            <button key={p} onClick={() => setType(p)} style={{ fontSize: 11, padding: '6px 10px', borderRadius: 20, border: `1.5px solid ${type === p ? C.blue : '#EEF0F4'}`, background: type === p ? '#EFF4FE' : C.white, color: type === p ? C.blue : C.grey, cursor: 'pointer', fontWeight: 600 }}>{p}</button>
          ))}
        </div>
        <input value={type} onChange={e => setType(e.target.value)} placeholder="அல்லது Type செய்யவும்"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தொகை (₹)</div>
        <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" inputMode="numeric"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>எப்போதும்</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <button onClick={() => setFreq('daily')} style={{ flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${freq === 'daily' ? C.blue : '#EEF0F4'}`, background: freq === 'daily' ? '#EFF4FE' : C.white, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', color: freq === 'daily' ? C.blue : C.grey }}>தினமும்</button>
          <button onClick={() => setFreq('monthly')} style={{ flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${freq === 'monthly' ? C.blue : '#EEF0F4'}`, background: freq === 'monthly' ? '#EFF4FE' : C.white, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', color: freq === 'monthly' ? C.blue : C.grey }}>மாதம்</button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: 12, border: `1.5px solid #EEF0F4`, background: C.white, fontSize: 13, fontWeight: 700, cursor: 'pointer', color: C.grey }}>Cancel</button>
          <button
            disabled={!type || !amount}
            onClick={() => onAdd({ type, amount: Number(amount), freq, icon: 'money' })}
            style={{ flex: 1, padding: '12px', borderRadius: 12, border: 'none', background: (!type || !amount) ? '#C3C8D6' : C.blue, color: C.white, fontSize: 13, fontWeight: 700, cursor: (!type || !amount) ? 'default' : 'pointer' }}
          >சேர்க்கவும்</button>
        </div>
      </div>
    </div>
  );
}

function ShareReportModal({ onClose, netProfit, totalSales }) {
  const [sent, setSent] = useState(false);
  const handleAction = () => { setSent(true); setTimeout(() => { setSent(false); onClose(); }, 1300); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Report Share பண்ணு</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 4 }}>இன்று Sales ₹{totalSales.toFixed(0)} · Net Profit ₹{netProfit.toFixed(0)}</div>
        <div style={{ fontSize: 11, color: '#B0B8C4', marginBottom: 20 }}>ஆடிட்டருக்கு அனுப்ப அல்லது Save பண்ண Select பண்ணுங்க</div>

        {!sent ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <ShareOption icon="share" label="ஆடிட்டருக்கு WhatsApp அனுப்பு" sub="PDF ஆக Share ஆகும்" onClick={handleAction} color={C.green} />
            <ShareOption icon="share" label="Email மூலம் அனுப்பு" sub="ஆடிட்டர் Email-க்கு" onClick={handleAction} color={C.blue} />
            <ShareOption icon="download" label="PDF Download பண்ணு" sub="Phone-ல் Save ஆகும்" onClick={handleAction} color={C.indigo} />
            <ShareOption icon="grid" label="Excel/CSV Download" sub="Accounting-க்கு ஏற்றது" onClick={handleAction} color={C.orange} />
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.mint, borderRadius: 16, padding: 18 }}>
            <Icon name="check" size={18} color={C.green} /><span style={{ fontWeight: 700, color: C.green, fontSize: 14 }}>Ready ஆகிவிட்டது!</span>
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '16px 0 4px', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

function ShareOption({ icon, label, sub, onClick, color }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: '1.5px solid #EEF0F4', background: C.white, cursor: 'pointer', textAlign: 'left' }}>
      <div style={{ width: 38, height: 38, borderRadius: 11, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={17} color={color} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{label}</div>
        <div style={{ fontSize: 11, color: C.grey }}>{sub}</div>
      </div>
      <Icon name="arrow" size={15} color="#C3C8D6" />
    </button>
  );
}

// ============ PRINT PREVIEW (thermal receipt) ============
function PrintPreviewModal({ bill, printMode, setPrintMode, onClose }) {
  const [printing, setPrinting] = useState(false);
  const [printed, setPrinted] = useState(false);
  const handlePrint = () => { setPrinting(true); setTimeout(() => { setPrinting(false); setPrinted(true); }, 1400); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: C.cream, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '88vh', overflowY: 'auto', padding: 20 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div style={{ width: 60, height: 60, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
            <Icon name="check" size={26} color={C.green} />
          </div>
          <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700 }}>Bill Ready! ₹{bill.total.toFixed(2)}</div>
        </div>

        <div style={{ background: C.white, borderRadius: 4, padding: '20px 18px', fontFamily: 'monospace', fontSize: 12, maxWidth: 280, margin: '0 auto 20px' }}>
          <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 13 }}>மணி பார்மசி</div>
          <div style={{ textAlign: 'center', fontSize: 9.5, color: '#888' }}>உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு</div>
          <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
          <div>Bill: {bill.id} · {bill.date}</div>
          {bill.customerName && <div>Customer: {bill.customerName}{bill.customerAge ? ` (${bill.customerAge} yrs)` : ''}</div>}
          <div>{bill.doctor}</div>
          <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
          {bill.items.map((it, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{it.name} x{it.saleQty}{it.schedule && it.schedule !== 'None' ? ` [${it.schedule}]` : ''}</span><span>₹{(it.mrp * it.saleQty).toFixed(0)}</span></div>
          ))}
          <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#666' }}><span>CGST</span><span>₹{(bill.total * 0.025 / 1.05).toFixed(2)}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#666' }}><span>SGST</span><span>₹{(bill.total * 0.025 / 1.05).toFixed(2)}</span></div>
          <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}><span>TOTAL</span><span>₹{bill.total.toFixed(2)}</span></div>
        </div>

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8, paddingLeft: 4 }}>எப்படி Print பண்ணணும்?</div>
        <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
          <PrintOption active={printMode === 'bluetooth'} icon="bluetooth" label="Bluetooth" sub="Wireless Printer" onClick={() => setPrintMode('bluetooth')} />
          <PrintOption active={printMode === 'usb'} icon="usb" label="USB Cable" sub="A4 Landscape Printer" onClick={() => setPrintMode('usb')} />
        </div>

        {!printed ? (
          <button onClick={handlePrint} disabled={printing} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 16, padding: 15, fontSize: 15, fontWeight: 700, cursor: 'pointer', opacity: printing ? 0.7 : 1 }}>
            {printing ? 'Printing...' : 'Print பண்ணு'}
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.mint, borderRadius: 16, padding: 15 }}>
            <Icon name="check" size={16} color={C.green} /><span style={{ fontWeight: 700, color: C.green, fontSize: 14 }}>Print வெற்றி!</span>
          </div>
        )}
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 4px', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

function PrintOption({ active, icon, label, sub, onClick }) {
  return (
    <button onClick={onClick} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '13px', borderRadius: 14, border: `1.5px solid ${active ? C.blue : '#EEF0F4'}`, background: active ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
      <Icon name={icon} size={18} color={active ? C.blue : C.grey} />
      <div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{label}</div>
        <div style={{ fontSize: 10, color: C.grey }}>{sub}</div>
      </div>
    </button>
  );
}

// ============ ONLINE CATALOGUE (Social Media Product Showcase) ============
function CatalogueScreen({ stock, setStock, onBack, onOpenProduct }) {
  const catalogueItems = stock.filter(s => s.catalogue);
  const toggleCatalogue = (id) => setStock(stock.map(s => s.id === id ? { ...s, catalogue: !s.catalogue } : s));
  const [showManage, setShowManage] = useState(false);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Online Catalogue" onBack={onBack} right={
        <button onClick={() => setShowManage(true)} style={{ fontSize: 11.5, fontWeight: 700, color: C.blue, background: '#EFF4FE', border: 'none', borderRadius: 20, padding: '7px 12px', cursor: 'pointer' }}>Manage</button>
      } />
      <div style={{ padding: 16 }}>
        <div style={{ background: C.lavender, borderRadius: 14, padding: '12px 14px', marginBottom: 16, fontSize: 12, color: '#4A4560', lineHeight: 1.6 }}>
          💡 இந்த Products-ஐ Customer-கள் WhatsApp Link மூலம் பார்த்து, Payment பண்ணி Order பண்ணலாம்.
        </div>

        {catalogueItems.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: C.grey, fontSize: 13 }}>
            இன்னும் Products எதுவும் Catalogue-ல் இல்லை. "Manage" Click பண்ணி சேர்க்கவும்.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {catalogueItems.map(item => (
            <button key={item.id} onClick={() => onOpenProduct(item)} style={{ background: C.white, borderRadius: 16, border: '1.5px solid #EEF0F4', overflow: 'hidden', cursor: 'pointer', textAlign: 'left', padding: 0 }}>
              <div style={{ height: 100, background: `linear-gradient(135deg, ${C.mint}, #DCEEDF)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="box" size={34} color={C.green} />
              </div>
              <div style={{ padding: '10px 12px' }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink, lineHeight: 1.3 }}>{item.name}</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: C.indigo, marginTop: 4, fontFamily: "'Baloo 2', sans-serif" }}>₹{item.mrp}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {showManage && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
          <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '80vh', overflowY: 'auto', padding: 20 }}>
            <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
            <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>Catalogue Products Select பண்ணுங்க</div>
            {stock.map(item => (
              <div key={item.id} onClick={() => toggleCatalogue(item.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderRadius: 12, background: item.catalogue ? C.mint : '#F7F7F9', marginBottom: 8, cursor: 'pointer' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name}</div>
                <div style={{ width: 22, height: 22, borderRadius: 7, border: `2px solid ${item.catalogue ? C.green : '#C3C8D6'}`, background: item.catalogue ? C.green : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {item.catalogue && <Icon name="check" size={13} color={C.white} />}
                </div>
              </div>
            ))}
            <button onClick={() => setShowManage(false)} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', marginTop: 8 }}>முடிந்தது</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============ PRODUCT DETAIL — Customer view + Order/Payment ============
function ProductDetailScreen({ product, onBack, orders, setOrders }) {
  const [showOrder, setShowOrder] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Product" onBack={onBack} right={
        <button onClick={() => setShowShare(true)} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: C.lavender, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <Icon name="share" size={16} color={C.indigo} />
        </button>
      } />

      <div style={{ height: 220, background: `linear-gradient(135deg, ${C.mint}, #DCEEDF)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="box" size={64} color={C.green} />
      </div>

      <div style={{ padding: 20 }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{product.name}</div>
        <div style={{ fontSize: 12.5, color: '#A8AFBB', fontStyle: 'italic', marginBottom: 10 }}>{product.composition}</div>
        <div style={{ fontSize: 26, fontWeight: 800, color: C.indigo, fontFamily: "'Baloo 2', sans-serif", marginBottom: 16 }}>₹{product.mrp}</div>

        <div style={{ background: C.white, borderRadius: 14, padding: 14, border: '1.5px solid #EEF0F4', marginBottom: 20 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Pack Size</div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{product.pack}</div>
        </div>

        <button onClick={() => setShowOrder(true)} style={{ width: '100%', background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, color: C.indigoDeep, border: 'none', borderRadius: 16, padding: '16px', fontSize: 15, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="qr" size={18} color={C.indigoDeep} /> Order பண்ணி Payment செய்யவும்
        </button>
      </div>

      {showShare && <ProductShareModal product={product} onClose={() => setShowShare(false)} />}
      {showOrder && !orderPlaced && (
        <OrderPaymentModal product={product} onClose={() => setShowOrder(false)}
          onPlaced={(order) => { setOrders([{ ...order, id: 'ORD' + (500 + orders.length + 1) }, ...orders]); setOrderPlaced(true); }} />
      )}
      {orderPlaced && <OrderSuccessModal onClose={() => { setOrderPlaced(false); setShowOrder(false); }} />}
    </div>
  );
}

function ProductShareModal({ product, onClose }) {
  const [copied, setCopied] = useState(false);
  const shareText = `${product.name} — ₹${product.mrp}\nமணி பார்மசி-ல் இருந்து நேரடியாக Order பண்ணுங்க!\nLink: manipharmacy.app/p/${product.id}`;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 14 }}>WhatsApp-ல் Share பண்ணு</div>
        <div style={{ background: '#F7F7F9', borderRadius: 12, padding: 14, fontSize: 12.5, color: C.ink, lineHeight: 1.7, marginBottom: 16, whiteSpace: 'pre-line' }}>{shareText}</div>
        <button onClick={() => { setCopied(true); setTimeout(() => { setCopied(false); onClose(); }, 1200); }} style={{ width: '100%', background: C.green, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}>
          {copied ? <><Icon name="check" size={16} color={C.white} /> Copied!</> : <><Icon name="share" size={16} color={C.white} /> WhatsApp-க்கு Share பண்ணு</>}
        </button>
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '8px 0', cursor: 'pointer' }}>மூடு</button>
      </div>
    </div>
  );
}

function OrderPaymentModal({ product, onClose, onPlaced }) {
  const [step, setStep] = useState('details'); // details, paying
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [delivery, setDelivery] = useState('pickup');
  const deliveryOptions = [
    { id: 'pickup', icon: 'store', label: 'கடையில் நேரில் வந்து வாங்கிக்கொள்ள', sub: 'மணி பார்மசி-க்கு நேரடியாக வாருங்க' },
    { id: 'courier', icon: 'truck', label: 'Courier மூலம்', sub: 'உங்க முகவரிக்கு அனுப்பப்படும்' },
    { id: 'bus', icon: 'bus', label: 'ஊருக்கு செல்லும் பஸ் மூலம்', sub: 'Bus Stand-ல் Driver-இடம் வாங்கிக்கொள்ளலாம்' },
    { id: 'known', icon: 'handshake', label: 'தெரிந்தவர் மூலம்', sub: 'உங்க பரிச்சயமானவர் வந்து வாங்கிக்கொள்வார்' },
  ];

  const handlePay = () => {
    setStep('paying');
    setTimeout(() => {
      onPlaced({ productName: product.name, customerName: name, phone, amount: product.mrp, delivery, status: 'paid', date: new Date().toLocaleDateString('ta-IN') });
    }, 1800);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 200 }}>
      <div style={{ background: C.white, borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 480, maxHeight: '90vh', overflowY: 'auto', padding: 24 }}>
        <div style={{ width: 40, height: 4, background: '#DDE1EA', borderRadius: 4, margin: '0 auto 18px' }} />

        {step === 'details' && (
          <>
            <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{product.name}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: C.indigo, marginBottom: 18, fontFamily: "'Baloo 2', sans-serif" }}>₹{product.mrp}</div>

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>உங்கள் பெயர்</div>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="பெயர்"
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Phone Number</div>
            <input value={phone} onChange={e => setPhone(e.target.value.replace(/[^0-9]/g, ''))} placeholder="9876543210" inputMode="numeric"
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 16 }} />

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>பொருளை எப்படி பெறுவது?</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              {deliveryOptions.map(d => (
                <button key={d.id} onClick={() => setDelivery(d.id)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: `1.5px solid ${delivery === d.id ? C.blue : '#EEF0F4'}`, background: delivery === d.id ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: delivery === d.id ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={d.icon} size={16} color={delivery === d.id ? C.white : C.grey} />
                  </div>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{d.label}</div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>{d.sub}</div>
                  </div>
                </button>
              ))}
            </div>

            <button disabled={!name || !phone} onClick={handlePay} style={{ width: '100%', background: (!name || !phone) ? '#C3C8D6' : C.green, color: C.white, border: 'none', borderRadius: 16, padding: '15px', fontSize: 15, fontWeight: 800, cursor: (!name || !phone) ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Icon name="qr" size={17} color={C.white} /> UPI-ல் Payment பண்ணு
            </button>
            <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 4px', cursor: 'pointer' }}>Cancel</button>
          </>
        )}

        {step === 'paying' && (
          <div style={{ textAlign: 'center', padding: '30px 10px' }}>
            <div style={{ width: 180, height: 180, background: '#F4F5F8', borderRadius: 16, margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="qr" size={80} color={C.indigo} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>UPI QR Scan பண்ணுங்க</div>
            <div style={{ fontSize: 12, color: C.grey, marginBottom: 16 }}>₹{product.mrp} — GPay/PhonePe/Paytm</div>
            <div style={{ width: 32, height: 32, borderRadius: '50%', border: `3px solid ${C.mint}`, borderTopColor: C.green, margin: '0 auto', animation: 'spin 0.8s linear infinite' }} />
            <div style={{ fontSize: 11.5, color: C.grey, marginTop: 12 }}>Payment நடக்கிறது...</div>
          </div>
        )}
      </div>
    </div>
  );
}

function OrderSuccessModal({ onClose }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 24 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 30, maxWidth: 340, width: '100%', textAlign: 'center' }}>
        <div style={{ width: 70, height: 70, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' }}>
          <Icon name="check" size={32} color={C.green} />
        </div>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Order & Payment வெற்றி!</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 22 }}>Owner Dashboard-ல் இந்த Order காட்டும். Delivery Method-படி பொருள் தயார் செய்யப்படும்.</div>
        <button onClick={onClose} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>சரி</button>
      </div>
    </div>
  );
}

// ============ ORDERS (Owner view of incoming online orders) ============
function OrdersScreen({ orders, setOrders, onBack }) {
  const deliveryLabel = { pickup: 'கடையில் நேரில்', courier: 'Courier', bus: 'பஸ் மூலம்', known: 'தெரிந்தவர் மூலம்' };
  const deliveryIcon = { pickup: 'store', courier: 'truck', bus: 'bus', known: 'handshake' };
  const markFulfilled = (id) => setOrders(orders.map(o => o.id === id ? { ...o, status: 'fulfilled' } : o));

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: C.cream }}>
      <TopBar title="Online Orders" onBack={onBack} />
      <div style={{ padding: 16 }}>
        {orders.length === 0 && <div style={{ textAlign: 'center', color: C.grey, fontSize: 13, padding: '40px 0' }}>இன்னும் Online Orders இல்லை</div>}
        {orders.map(o => (
          <div key={o.id} style={{ background: C.white, borderRadius: 16, padding: '14px 16px', marginBottom: 10, border: '1.5px solid #EEF0F4' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{o.productName}</div>
                <div style={{ fontSize: 11.5, color: C.grey, marginTop: 2 }}>{o.customerName} {o.phone ? `· ${o.phone}` : ''}</div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, color: C.indigo }}>₹{o.amount}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: C.green, background: C.mint, padding: '3px 8px', borderRadius: 20 }}>✓ Payment Received</span>
              <span style={{ fontSize: 10, fontWeight: 700, color: C.blue, background: '#EFF4FE', padding: '3px 8px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 3 }}>
                <Icon name={deliveryIcon[o.delivery]} size={10} color={C.blue} /> {deliveryLabel[o.delivery]}
              </span>
              {o.status === 'fulfilled' && <span style={{ fontSize: 10, fontWeight: 700, color: C.grey, background: '#F4F5F8', padding: '3px 8px', borderRadius: 20 }}>Delivered</span>}
            </div>
            {o.status !== 'fulfilled' && (
              <button onClick={() => markFulfilled(o.id)} style={{ marginTop: 10, width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 12, padding: '9px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                பொருள் கொடுத்தாச்சு — Mark Done
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============ PRINT — FILTERS + SIZE OPTIONS (A4 / Half-A4 / Thermal) ============
function A4PrintModal({ bills, stock, purchases, onClose }) {
  const [mode, setMode] = useState('date'); // date, schedule, customer
  const [selectedSchedule, setSelectedSchedule] = useState('H');
  const [customerQuery, setCustomerQuery] = useState('');
  const [printSize, setPrintSize] = useState('a4');
  const [showPreview, setShowPreview] = useState(false);
  const [dateFilter, setDateFilter] = useState(new Date().toISOString().split('T')[0]);
  const [includeSales, setIncludeSales] = useState(true);
  const [includePurchase, setIncludePurchase] = useState(false);

  const scheduleItems = stock.filter(s => s.schedule === selectedSchedule);
  const customerBills = bills.filter(b => b.customerName && b.customerName.toLowerCase().includes(customerQuery.toLowerCase()));

  const PRINT_SIZES = {
    a4: { label: 'A4 Landscape', sub: '297 × 210mm — Full Page Report', ratio: '297/210' },
    half: { label: 'Half A4 (A5)', sub: '210 × 148mm — சிறிய Report', ratio: '210/148' },
    thermal: { label: 'Thermal/Thermocol Printer', sub: '80mm/58mm Roll — Receipt Style', ratio: 'thermal' },
  };

  if (showPreview) {
    const isThermal = printSize === 'thermal';
    return (
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.7)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ background: C.white, borderRadius: 12, width: '100%', maxWidth: isThermal ? 420 : 900, maxHeight: '90vh', overflow: 'auto', padding: 0 }}>
          <div style={{ background: '#E9EBEF', padding: 24 }}>
            {isThermal ? (
              <div style={{ background: C.white, width: 300, margin: '0 auto', padding: '20px 16px', fontFamily: 'monospace', fontSize: 11, boxShadow: '0 4px 20px rgba(0,0,0,0.12)' }}>
                <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 12.5 }}>மணி பார்மசி</div>
                <div style={{ textAlign: 'center', fontSize: 9.5, color: '#888' }}>
                  {mode === 'date' && `${dateFilter} Report${includeSales && includePurchase ? ' (Sales+Purchase)' : includePurchase ? ' (Purchase)' : ' (Sales)'}`}
                  {mode === 'schedule' && `Schedule ${selectedSchedule} Register`}
                  {mode === 'customer' && 'Customer History'}
                </div>
                <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
                {mode === 'date' && includeSales && bills.map(b => (
                  <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{b.id} {b.customerName || ''}</span><span>₹{b.total.toFixed(0)}</span></div>
                ))}
                {mode === 'date' && includePurchase && purchases.map(p => (
                  <div key={p.id} style={{ padding: '4px 0', borderBottom: '1px dashed #ddd' }}>
                    <div>{p.supplier?.name}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{p.date}</span><span>₹{p.total.toFixed(0)}</span></div>
                  </div>
                ))}
                {mode === 'schedule' && scheduleItems.map(s => (
                  <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{s.name}</span><span>{s.qty}u</span></div>
                ))}
                {mode === 'customer' && (customerQuery ? customerBills : bills).map(b => (
                  <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{b.customerName || '-'}</span><span>₹{b.total.toFixed(0)}</span></div>
                ))}
                <div style={{ borderTop: '1px dashed #999', margin: '8px 0' }} />
                <div style={{ textAlign: 'center', fontSize: 9 }}>உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு</div>
              </div>
            ) : (
              <div style={{ background: C.white, aspectRatio: printSize === 'half' ? '210/148' : '297/210', width: '100%', padding: printSize === 'half' ? '20px 26px' : '28px 36px', boxShadow: '0 4px 20px rgba(0,0,0,0.12)', fontFamily: "'Poppins', sans-serif" }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: `3px solid ${C.indigo}`, paddingBottom: 12, marginBottom: 16 }}>
                  <div>
                    <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: printSize === 'half' ? 17 : 22, fontWeight: 700, color: C.indigo }}>மணி பார்மசி</div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>ஜமுனாமரத்தூர், இந்தியன் வங்கி எதிரில் · GST: 33ABCDE1234F1Z5</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: printSize === 'half' ? 13 : 15, fontWeight: 700, color: C.ink }}>
                      {mode === 'date' && `${dateFilter} Report`}
                      {mode === 'schedule' && `Schedule ${selectedSchedule} Drug Register`}
                      {mode === 'customer' && 'Customer Purchase History'}
                    </div>
                    <div style={{ fontSize: 10.5, color: C.grey }}>{new Date().toLocaleDateString('en-IN')}</div>
                  </div>
                </div>

                {mode === 'date' && includeSales && (
                  <div style={{ marginBottom: includePurchase ? 20 : 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.blue, marginBottom: 6 }}>Sales</div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                      <thead><tr style={{ background: C.lavender }}>{['Bill No', 'Time', 'Customer', 'Doctor', 'Items', 'Amount'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                      <tbody>{bills.map(b => (
                        <tr key={b.id} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '7px 10px' }}>{b.id}</td><td style={{ padding: '7px 10px' }}>{b.time}</td>
                          <td style={{ padding: '7px 10px' }}>{b.customerName || '-'}</td><td style={{ padding: '7px 10px' }}>{b.doctor}</td>
                          <td style={{ padding: '7px 10px' }}>{b.items.length}</td><td style={{ padding: '7px 10px', fontWeight: 700 }}>₹{b.total.toFixed(2)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}

                {mode === 'date' && includePurchase && (
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.orange, marginBottom: 6 }}>Purchase (Supplier Details)</div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                      <thead><tr style={{ background: C.lavender }}>{['Purchase ID', 'Supplier', 'GSTIN', 'Invoice No', 'Amount'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                      <tbody>{purchases.map(p => (
                        <tr key={p.id} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '7px 10px' }}>{p.id}</td><td style={{ padding: '7px 10px' }}>{p.supplier?.name}</td>
                          <td style={{ padding: '7px 10px' }}>{p.supplier?.gstin}</td><td style={{ padding: '7px 10px' }}>{p.supplier?.invoiceNo}</td>
                          <td style={{ padding: '7px 10px', fontWeight: 700 }}>₹{p.total.toFixed(2)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}

                {mode === 'schedule' && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead><tr style={{ background: C.lavender }}>{['Product', 'Batch', 'MFR', 'Qty', 'Rack', 'Expiry'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                    <tbody>
                      {scheduleItems.map(s => (
                        <tr key={s.id} style={{ borderBottom: '1px solid #EEF0F4' }}>
                          <td style={{ padding: '7px 10px' }}>{s.name}</td><td style={{ padding: '7px 10px' }}>{s.batch}</td>
                          <td style={{ padding: '7px 10px' }}>{s.mfr}</td><td style={{ padding: '7px 10px' }}>{s.qty}</td>
                          <td style={{ padding: '7px 10px' }}>{s.rack}</td><td style={{ padding: '7px 10px' }}>{s.expiry}</td>
                        </tr>
                      ))}
                      {scheduleItems.length === 0 && <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: C.grey }}>Schedule {selectedSchedule} Products இல்லை</td></tr>}
                    </tbody>
                  </table>
                )}

                {mode === 'customer' && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                    <thead><tr style={{ background: C.lavender }}>{['Bill No', 'Date', 'Customer', 'Age', 'Doctor', 'Amount'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, color: C.indigo }}>{h}</th>)}</tr></thead>
                    <tbody>{(customerQuery ? customerBills : bills).map(b => (
                      <tr key={b.id} style={{ borderBottom: '1px solid #EEF0F4' }}>
                        <td style={{ padding: '7px 10px' }}>{b.id}</td><td style={{ padding: '7px 10px' }}>{b.date}</td>
                        <td style={{ padding: '7px 10px' }}>{b.customerName || '-'}</td><td style={{ padding: '7px 10px' }}>{b.customerAge || '-'}</td>
                        <td style={{ padding: '7px 10px' }}>{b.doctor}</td><td style={{ padding: '7px 10px', fontWeight: 700 }}>₹{b.total.toFixed(2)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                )}

                <div style={{ marginTop: 24, fontSize: 9.5, color: C.grey, textAlign: 'center' }}>உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு · {PRINT_SIZES[printSize].label} Print</div>
              </div>
            )}
          </div>
          <div style={{ padding: '16px 24px', display: 'flex', gap: 10, justifyContent: 'flex-end', background: C.white }}>
            <button onClick={() => setShowPreview(false)} style={{ padding: '10px 20px', borderRadius: 10, border: `1.5px solid #EEF0F4`, background: C.white, fontWeight: 700, fontSize: 13, cursor: 'pointer', color: C.grey }}>Back</button>
            <button style={{ padding: '10px 20px', borderRadius: 10, border: 'none', background: C.blue, color: C.white, fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="printer" size={15} color={C.white} /> {PRINT_SIZES[printSize].label} Print பண்ணு
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(28,20,45,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 20 }}>
      <div style={{ background: C.white, borderRadius: 20, padding: 24, maxWidth: 380, width: '100%', maxHeight: '88vh', overflowY: 'auto' }}>
        <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Report Print பண்ணு</div>
        <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 16 }}>எப்படி Print பண்ணணும் என்று Select பண்ணுங்க</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          <ModeOption active={mode === 'date'} icon="calendar" label="தேதி வாரியாக" sub="குறிப்பிட்ட தேதியில் Purchase/Sales" onClick={() => setMode('date')} />
          <ModeOption active={mode === 'schedule'} icon="filter" label="Schedule Drug வாரியாக" sub="H / H1 / X மருந்துகள் மட்டும்" onClick={() => setMode('schedule')} />
          <ModeOption active={mode === 'customer'} icon="grid" label="Customer வாரியாக" sub="ஒரு Customer-இன் History" onClick={() => setMode('customer')} />
        </div>

        {mode === 'date' && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>தேதி Select பண்ணுங்க</div>
            <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 12 }} />
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>எதை Include பண்ணணும்? (இரண்டையும் Select பண்ணலாம்)</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setIncludeSales(!includeSales)} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '11px 12px', borderRadius: 12, border: `1.5px solid ${includeSales ? C.blue : '#EEF0F4'}`, background: includeSales ? '#EFF4FE' : C.white, cursor: 'pointer' }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, border: `2px solid ${includeSales ? C.blue : '#C3C8D6'}`, background: includeSales ? C.blue : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {includeSales && <Icon name="check" size={11} color={C.white} />}
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: includeSales ? C.blue : C.grey }}>Sales</span>
              </button>
              <button onClick={() => setIncludePurchase(!includePurchase)} style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '11px 12px', borderRadius: 12, border: `1.5px solid ${includePurchase ? C.orange : '#EEF0F4'}`, background: includePurchase ? '#FEF3E0' : C.white, cursor: 'pointer' }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, border: `2px solid ${includePurchase ? C.orange : '#C3C8D6'}`, background: includePurchase ? C.orange : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {includePurchase && <Icon name="check" size={11} color={C.white} />}
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: includePurchase ? C.orange : C.grey }}>Purchase</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'schedule' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {['H', 'H1', 'X'].map(sc => (
              <button key={sc} onClick={() => setSelectedSchedule(sc)} style={{
                flex: 1, padding: '10px', borderRadius: 10, border: `1.5px solid ${selectedSchedule === sc ? SCHEDULE_INFO[sc].color : '#EEF0F4'}`,
                background: selectedSchedule === sc ? SCHEDULE_INFO[sc].color + '18' : C.white, fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
                color: selectedSchedule === sc ? SCHEDULE_INFO[sc].color : C.grey,
              }}>{sc}</button>
            ))}
          </div>
        )}

        {mode === 'customer' && (
          <input value={customerQuery} onChange={e => setCustomerQuery(e.target.value)} placeholder="Customer பெயர் Type பண்ணுங்க..."
            style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13, marginBottom: 16 }} />
        )}

        <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 8 }}>Print Size / Printer</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          {Object.entries(PRINT_SIZES).map(([key, val]) => (
            <button key={key} onClick={() => setPrintSize(key)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, border: `1.5px solid ${printSize === key ? C.blue : '#EEF0F4'}`, background: printSize === key ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: printSize === key ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="printer" size={16} color={printSize === key ? C.white : C.grey} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: C.ink }}>{val.label}</div>
                <div style={{ fontSize: 10.5, color: C.grey }}>{val.sub}</div>
              </div>
            </button>
          ))}
        </div>

        <button onClick={() => setShowPreview(true)} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 14, fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="printer" size={16} color={C.white} /> Preview பாருங்க
        </button>
        <button onClick={onClose} style={{ width: '100%', background: 'none', border: 'none', color: C.grey, fontSize: 13, padding: '14px 0 2px', cursor: 'pointer' }}>Cancel</button>
      </div>
    </div>
  );
}

function ModeOption({ active, icon, label, sub, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 14px', borderRadius: 14, border: `1.5px solid ${active ? C.blue : '#EEF0F4'}`, background: active ? '#EFF4FE' : C.white, cursor: 'pointer', textAlign: 'left' }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: active ? C.blue : '#F4F5F8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={17} color={active ? C.white : C.grey} />
      </div>
      <div>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{label}</div>
        <div style={{ fontSize: 11, color: C.grey }}>{sub}</div>
      </div>
    </button>
  );
}
