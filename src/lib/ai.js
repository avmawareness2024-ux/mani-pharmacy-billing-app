import { supabase } from './supabaseClient.js';

export async function lookupComposition(productName) {
  const { data, error } = await supabase.functions.invoke('lookup-composition', {
    body: { productName },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data?.composition || '';
}

export const isPdfDataUrl = (u) => typeof u === 'string' && u.startsWith('data:application/pdf');

// Open a PDF data URL in a new tab (browsers block opening data: URLs directly).
export function openPdfDataUrl(u) {
  const b64 = u.split(',')[1] || '';
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Shrink a photo before sending it, so a phone picture uploads quickly.
export function shrinkImage(dataUrl, maxSide = 1800, quality = 0.82) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

// Reads a supplier's purchase bill photo on the server (Gemini). Returns
// { result } or { error } where error is a short code the screen explains.
export async function readBillPhoto(dataUrl) {
  // A PDF bill is sent as it is; only photos are shrunk.
  const image = isPdfDataUrl(dataUrl) ? dataUrl : await shrinkImage(dataUrl);
  if (image.length > 8_000_000) return { error: 'too_big' };
  const { data, error } = await supabase.functions.invoke('read-bill', { body: { image } });
  if (error) return { error: 'network' };
  return data || { error: 'ai_failed' };
}
