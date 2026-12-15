import React, { useEffect, useRef, useState } from 'react';
import { C, Icon } from '../lib/constants.jsx';

// Full-screen camera capture: live getUserMedia preview -> capture to JPEG data URL,
// with a gallery file-picker fallback (also used when the camera is unavailable/denied).
// allowPdf: the gallery picker also offers PDF files (supplier bills often come as PDFs).
// maxPhotos > 1: collect up to that many photos (camera shots and/or gallery
// picks) and return them as an array with onCapture(array).
export default function CameraCaptureModal({ title = 'Photo எடு', onCapture, onClose, allowPdf = false, maxPhotos = 1 }) {
  const multi = maxPhotos > 1;
  const [shots, setShots] = useState([]);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);
  const [capturedUrl, setCapturedUrl] = useState(null);
  // Laptops often list a phone-link or virtual camera first, which shows only a
  // placeholder picture. Let the user switch cameras, and remember the choice.
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState(() => { try { return localStorage.getItem('cameraDeviceId') || ''; } catch { return ''; } });

  const stopStream = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  const startCamera = async (wantedId = deviceId) => {
    stopStream();
    setStarting(true);
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setStarting(false);
      setError('இந்த Browser-ல் Camera Access Support இல்லை. Chrome/Edge (Android அல்லது Desktop) பயன்படுத்துங்க. / Camera access isn\'t supported in this browser — use Chrome or Edge.');
      return;
    }
    try {
      const video = wantedId ? { deviceId: { exact: wantedId } } : { facingMode: 'environment' };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      } catch (firstErr) {
        if (!wantedId) throw firstErr;
        // Saved camera is gone (unplugged): fall back to the default one.
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        try { localStorage.removeItem('cameraDeviceId'); } catch { /* ignore */ }
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStarting(false);
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices(all.filter(d => d.kind === 'videoinput'));
        const activeId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
        if (activeId) setDeviceId(activeId);
      } catch { /* device list is optional */ }
    } catch (err) {
      setStarting(false);
      setError(err.name === 'NotAllowedError'
        ? 'Camera Permission கொடுக்கவில்லை. Browser Address Bar-ல் Camera Icon Click பண்ணி Allow பண்ணுங்க. / Camera permission was denied — allow it from the browser address bar.'
        : `Camera Access முடியவில்லை: ${err.message} / Could not access the camera.`);
    }
  };

  useEffect(() => {
    startCamera();
    return () => stopStream();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    setCapturedUrl(canvas.toDataURL('image/jpeg', 0.85));
    stopStream();
  };

  const switchCamera = () => {
    if (devices.length < 2) return;
    const idx = devices.findIndex(d => d.deviceId === deviceId);
    const next = devices[(idx + 1) % devices.length];
    setDeviceId(next.deviceId);
    try { localStorage.setItem('cameraDeviceId', next.deviceId); } catch { /* ignore */ }
    startCamera(next.deviceId);
  };

  const retake = () => {
    setCapturedUrl(null);
    startCamera();
  };

  const finishMulti = (list) => { stopStream(); onCapture(list); };
  const confirmCaptured = () => {
    if (!multi) { stopStream(); onCapture(capturedUrl); return; }
    const next = [...shots, capturedUrl];
    setShots(next);
    setCapturedUrl(null);
    if (next.length >= maxPhotos) finishMulti(next);
    else startCamera();
  };

  const readFile = (file) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
  const handleFile = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (!multi) { const url = await readFile(files[0]); if (url) { stopStream(); onCapture(url); } return; }
    const urls = (await Promise.all(files.slice(0, maxPhotos - shots.length).map(readFile))).filter(Boolean);
    const next = [...shots, ...urls];
    setShots(next);
    if (next.length >= maxPhotos) finishMulti(next);
  };

  const handleClose = () => { stopStream(); onClose(); };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(10,10,14,0.95)', zIndex: 400, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <input ref={fileInputRef} type="file" accept={allowPdf ? 'image/*,application/pdf,.pdf' : 'image/*'} multiple={multi} onChange={handleFile} style={{ display: 'none' }} />
      <div style={{ color: C.white, fontSize: 14, fontWeight: 700, marginBottom: multi ? 6 : 14 }}>{title}</div>
      {multi && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          {shots.map((u, i) => <img key={i} src={u} alt={`${i + 1}`} style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, border: `2px solid ${C.white}` }} />)}
          <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>{shots.length}/{maxPhotos} பக்கம்</span>
          {shots.length > 0 && (
            <button onClick={() => finishMulti(shots)} style={{ background: C.green, color: C.white, border: 'none', borderRadius: 18, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>முடிந்தது ({shots.length})</button>
          )}
        </div>
      )}

      {error && (
        <div style={{ background: C.white, borderRadius: 16, padding: 22, maxWidth: 340, width: '100%', textAlign: 'center' }}>
          <Icon name="alert" size={28} color={C.coral} />
          <div style={{ fontSize: 12.5, color: C.ink, marginTop: 10, lineHeight: 1.6 }}>{error}</div>
          <button onClick={() => fileInputRef.current?.click()} style={{ marginTop: 16, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: C.green, color: C.white, border: 'none', borderRadius: 12, padding: 13, fontWeight: 700, cursor: 'pointer' }}>
            <Icon name="gallery" size={16} color={C.white} /> Gallery-ல் இருந்து Choose பண்ணு{allowPdf ? ' (Photo / PDF)' : ''}
          </button>
          <button onClick={handleClose} style={{ marginTop: 10, width: '100%', background: 'none', border: 'none', color: C.grey, padding: 10, cursor: 'pointer' }}>மூடு</button>
        </div>
      )}

      {!error && !capturedUrl && (
        <>
          <div style={{ width: '100%', maxWidth: 380, aspectRatio: '3/4', background: '#111', borderRadius: 18, overflow: 'hidden', position: 'relative' }}>
            <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            {starting && (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: C.white }}>
                <div style={{ width: 30, height: 30, borderRadius: '50%', border: `3px solid rgba(255,255,255,0.25)`, borderTopColor: C.white, animation: 'spin 0.8s linear infinite' }} />
                <span style={{ fontSize: 12 }}>Camera Start ஆகுது...</span>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 18, marginTop: 22, alignItems: 'center' }}>
            <button onClick={() => fileInputRef.current?.click()} style={{ width: 46, height: 46, borderRadius: '50%', border: `2px solid ${C.white}`, background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} title="Gallery">
              <Icon name="gallery" size={18} color={C.white} />
            </button>
            <button onClick={capture} disabled={starting} style={{ width: 68, height: 68, borderRadius: '50%', border: `4px solid ${C.white}`, background: starting ? '#666' : C.blue, cursor: starting ? 'default' : 'pointer' }} title="Capture" />
            <button onClick={handleClose} style={{ width: 46, height: 46, borderRadius: '50%', border: `2px solid ${C.white}`, background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} title="Close">
              <Icon name="x" size={18} color={C.white} />
            </button>
          </div>
          <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, marginTop: 10 }}>{allowPdf ? 'Gallery / PDF' : 'Gallery'} · Capture · Close</div>
          {devices.length > 1 && (
            <button onClick={switchCamera} style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 8, background: C.white, color: C.ink, border: 'none', borderRadius: 22, padding: '10px 18px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
              <Icon name="camera" size={15} color={C.indigo} /> Camera மாற்று ({devices.findIndex(d => d.deviceId === deviceId) + 1}/{devices.length})
            </button>
          )}
          <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 11.5, marginTop: 12, maxWidth: 340, textAlign: 'center', lineHeight: 1.6 }}>
            படம் வரலையா? {devices.length > 1 ? '"Camera மாற்று" அழுத்துங்க, அல்லது ' : ''}இடது பக்க Gallery button-ல ஏற்கனவே எடுத்த photo{allowPdf ? ' அல்லது download பண்ண PDF bill' : ''}-ஐ choose பண்ணுங்க.
          </div>
        </>
      )}

      {!error && capturedUrl && (
        <>
          <img src={capturedUrl} alt="captured" style={{ width: '100%', maxWidth: 380, borderRadius: 18, objectFit: 'cover' }} />
          <div style={{ display: 'flex', gap: 12, marginTop: 20, width: '100%', maxWidth: 380 }}>
            <button onClick={retake} style={{ flex: 1, padding: 14, borderRadius: 12, border: `1.5px solid ${C.white}`, background: 'none', color: C.white, fontWeight: 700, cursor: 'pointer' }}>மறுபடியும் எடு</button>
            <button onClick={confirmCaptured} style={{ flex: 1, padding: 14, borderRadius: 12, border: 'none', background: C.green, color: C.white, fontWeight: 700, cursor: 'pointer' }}>{multi && shots.length + 1 < maxPhotos ? 'சரி, அடுத்த பக்கம்' : 'Use பண்ணு'}</button>
          </div>
        </>
      )}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
