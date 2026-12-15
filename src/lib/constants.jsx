// ============ DESIGN TOKENS (v4 — "Productivity" palette applied to pharmacy) ============
export const C = {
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

export const RACKS = ['A1', 'A2', 'A3', 'B1', 'B2', 'C1', 'C2'];

export const CATEGORY_COLORS = { 'Fever & Pain': '#E14F42', 'Antibiotics': '#B8352A', 'General Health': '#1FA35C', 'Allergy': '#F0A623', 'Respiratory': '#4285F1', 'Digestive': '#EE7D1F', 'Mental Health': '#7A1F17', 'Baby Care': '#3D1E6D', 'Other': '#7C8590' };
export const ALL_CATEGORIES = Object.keys(CATEGORY_COLORS);

export const SCHEDULE_INFO = {
  'H': { label: 'Schedule H', desc: 'Prescription-only மருந்து — Doctor Prescription கட்டாயம்', color: '#E14F42' },
  'H1': { label: 'Schedule H1', desc: 'High Surveillance மருந்து (Antibiotics) — Prescription + Register Entry கட்டாயம்', color: '#B8352A' },
  'X': { label: 'Schedule X', desc: 'Narcotic/Psychotropic மருந்து — சிறப்பு Licence + Special Register கட்டாயம்', color: '#7A1F17' },
  'None': null,
};

export const doctors = ['Dr. Krishnan MBBS', 'Dr. Selvi', 'Walk-in Customer'];

export const Icon = ({ name, size = 20, color = 'currentColor' }) => {
  const icons = {
    phone: <path d="M6.6 3.5l2.6.4 1.2 3.6-1.8 1.4a11 11 0 005.5 5.5l1.4-1.8 3.6 1.2.4 2.6c-.2 1.3-1.3 2.1-2.6 2.1C10 18.5 5.5 14 5.5 6.1c0-1.3.8-2.4 2.1-2.6z" fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round"/>,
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
    logout: <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4 M16 17l5-5-5-5 M21 12H9" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>,
    edit: <path d="M12 20h9 M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z" fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round"/>,
    upload: <path d="M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4 M17 9l-5-5-5 5 M12 4v13" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24">{icons[name]}</svg>;
};
