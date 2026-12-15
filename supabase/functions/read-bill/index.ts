// Reads a pharmacy purchase bill (supplier invoice) photo with Google Gemini and
// returns the supplier, invoice and line items as JSON for the purchase form.
// The Gemini key is a Supabase Edge Function secret (GEMINI_API_KEY) that the
// shop owner adds in the Supabase dashboard; it never reaches the browser.
// Only signed-in users can call this function (JWT verification on, plus a user check).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_bill: { type: 'BOOLEAN', description: 'true only if the photo is a medicine purchase invoice or bill from a supplier' },
    supplier: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        gstin: { type: 'STRING' },
        address: { type: 'STRING' },
        phone: { type: 'STRING' },
        invoice_no: { type: 'STRING' },
        invoice_date: { type: 'STRING', description: 'YYYY-MM-DD' },
      },
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING', description: 'product name with strength and form as printed' },
          mfr: { type: 'STRING' },
          pack: { type: 'STRING', description: 'pack size as printed, e.g. 10S, 15S, 100ML' },
          batch: { type: 'STRING' },
          hsn: { type: 'STRING' },
          expiry: { type: 'STRING', description: 'YYYY-MM-01 from an MM/YY or MM/YYYY expiry; empty if not printed' },
          qty: { type: 'NUMBER', description: 'billed quantity in packs, excluding free quantity' },
          free_qty: { type: 'NUMBER' },
          rate: { type: 'NUMBER', description: 'purchase rate per pack before GST' },
          mrp: { type: 'NUMBER', description: 'MRP per pack' },
          gst: { type: 'NUMBER', description: 'GST percent, e.g. 5, 12, 18' },
        },
        required: ['name'],
      },
    },
  },
  required: ['is_bill', 'items'],
};

const PROMPT = `This photo or PDF should be a purchase invoice that an Indian pharmacy received from its medicine distributor.
Read every product line and the supplier header exactly as printed. Rules:
- Do not guess. Leave a field empty (or 0 for numbers) when it is not printed or not readable.
- qty is the billed quantity in packs; put free/scheme quantity in free_qty.
- rate is the purchase rate per pack before GST; mrp is the MRP per pack.
- Expiry like 03/27 or 03/2027 becomes 2027-03-01.
- invoice_date as YYYY-MM-DD.
- If it is not such a bill, set is_bill to false and return no items.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  // The gateway accepts the public anon key too, so check for a real signed-in user.
  const auth = req.headers.get('Authorization') || '';
  const userRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') || '' },
  }).catch(() => null);
  if (!userRes || !userRes.ok) return json({ error: 'not_signed_in' }, 401);

  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) return json({ error: 'no_key' });
  // Google retires models for new keys, so try a short list in order and move on
  // when one is not available (404). GEMINI_MODEL, if set, is tried first.
  const models = [Deno.env.get('GEMINI_MODEL'), 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash-lite']
    .filter((v, i, a): v is string => !!v && a.indexOf(v) === i);

  let image = '';
  try { ({ image } = await req.json()); } catch { return json({ error: 'bad_request' }, 400); }
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(image || '');
  if (!m) return json({ error: 'bad_image' }, 400);
  if (m[2].length > 8_000_000) return json({ error: 'too_big' }, 413);

  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: m[1], data: m[2] } }, { text: PROMPT }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA },
  });
  let res: Response | null = null;
  let used = '';
  for (const model of models) {
    used = model;
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body,
    });
    if (res.status !== 404) break;
    console.error('gemini model not available', model);
    await res.body?.cancel();
  }
  if (!res || res.status === 404) return json({ error: 'ai_failed' });
  console.log('gemini model', used, res.status);
  if (res.status === 429) return json({ error: 'busy' });
  if (!res.ok) {
    console.error('gemini', res.status, (await res.text()).slice(0, 500));
    return json({ error: res.status === 400 || res.status === 403 ? 'key_or_request' : 'ai_failed' });
  }
  const out = await res.json();
  const text = out?.candidates?.[0]?.content?.parts
    ?.filter((p: { thought?: boolean }) => !p.thought)
    .map((p: { text?: string }) => p.text || '').join('') || '';
  try {
    return json({ result: JSON.parse(text) });
  } catch {
    return json({ error: 'ai_failed' });
  }
});
