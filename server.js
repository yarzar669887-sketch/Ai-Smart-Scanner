require('dotenv').config();
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const DATA_DIR = path.join(__dirname, 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const FORTUNE_HISTORY_FILE = path.join(DATA_DIR, 'fortune-history.json');
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(HISTORY_FILE)) fs.writeFileSync(HISTORY_FILE, '[]', 'utf8');
if (!fs.existsSync(FORTUNE_HISTORY_FILE)) fs.writeFileSync(FORTUNE_HISTORY_FILE, '[]', 'utf8');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype);
    cb(ok ? null : new Error('JPG, PNG, WEBP သို့မဟုတ် GIF ဓာတ်ပုံကိုသာ တင်ပါ။'), ok);
  }
});

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function readHistory() {
  try {
    const value = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function writeHistory(items) {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(items, null, 2), 'utf8');
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiProvider: 'Google Gemini', aiConfigured: !!process.env.GEMINI_API_KEY });
});

app.get('/api/history', (_req, res) => res.json(readHistory()));
app.post('/api/history', (req, res) => {
  const { category, result } = req.body || {};
  if (!['quantity', 'type', 'color'].includes(category) || !result || !Array.isArray(result.items)) {
    return res.status(400).json({ error: 'History အချက်အလက် မမှန်ပါ။' });
  }
  const items = readHistory();
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    category,
    createdAt: new Date().toISOString(),
    total_count: Number(result.total_count) || 0,
    items: result.items,
    notes: result.notes || ''
  };
  items.unshift(record);
  writeHistory(items.slice(0, 500));
  res.status(201).json(record);
});
app.delete('/api/history/:id', (req, res) => {
  const items = readHistory();
  const next = items.filter(item => item.id !== req.params.id);
  if (next.length === items.length) return res.status(404).json({ error: 'History မတွေ့ပါ။' });
  writeHistory(next);
  res.json({ ok: true });
});


function readFortuneHistory() {
  try { const value = JSON.parse(fs.readFileSync(FORTUNE_HISTORY_FILE, 'utf8')); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function writeFortuneHistory(items) { fs.writeFileSync(FORTUNE_HISTORY_FILE, JSON.stringify(items, null, 2), 'utf8'); }
app.get('/api/fortune-history', (_req, res) => res.json(readFortuneHistory()));
app.delete('/api/fortune-history/:id', (req, res) => {
  const items = readFortuneHistory(); const next = items.filter(x => x.id !== req.params.id);
  if (next.length === items.length) return res.status(404).json({ error: 'History မတွေ့ပါ။' });
  writeFortuneHistory(next); res.json({ ok: true });
});
app.post('/api/fortune', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'ဓာတ်ပုံတစ်ပုံ ရွေးပေးပါ။' });
    const kind = req.body.kind;
    if (!['palm', 'face'].includes(kind)) return res.status(400).json({ error: 'ပုံအမျိုးအစားကို ရွေးပါ။' });
    if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: '.env ထဲတွင် GEMINI_API_KEY ထည့်ပါ။' });
    const prompt = kind === 'palm'
      ? 'Read this palm photo as traditional palmistry entertainment only. Do not claim scientific certainty or make guaranteed predictions. Describe visible major palm lines cautiously, then give a gentle, clearly-for-fun traditional interpretation about relationships, work and money. If the palm or lines are unclear, say so. Respond in Burmese, concise and respectful.'
      : 'First describe only directly visible, non-sensitive visual details in this photo, such as expression, hairstyle, glasses, lighting, and composition. Do NOT infer or guess ethnicity, race, nationality, religion, personality, intelligence, morality, health, or real future events from appearance. Then, purely as playful fictional fortune-telling unrelated to the person’s actual face or identity, give a lighthearted imaginary outlook for the coming days in three sections: အလုပ်/ပညာရေး၊ မိတ်ဆွေ/အချစ်ရေး၊ ငွေကြေး/အခွင့်အရေး. Make clear these are random entertainment-style storytelling, not factual predictions or advice. Respond in Burmese, warm and concise.';
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: req.file.mimetype, data: req.file.buffer.toString('base64') } }] }], generationConfig: { temperature: 0.4 } })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(response.status === 429 ? 429 : 502).json({ error: payload?.error?.message || 'Gemini API ချိတ်ဆက်မှု မအောင်မြင်ပါ။' });
    const answer = (payload?.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('').trim();
    if (!answer) throw new Error('AI က အဖြေမပြန်ပေးပါ။ ထပ်စမ်းပါ။');
    const record = { id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`, kind, createdAt: new Date().toISOString(), answer };
    const history = readFortuneHistory(); history.unshift(record); writeFortuneHistory(history.slice(0, 300));
    res.json(record);
  } catch (error) { console.error(error); res.status(500).json({ error: error.message || 'ဗေဒင်ဖတ်ရာတွင် ပြဿနာဖြစ်နေပါသည်။' }); }
});

app.post('/api/analyze', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'ဓာတ်ပုံတစ်ပုံ ရွေးပေးပါ။' });
    const prompts = {
      quantity: 'FOCUS: COUNTING. Count visible individual objects as accurately as possible. Group by object name and color. Prioritize quantity and explain uncertainty.',
      type: 'FOCUS: OBJECT TYPE / CATEGORY. Identify and group different object types. Count each type and provide main color when visible.',
      color: 'FOCUS: COLOR. Group visible objects by their main color first, then identify object type and count each group.'
    };
    const category = req.body.category;
    if (!prompts[category]) return res.status(400).json({ error: 'Scan အမျိုးအစားကို ရွေးချယ်ပါ။' });
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: '.env ဖိုင်ထဲတွင် GEMINI_API_KEY ထည့်ပါ။' });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const imageBase64 = req.file.buffer.toString('base64');
    const prompt = `${prompts[category]}\nAnalyze this inventory photo. Return ONLY valid JSON with this exact shape: {"total_count":number,"items":[{"name":"short object name","category":"broad category","color":"main visible color","quantity":number,"confidence":"high|medium|low"}],"notes":"short Burmese note"}. Count distinct visible objects, not printed patterns or parts. Do not invent hidden objects. If exact counting is difficult, estimate cautiously and lower confidence. Use Burmese labels where practical.`;

    const apiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [
          { text: prompt },
          { inline_data: { mime_type: req.file.mimetype, data: imageBase64 } }
        ] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
      })
    });

    const payload = await apiResponse.json().catch(() => ({}));
    if (!apiResponse.ok) {
      const providerMessage = payload?.error?.message || `Gemini API error (${apiResponse.status})`;
      const status = [400, 401, 403, 404, 429].includes(apiResponse.status) ? apiResponse.status : 502;
      const friendly = apiResponse.status === 429
        ? 'Gemini API အသုံးပြုခွင့်/Quota ပြည့်နေခြင်း သို့မဟုတ် Free Tier ကန့်သတ်ချက်ဖြစ်နိုင်ပါတယ်။ AI Studio ရဲ့ Rate limits ကို စစ်ဆေးပါ။'
        : apiResponse.status === 403
          ? 'Gemini API ခွင့်ပြုချက်မရပါ။ API Key နဲ့ AI Studio Project/Free Tier အခြေအနေကို စစ်ဆေးပါ။'
          : providerMessage;
      return res.status(status).json({ error: friendly, providerMessage });
    }

    const raw = (payload?.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('').trim()
      .replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    if (!raw) throw new Error('Gemini က ရလဒ်မပြန်ပေးပါ။ ပုံကို ပြန်တင်ပြီး ထပ်စမ်းပါ။');
    const result = JSON.parse(raw);
    if (!Array.isArray(result.items)) throw new Error('AI ရလဒ်ပုံစံ မမှန်ပါ။');
    result.total_count = result.items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Scan လုပ်ရာတွင် ပြဿနာဖြစ်နေပါသည်။' });
  }
});

app.use((error, _req, res, _next) => res.status(400).json({ error: error.message || 'Upload မအောင်မြင်ပါ။' }));
const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`AI Smart Scanner (Gemini) running at http://localhost:${port}`));
