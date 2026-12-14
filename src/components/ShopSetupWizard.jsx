import React, { useState } from 'react';
import { C, Icon } from '../lib/constants.jsx';
import { supabase, tbl } from '../lib/supabaseClient.js';
import CameraCaptureModal from './CameraCaptureModal.jsx';

// First-login setup for a new subscriber shop. Runs once per login, before
// the PIN screen. When it finishes, the shop's own name, address, licence
// numbers, PINs, bill settings and doctors are saved, and the app opens
// showing that shop everywhere.

const LANGUAGES = [
  { key: 'ta-en', label: 'தமிழ் + English', ready: true },
  { key: 'hi-en', label: 'हिन्दी + English', ready: false },
  { key: 'kn-en', label: 'ಕನ್ನಡ + English', ready: false },
  { key: 'te-en', label: 'తెలుగు + English', ready: false },
  { key: 'ml-en', label: 'മലയാളം + English', ready: false },
];

const PAPERS = [
  { key: 'thermal', label: 'Thermal Roll', sub: '58mm / 80mm printer' },
  { key: 'half', label: 'Half A4 (A5)', sub: 'சாதாரண printer' },
  { key: 'a4', label: 'A4', sub: 'சாதாரண printer' },
];

const STEPS = ['கடை விவரம்', 'Licence', 'PIN', 'மொழி & Bill', 'Doctors', 'சரிபார்'];

const digits = (v, n) => v.replace(/[^0-9]/g, '').slice(0, n);

// Bill number prefix from the shop name's English letters, e.g. "Sri Balaji Medicals" -> "SBM".
function suggestPrefix(name) {
  const words = (name || '').match(/[A-Za-z]+/g) || [];
  const p = words.map(w => w[0]).join('').toUpperCase().slice(0, 3);
  return p || 'B';
}

function Field({ label, value, onChange, placeholder, required, numeric, type, hint, error }) {
  return (
    <div style={{ marginBottom: 12, flex: 1 }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>{label}{required && <span style={{ color: C.coral }}> *</span>}</div>
      <input value={value} type={type || 'text'} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        inputMode={numeric ? 'numeric' : 'text'}
        style={{ width: '100%', boxSizing: 'border-box', padding: '11px 12px', borderRadius: 11, border: `1.5px solid ${error ? C.coral : '#EEF0F4'}`, fontSize: 13.5, background: C.white }} />
      {hint && <div style={{ fontSize: 10.5, color: '#9AA1AC', marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

function Row({ children }) {
  return <div style={{ display: 'flex', gap: 10 }}>{children}</div>;
}

function Choice({ selected, onClick, label, sub, disabled, badge }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '11px 14px', borderRadius: 13, marginBottom: 8, textAlign: 'left',
      border: `1.5px solid ${selected ? C.blue : '#EEF0F4'}`, background: selected ? '#EFF4FE' : C.white, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.55 : 1 }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color: C.grey }}>{sub}</div>}
      </div>
      {badge && <span style={{ fontSize: 10, fontWeight: 700, color: C.orange, background: '#FFF3E4', borderRadius: 8, padding: '3px 7px' }}>{badge}</span>}
      {selected && <Icon name="check" size={16} color={C.blue} />}
    </button>
  );
}

export default function ShopSetupWizard({ onDone, onSignOut, initialStep = 0 }) {
  const [step, setStep] = useState(initialStep);
  const [f, setF] = useState({
    name: '', tagline: '', address: '', town: '', district: '', state: 'Tamil Nadu', pincode: '', phone: '', email: '', logo: null,
    dlNo20: '', dlNo21: '', gstin: '', pharmacistName: '', pharmacistRegNo: '',
    adminPin: '', adminPin2: '', pharmacistPin: '', pharmacistPin2: '',
    language: 'ta-en', billPaper: 'thermal', billPrefix: '', prefixTouched: false,
    doctors: [{ name: '', regNo: '' }],
  });
  const [showCamera, setShowCamera] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [tried, setTried] = useState(false);
  const set = (k, v) => setF(prev => {
    const next = { ...prev, [k]: v };
    if (k === 'name' && !prev.prefixTouched) next.billPrefix = suggestPrefix(v);
    return next;
  });

  const gstinOk = !f.gstin || /^[0-9]{2}[A-Z0-9]{13}$/.test(f.gstin.toUpperCase());
  const problems = [
    // step 0
    [
      !f.name.trim() && 'கடை பெயர் வேண்டும்',
      !f.address.trim() && 'முகவரி வேண்டும்',
      !f.town.trim() && 'ஊர் வேண்டும்',
      f.phone.length !== 10 && 'Phone 10 எண் வேண்டும்',
      f.pincode && f.pincode.length !== 6 && 'Pincode 6 எண் வேண்டும்',
    ],
    // step 1
    [
      !f.dlNo20.trim() && 'DL No. (Form 20) வேண்டும்',
      !f.dlNo21.trim() && 'DL No. (Form 21) வேண்டும்',
      !f.pharmacistName.trim() && 'Pharmacist பெயர் வேண்டும்',
      !gstinOk && 'GSTIN 15 எழுத்து/எண் இருக்க வேண்டும்',
    ],
    // step 2
    [
      f.adminPin.length !== 4 && 'Admin PIN 4 எண் வேண்டும்',
      f.adminPin !== f.adminPin2 && 'Admin PIN இரண்டும் ஒன்றாக இல்லை',
      f.pharmacistPin.length !== 4 && 'Pharmacist PIN 4 எண் வேண்டும்',
      f.pharmacistPin !== f.pharmacistPin2 && 'Pharmacist PIN இரண்டும் ஒன்றாக இல்லை',
      f.adminPin && f.adminPin === f.pharmacistPin && 'இரண்டு PIN-உம் வேறு வேறாக இருக்க வேண்டும்',
    ],
    // step 3
    [!f.billPrefix && 'Bill எண் முன்னெழுத்து வேண்டும்'],
    [], [],
  ].map(list => list.filter(Boolean));

  const next = () => {
    setTried(true);
    if (problems[step].length) return;
    setTried(false);
    setStep(step + 1);
    window.scrollTo(0, 0);
  };
  const back = () => { setTried(false); setStep(Math.max(0, step - 1)); window.scrollTo(0, 0); };

  const finish = async () => {
    const firstBad = problems.findIndex(p => p.length);
    if (firstBad !== -1) { setStep(firstBad); setTried(true); return; }
    setSaving(true);
    setSaveError('');
    const payload = {
      name: f.name.trim(), tagline: f.tagline.trim(), address: f.address.trim(), town: f.town.trim(), district: f.district.trim(),
      state: f.state.trim(), pincode: f.pincode, phone: f.phone, email: f.email.trim(), gstin: f.gstin.trim().toUpperCase(),
      dl_no_20: f.dlNo20.trim(), dl_no_21: f.dlNo21.trim(), pharmacist_name: f.pharmacistName.trim(), pharmacist_reg_no: f.pharmacistRegNo.trim(),
      logo: f.logo, language: f.language, bill_paper: f.billPaper, bill_prefix: f.billPrefix,
      admin_pin: f.adminPin, pharmacist_pin: f.pharmacistPin,
      doctors: f.doctors.filter(d => d.name.trim()).map(d => ({ name: d.name.trim(), reg_no: d.regNo.trim() })),
    };
    const { error } = await supabase.rpc(tbl('create_shop'), { p: payload });
    setSaving(false);
    if (error) { console.error(error); setSaveError(error.message || 'Save ஆகவில்லை'); return; }
    onDone();
  };

  const showErr = tried && problems[step].length > 0;

  return (
    <div style={{ minHeight: '100vh', background: C.cream, fontFamily: "'Poppins', system-ui, sans-serif", color: C.ink }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&display=swap');
        * { box-sizing: border-box; }
        button, input { font-family: inherit; }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
      <div style={{ background: `linear-gradient(135deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`, padding: '22px 18px 18px', color: C.white }}>
        <div style={{ maxWidth: 480, margin: '0 auto' }}>
          <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 20, fontWeight: 700 }}>உங்க கடையை Setup பண்ணுங்க</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginTop: 2 }}>ஒரே ஒரு முறை. முடிஞ்சதும் App முழுக்க உங்க கடை பெயரே வரும்.</div>
          <div style={{ display: 'flex', gap: 5, marginTop: 14 }}>
            {STEPS.map((s, i) => (
              <div key={s} style={{ flex: 1 }}>
                <div style={{ height: 4, borderRadius: 4, background: i <= step ? C.gold : 'rgba(255,255,255,0.25)' }} />
                <div style={{ fontSize: 9, marginTop: 4, opacity: i === step ? 1 : 0.6, fontWeight: i === step ? 700 : 500 }}>{s}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 480, margin: '0 auto', padding: 18 }}>
        {step === 0 && (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <button type="button" onClick={() => setShowCamera(true)} style={{ width: 84, height: 84, borderRadius: 20, background: f.logo ? 'transparent' : `linear-gradient(135deg, ${C.gold}, ${C.orange})`, border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', overflow: 'hidden' }}>
                {f.logo ? <img src={f.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (<><Icon name="camera" size={24} color={C.indigoDeep} /><span style={{ fontSize: 9.5, fontWeight: 700, color: C.indigoDeep }}>Logo (விருப்பம்)</span></>)}
              </button>
            </div>
            {showCamera && <CameraCaptureModal title="கடை Logo எடு" onCapture={(url) => { set('logo', url); setShowCamera(false); }} onClose={() => setShowCamera(false)} />}
            <Field required label="கடை பெயர்" value={f.name} onChange={v => set('name', v)} placeholder="உதா: Sri Balaji Medicals" error={tried && !f.name.trim()} />
            <Field label="Tagline" value={f.tagline} onChange={v => set('tagline', v)} placeholder="உதா: உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு" />
            <Field required label="முகவரி (கதவு எண், தெரு, Landmark)" value={f.address} onChange={v => set('address', v)} placeholder="உதா: 12, பஜார் தெரு, பஸ் நிலையம் அருகில்" error={tried && !f.address.trim()} />
            <Row>
              <Field required label="ஊர்" value={f.town} onChange={v => set('town', v)} placeholder="ஊர்" error={tried && !f.town.trim()} />
              <Field numeric label="Pincode" value={f.pincode} onChange={v => set('pincode', digits(v, 6))} placeholder="632000" error={tried && f.pincode && f.pincode.length !== 6} />
            </Row>
            <Row>
              <Field label="மாவட்டம்" value={f.district} onChange={v => set('district', v)} placeholder="மாவட்டம்" />
              <Field label="மாநிலம்" value={f.state} onChange={v => set('state', v)} placeholder="Tamil Nadu" />
            </Row>
            <Row>
              <Field required numeric label="Phone" value={f.phone} onChange={v => set('phone', digits(v, 10))} placeholder="10 எண்" error={tried && f.phone.length !== 10} />
              <Field label="Email" type="email" value={f.email} onChange={v => set('email', v)} placeholder="விருப்பம்" />
            </Row>
          </>
        )}

        {step === 1 && (
          <>
            <div style={{ background: C.lavender, borderRadius: 12, padding: '10px 12px', fontSize: 11.5, color: C.indigo, marginBottom: 14 }}>
              மருந்து Bill-ல Drug Licence எண் கட்டாயம். உங்க Licence certificate-ல இருக்கிற மாதிரியே போடுங்க.
            </div>
            <Field required label="DL No. (Form 20)" value={f.dlNo20} onChange={v => set('dlNo20', v)} placeholder="Licence certificate-ல உள்ளபடி" error={tried && !f.dlNo20.trim()} />
            <Field required label="DL No. (Form 21)" value={f.dlNo21} onChange={v => set('dlNo21', v)} placeholder="Licence certificate-ல உள்ளபடி" error={tried && !f.dlNo21.trim()} />
            <Field label="GSTIN" value={f.gstin} onChange={v => set('gstin', v.toUpperCase().slice(0, 15))} placeholder="GST இருந்தால் மட்டும்" hint="15 எழுத்து/எண்" error={tried && !gstinOk} />
            <Row>
              <Field required label="Pharmacist பெயர்" value={f.pharmacistName} onChange={v => set('pharmacistName', v)} placeholder="பெயர்" error={tried && !f.pharmacistName.trim()} />
              <Field label="Pharmacist Reg. No." value={f.pharmacistRegNo} onChange={v => set('pharmacistRegNo', v)} placeholder="விருப்பம்" />
            </Row>
          </>
        )}

        {step === 2 && (
          <>
            <div style={{ background: C.lavender, borderRadius: 12, padding: '10px 12px', fontSize: 11.5, color: C.indigo, marginBottom: 14 }}>
              Admin PIN: எல்லாம் பார்க்கலாம் (Reports, லாபம்). Pharmacist PIN: Bill, Stock மட்டும். இந்த PIN-களை யாரிடமும் சொல்லாதீங்க.
            </div>
            <Row>
              <Field required numeric type="password" label="Admin PIN" value={f.adminPin} onChange={v => set('adminPin', digits(v, 4))} placeholder="4 எண்" error={tried && f.adminPin.length !== 4} />
              <Field required numeric type="password" label="மீண்டும்" value={f.adminPin2} onChange={v => set('adminPin2', digits(v, 4))} placeholder="4 எண்" error={tried && f.adminPin !== f.adminPin2} />
            </Row>
            <Row>
              <Field required numeric type="password" label="Pharmacist PIN" value={f.pharmacistPin} onChange={v => set('pharmacistPin', digits(v, 4))} placeholder="4 எண்" error={tried && f.pharmacistPin.length !== 4} />
              <Field required numeric type="password" label="மீண்டும்" value={f.pharmacistPin2} onChange={v => set('pharmacistPin2', digits(v, 4))} placeholder="4 எண்" error={tried && f.pharmacistPin !== f.pharmacistPin2} />
            </Row>
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: C.indigo, marginBottom: 8 }}>App மொழி</div>
            {LANGUAGES.map(l => (
              <Choice key={l.key} label={l.label} selected={f.language === l.key} disabled={!l.ready} badge={l.ready ? null : 'விரைவில்'} onClick={() => set('language', l.key)} />
            ))}
            <div style={{ fontSize: 12.5, fontWeight: 800, color: C.indigo, margin: '14px 0 8px' }}>Bill Paper</div>
            {PAPERS.map(p => (
              <Choice key={p.key} label={p.label} sub={p.sub} selected={f.billPaper === p.key} onClick={() => set('billPaper', p.key)} />
            ))}
            <div style={{ marginTop: 10 }}>
              <Field required label="Bill எண் முன்னெழுத்து" value={f.billPrefix}
                onChange={v => setF(prev => ({ ...prev, billPrefix: v.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4), prefixTouched: true }))}
                placeholder="உதா: SBM" hint={`முதல் Bill எண்: ${f.billPrefix || 'B'}1001`} error={tried && !f.billPrefix} />
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div style={{ fontSize: 11.5, color: C.grey, marginBottom: 12 }}>உங்க கடைக்கு Prescription எழுதுற Doctors. பின்னாடியும் சேர்க்கலாம். "Walk-in Customer" தானா சேரும்.</div>
            {f.doctors.map((d, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                <Field label={`Doctor ${i + 1} பெயர்`} value={d.name} onChange={v => setF(prev => ({ ...prev, doctors: prev.doctors.map((x, j) => j === i ? { ...x, name: v } : x) }))} placeholder="Dr. ..." />
                <Field label="Reg. No." value={d.regNo} onChange={v => setF(prev => ({ ...prev, doctors: prev.doctors.map((x, j) => j === i ? { ...x, regNo: v } : x) }))} placeholder="விருப்பம்" />
                <button type="button" onClick={() => setF(prev => ({ ...prev, doctors: prev.doctors.filter((_, j) => j !== i) }))} style={{ marginBottom: 12, background: 'none', border: 'none', cursor: 'pointer', padding: 8 }}><Icon name="trash" size={16} color={C.grey} /></button>
              </div>
            ))}
            <button type="button" onClick={() => setF(prev => ({ ...prev, doctors: [...prev.doctors, { name: '', regNo: '' }] }))} style={{ display: 'flex', alignItems: 'center', gap: 6, background: C.lavender, color: C.indigo, border: 'none', borderRadius: 11, padding: '10px 14px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
              <Icon name="plus" size={14} color={C.indigo} /> இன்னொரு Doctor
            </button>
          </>
        )}

        {step === 5 && (
          <div style={{ background: C.white, borderRadius: 16, padding: 16, boxShadow: '0 4px 16px rgba(0,0,0,0.05)' }}>
            <div style={{ textAlign: 'center', borderBottom: '1px dashed #DDD', paddingBottom: 10, marginBottom: 10 }}>
              <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 18, fontWeight: 700, color: C.indigo }}>{f.name}</div>
              {f.tagline && <div style={{ fontSize: 11, color: C.grey }}>{f.tagline}</div>}
              <div style={{ fontSize: 11, color: C.grey }}>{[f.address, f.town, f.pincode].filter(Boolean).join(', ')}</div>
              <div style={{ fontSize: 11, color: C.grey }}>Ph: {f.phone}{f.gstin ? ` · GSTIN: ${f.gstin}` : ''}</div>
              <div style={{ fontSize: 11, color: C.grey }}>DL No: {f.dlNo20} / {f.dlNo21}</div>
            </div>
            <div style={{ fontSize: 10.5, color: '#9AA1AC', textAlign: 'center', marginBottom: 12 }}>Bill-ல மேல இப்படி வரும்</div>
            {[
              ['Pharmacist', f.pharmacistName + (f.pharmacistRegNo ? ` (${f.pharmacistRegNo})` : '')],
              ['மொழி', LANGUAGES.find(l => l.key === f.language)?.label],
              ['Bill Paper', PAPERS.find(p => p.key === f.billPaper)?.label],
              ['முதல் Bill எண்', `${f.billPrefix}1001`],
              ['Doctors', f.doctors.filter(d => d.name.trim()).map(d => d.name.trim()).join(', ') || 'Walk-in Customer மட்டும்'],
              ['PIN', 'Admin, Pharmacist இரண்டும் set ஆச்சு'],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid #F2F3F6' }}>
                <span style={{ color: C.grey }}>{k}</span><span style={{ fontWeight: 600, textAlign: 'right' }}>{v}</span>
              </div>
            ))}
            <div style={{ fontSize: 11, color: C.grey, marginTop: 10 }}>எல்லாத்தையும் பின்னாடி "Pharmacy Profile"-ல மாத்தலாம்.</div>
          </div>
        )}

        {showErr && (
          <div style={{ background: '#FDEDEA', color: C.coral, fontSize: 12, fontWeight: 600, borderRadius: 10, padding: '9px 12px', margin: '6px 0 12px' }}>
            {problems[step].map(p => <div key={p}>• {p}</div>)}
          </div>
        )}
        {saveError && <div style={{ background: '#FDEDEA', color: C.coral, fontSize: 12, fontWeight: 600, borderRadius: 10, padding: '9px 12px', margin: '6px 0 12px' }}>Save ஆகவில்லை: {saveError}</div>}

        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          {step > 0 && (
            <button type="button" onClick={back} style={{ flex: 1, background: C.white, color: C.ink, border: '1.5px solid #EEF0F4', borderRadius: 14, padding: 13, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>பின்</button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={next} style={{ flex: 2, background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 13, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>அடுத்து</button>
          ) : (
            <button type="button" disabled={saving} onClick={finish} style={{ flex: 2, background: saving ? '#C3C8D6' : `linear-gradient(135deg, ${C.gold}, ${C.orange})`, color: C.indigoDeep, border: 'none', borderRadius: 14, padding: 13, fontSize: 14.5, fontWeight: 800, cursor: saving ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {saving ? <span style={{ width: 16, height: 16, borderRadius: '50%', border: '2.5px solid rgba(45,20,80,0.25)', borderTopColor: C.indigoDeep, animation: 'spin 0.7s linear infinite', display: 'inline-block' }} /> : <Icon name="check" size={16} color={C.indigoDeep} />}
              Setup முடி, கடையை திற
            </button>
          )}
        </div>
        {onSignOut && (
          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <button type="button" onClick={onSignOut} style={{ background: 'none', border: 'none', color: C.grey, fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>Sign Out</button>
          </div>
        )}
      </div>
    </div>
  );
}
