import React, { useState } from 'react';
import { C, Icon } from '../lib/constants.jsx';
import { supabase, MULTI_SHOP } from '../lib/supabaseClient.js';

export default function LoginScreen() {
  const [mode, setMode] = useState('signin'); // signin | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [signupDone, setSignupDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) return;
    setLoading(true);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          // Email confirmation is on for this project — no session yet.
          setSignupDone(true);
        }
      }
    } catch (err) {
      const m = err.message || '';
      if (/not confirmed/i.test(m)) setError('Email இன்னும் உறுதி ஆகல. Email-ல வந்த link-ஐ அழுத்திட்டு மீண்டும் Sign In பண்ணுங்க.');
      else if (/invalid login/i.test(m)) setError('Email அல்லது Password தவறு. Account உருவாக்கும்போது போட்ட Password-ஐயே போடுங்க.');
      else if (/already registered/i.test(m)) setError('இந்த Email-ல ஏற்கனவே Account இருக்கு. Sign In பண்ணுங்க.');
      else if (/rate limit|security purposes/i.test(m)) setError('கொஞ்ச நேரம் கழிச்சு மீண்டும் முயற்சி பண்ணுங்க.');
      else setError(m || 'ஏதோ தவறு நடந்தது');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: `linear-gradient(135deg, ${C.indigo} 0%, ${C.indigoDeep} 100%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: "'Poppins', system-ui, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=Baloo+2:wght@600;700;800&display=swap');
        * { box-sizing: border-box; }
        button, input { font-family: inherit; }
        @keyframes spin { to { transform: rotate(360deg); } }
        button { transition: transform 0.12s ease, filter 0.12s ease; }
        button:not(:disabled):hover { filter: brightness(1.06); }
        button:not(:disabled):active { transform: scale(0.96); }
      `}</style>

      <div style={{ width: '100%', maxWidth: 380, background: C.white, borderRadius: 24, padding: '32px 28px', boxShadow: '0 20px 60px rgba(0,0,0,0.35)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 24 }}>
          <div style={{ width: 54, height: 54, borderRadius: 15, background: `linear-gradient(135deg, ${C.gold}, ${C.orange})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 24, color: C.indigoDeep, boxShadow: '0 4px 12px rgba(240,166,35,0.4)', marginBottom: 12 }}>℞</div>
          <div style={{ fontFamily: "'Baloo 2', sans-serif", fontSize: 21, fontWeight: 700, color: C.ink }}>{MULTI_SHOP ? 'Pharmacy Billing' : 'மணி பார்மசி'}</div>
          <div style={{ color: C.grey, fontSize: 12, marginTop: 2 }}>{MULTI_SHOP ? 'மருந்தகத்துக்கான Billing App' : 'உங்கள் ஆரோக்கியம் எங்கள் பொறுப்பு'}</div>
        </div>

        {signupDone ? (
          <div style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: C.mint, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <Icon name="check" size={26} color={C.green} />
            </div>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: C.ink, marginBottom: 6 }}>Account உருவாக்கப்பட்டது!</div>
            <div style={{ fontSize: 12.5, color: C.grey, marginBottom: 20, lineHeight: 1.6 }}>
              உங்கள் Email-க்கு அனுப்பிய Confirmation Link-ஐ Click பண்ணிய பிறகு Sign In பண்ணுங்க.
            </div>
            <button onClick={() => { setSignupDone(false); setMode('signin'); }} style={{ width: '100%', background: C.blue, color: C.white, border: 'none', borderRadius: 14, padding: 13, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>
              Sign In பக்கத்திற்கு செல்
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Email</div>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={MULTI_SHOP ? "owner@yourshop.com" : "owner@manipharmacy.com"} required
              style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13.5, marginBottom: 14, background: C.cream }} />

            <div style={{ fontSize: 11.5, fontWeight: 700, color: C.grey, marginBottom: 6 }}>Password</div>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required minLength={6}
              style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 12, border: `1.5px solid #EEF0F4`, fontSize: 13.5, marginBottom: 16, background: C.cream }} />

            {error && (
              <div style={{ background: '#FDEDEA', color: C.coral, fontSize: 12, fontWeight: 600, borderRadius: 10, padding: '9px 12px', marginBottom: 14 }}>{error}</div>
            )}

            <button type="submit" disabled={loading} style={{ width: '100%', background: loading ? '#C3C8D6' : `linear-gradient(135deg, ${C.gold}, ${C.orange})`, color: C.indigoDeep, border: 'none', borderRadius: 16, padding: 14, fontSize: 15, fontWeight: 800, cursor: loading ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {loading ? (
                <span style={{ width: 16, height: 16, borderRadius: '50%', border: '2.5px solid rgba(45,20,80,0.25)', borderTopColor: C.indigoDeep, animation: 'spin 0.7s linear infinite', display: 'inline-block' }} />
              ) : (
                <Icon name={mode === 'signin' ? 'arrow' : 'plus'} size={17} color={C.indigoDeep} />
              )}
              {mode === 'signin' ? 'Sign In' : 'Account உருவாக்கு'}
            </button>

            <div style={{ textAlign: 'center', marginTop: 18, fontSize: 12.5, color: C.grey }}>
              {mode === 'signin' ? (
                <>கணக்கு இல்லையா? <button type="button" onClick={() => { setMode('signup'); setError(''); }} style={{ background: 'none', border: 'none', color: C.blue, fontWeight: 700, cursor: 'pointer', fontSize: 12.5, padding: 0 }}>புதிய Account உருவாக்கு</button></>
              ) : (
                <>ஏற்கனவே Account இருக்கா? <button type="button" onClick={() => { setMode('signin'); setError(''); }} style={{ background: 'none', border: 'none', color: C.blue, fontWeight: 700, cursor: 'pointer', fontSize: 12.5, padding: 0 }}>Sign In பண்ணுங்க</button></>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
