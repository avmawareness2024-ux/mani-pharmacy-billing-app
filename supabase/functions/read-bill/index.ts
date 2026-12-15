// Reads a pharmacy purchase bill (photo or PDF) or up to 3 photos of a product
// pack with Google Gemini, or looks up a product's composition by name, and
// returns JSON for the purchase form. kind: 'bill' (default) | 'product' | 'lookup'.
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

// Facts the bill or pack may not print, from what the model knows about the
// Indian brand. Left empty when it is not sure.
const CATEGORIES = ['Fever & Pain', 'Antibiotics', 'General Health', 'Allergy', 'Respiratory', 'Digestive', 'Mental Health', 'Baby Care', 'Other'];
const DRUG_INFO = {
  composition: { type: 'STRING', description: 'active ingredients with strength, e.g. "Paracetamol (650mg)" or "Cefixime (200mg) + Ofloxacin (200mg)"; empty if not sure' },
  category: { type: 'STRING', description: `exactly one of: ${CATEGORIES.join(', ')}; empty if not sure` },
  schedule: { type: 'STRING', description: 'schedule under the Indian Drugs and Cosmetics Rules: exactly one of H, H1, X, or None for OTC/cosmetics; empty if not sure' },
};

const PRODUCT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_product: { type: 'BOOLEAN', description: 'true only if the photos show a medicine or pharmacy product pack' },
    name: { type: 'STRING', description: 'brand name with strength and form as printed' },
    mfr: { type: 'STRING', description: 'manufacturer or marketer as printed' },
    batch: { type: 'STRING' },
    expiry: { type: 'STRING', description: 'YYYY-MM-01 from the printed expiry; empty if not printed' },
    mrp: { type: 'NUMBER', description: 'MRP of the pack as printed; 0 if not printed' },
    pack: { type: 'STRING', description: 'pack size, e.g. 10S, 15S, 100ML' },
    hsn: { type: 'STRING' },
    ...DRUG_INFO,
  },
  required: ['is_product'],
};

const LOOKUP_SCHEMA = { type: 'OBJECT', properties: { ...DRUG_INFO } };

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
          ...DRUG_INFO,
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
- composition, category and schedule are usually not printed: fill them from what you know about that Indian brand, and leave them empty when you are not sure.
- If it is not such a bill, set is_bill to false and return no items.`;

const PRODUCT_PROMPT = `These 1 to 3 photos show the sides of one medicine or pharmacy product pack sold in India.
Read the name, manufacturer, batch number, expiry, MRP, pack size and composition exactly as printed. Rules:
- Do not guess printed fields. Leave a field empty (or 0) when it is not printed or not readable.
- Expiry like 03/27, MAR 2027 or 03/2027 becomes 2027-03-01.
- Take composition from the pack when printed; otherwise from what you know about the brand, or empty if not sure.
- category and schedule from the pack (e.g. "Schedule H drug" warning, Rx symbol) or what you know about the brand; empty if not sure.
- If the photos do not show such a product, set is_product to false.`;

const lookupPrompt = (name: string) => `For the medicine or pharmacy product sold in India named "${name.slice(0, 120)}", give its composition (active ingredients with strengths), the best fitting category, and its schedule under the Drugs and Cosmetics Rules (H, H1, X, or None). Leave any field empty when you are not sure.`;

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
  // when one is not available (404) or overloaded (503). GEMINI_MODEL, if set, is tried first.
  const models = [Deno.env.get('GEMINI_MODEL'), 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash-lite']
    .filter((v, i, a): v is string => !!v && a.indexOf(v) === i);

  let payload: { kind?: string; image?: string; images?: string[]; name?: string } = {};
  try { payload = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const kind = payload.kind || 'bill';
  const parseFile = (u: unknown) => /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(typeof u === 'string' ? u : '');

  let parts: unknown[] = [];
  let prompt = PROMPT;
  let schema: unknown = SCHEMA;
  if (kind === 'bill') {
    const m = parseFile(payload.image);
    if (!m) return json({ error: 'bad_image' }, 400);
    if (m[2].length > 8_000_000) return json({ error: 'too_big' }, 413);
    parts = [{ inlineData: { mimeType: m[1], data: m[2] } }];
  } else if (kind === 'product') {
    const files = (payload.images || []).slice(0, 3).map(parseFile);
    if (!files.length || files.some(f => !f || f[1] === 'application/pdf')) return json({ error: 'bad_image' }, 400);
    if (files.reduce((n, f) => n + f![2].length, 0) > 8_000_000) return json({ error: 'too_big' }, 413);
    parts = files.map(f => ({ inlineData: { mimeType: f![1], data: f![2] } }));
    prompt = PRODUCT_PROMPT; schema = PRODUCT_SCHEMA;
  } else if (kind === 'lookup') {
    const name = String(payload.name || '').trim();
    if (!name) return json({ error: 'bad_request' }, 400);
    prompt = lookupPrompt(name); schema = LOOKUP_SCHEMA;
  } else return json({ error: 'bad_request' }, 400);

  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [...parts, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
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
    // 404: model retired for this key; 503: model overloaded. Try the next one.
    if (res.status !== 404 && res.status !== 503) break;
    console.error('gemini model not available', model, res.status);
    await res.body?.cancel();
  }
  if (!res) return json({ error: 'ai_failed' });
  if (res.status === 503) return json({ error: 'busy' });
  if (res.status === 404) return json({ error: 'ai_failed' });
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
