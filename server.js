require('dotenv').config();

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const HISTORY_FILE = path.join(ROOT, 'history.json');
const FORTUNE_HISTORY_FILE = path.join(ROOT, 'fortune-history.json');

app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('JPG, PNG, WEBP သို့မဟုတ် GIF ပုံကိုသာ တင်ပါ။'));
  }
});

function readJson(file) {
  try {
    if (!fs.existsSync(file)) return [];
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(value) ? value : [];
  } catch (error) {
    console.error(`Could not read ${path.basename(file)}:`, error.message);
    return [];
  }
}

function writeJson(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
}

// Serve website files directly from the repository root.
app.use(express.static(ROOT, {
  index: 'index.html',
  dotfiles: 'ignore',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  }
}));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

// Scanner history
app.get('/api/history', (req, res) => res.json(readJson(HISTORY_FILE)));

app.post('/api/history', (req, res) => {
  try {
    const { category, result } = req.body || {};
    if (!['quantity', 'type', 'color'].includes(category) || !result || !Array.isArray(result.items)) {
      return res.status(400).json({ error: 'History အချက်အလက် မမှန်ပါ။' });
    }
    const items = readJson(HISTORY_FILE);
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      category,
      createdAt: new Date().toISOString(),
      total_count: Number(result.total_count) || 0,
      items: result.items,
      notes: result.notes || ''
    };
    items.unshift(record);
    writeJson(HISTORY_FILE, items.slice(0, 500));
    res.status(201).json(record);
  } catch (error) {
    console.error('Save scanner history error:', error);
    res.status(500).json({ error: 'History သိမ်းဆည်းမှု မအောင်မြင်ပါ။' });
  }
});

app.delete('/api/history/:id', (req, res) => {
  const items = readJson(HISTORY_FILE);
  const next = items.filter(item => item.id !== req.params.id);
  if (next.length === items.length) return res.status(404).json({ error: 'History မတွေ့ပါ။' });
  writeJson(HISTORY_FILE, next);
  res.json({ ok: true });
});

// Fortune history
app.get('/api/fortune-history', (req, res) => res.json(readJson(FORTUNE_HISTORY_FILE)));

app.delete('/api/fortune-history/:id', (req, res) => {
  const items = readJson(FORTUNE_HISTORY_FILE);
  const next = items.filter(item => item.id !== req.params.id);
  if (next.length === items.length) return res.status(404).json({ error: 'History မတွေ့ပါ။' });
  writeJson(FORTUNE_HISTORY_FILE, next);
  res.json({ ok: true });
});

async function callGemini(prompt, image) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Render Environment မှာ GEMINI_API_KEY မထည့်ရသေးပါ။');

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: image.mimetype, data: image.buffer.toString('base64') } }
        ]
      }],
      generationConfig: { temperature: 0.3 }
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Gemini API Error: ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  const answer = (payload?.candidates?.[0]?.content?.parts || [])
    .map(part => part.text || '').join('').trim();
  if (!answer) throw new Error('Gemini က အဖြေမပြန်ပေးပါ။');
  return answer;
}

// AI scanner endpoint
app.post('/api/analyze', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'ဓာတ်ပုံတစ်ပုံ ရွေးပေးပါ။' });
    const category = req.body.category;
    const prompts = {
      quantity: 'Count visible individual objects accurately. Group by object name and color.',
      type: 'Identify and group different visible object types. Count each type and give its main color.',
      color: 'Group visible objects by their main color first, then identify object type and count each group.'
    };
    if (!prompts[category]) return res.status(400).json({ error: 'Scan အမျိုးအစားကို ရွေးချယ်ပါ။' });

    const prompt = `${prompts[category]}\n\nAnalyze this inventory photo. Return ONLY valid JSON in this shape:\n{"total_count":0,"items":[{"name":"object name","category":"category","color":"color","quantity":0,"confidence":"high"}],"notes":"short Burmese note"}\nDo not invent hidden objects. Use Burmese labels where practical.`;
    const raw = await callGemini(prompt, req.file);
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const result = JSON.parse(cleaned);
    if (!Array.isArray(result.items)) throw new Error('AI ရလဒ်ပုံစံ မမှန်ပါ။');
    result.total_count = result.items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
    res.json(result);
  } catch (error) {
    console.error('Scanner error:', error);
    res.status(error.status || 500).json({ error: error.message || 'Scan လုပ်ရာတွင် ပြဿနာဖြစ်နေပါသည်။' });
  }
});

// Fortune endpoint: entertainment only; does not identify a person from a face.
app.post('/api/fortune', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'ဓာတ်ပုံတစ်ပုံ ရွေးပေးပါ။' });
    const kind = req.body.kind;
    if (!['palm', 'face'].includes(kind)) return res.status(400).json({ error: 'ပုံအမျိုးအစားကို ရွေးပါ။' });

    const prompt = kind === 'palm'
      ? 'Read this palm photo as traditional palmistry entertainment only. Describe visible major palm lines cautiously. Do not claim scientific certainty or guaranteed predictions. Respond in Burmese.'
      : 'Describe only directly visible, non-sensitive visual details. Do not identify the person or infer identity, ethnicity, nationality, religion, personality, intelligence, morality, or health. Then provide a clearly fictional, playful fortune story unrelated to the face. State that it is entertainment, not factual prediction. Respond in Burmese.';

    const answer = await callGemini(prompt, req.file);
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      createdAt: new Date().toISOString(),
      answer
    };
    const history = readJson(FORTUNE_HISTORY_FILE);
    history.unshift(record);
    writeJson(FORTUNE_HISTORY_FILE, history.slice(0, 300));
    res.json(record);
  } catch (error) {
    console.error('Fortune error:', error);
    res.status(error.status || 500).json({ error: error.message || 'ဗေဒင်ဖတ်ရာတွင် ပြဿနာဖြစ်နေပါသည်။' });
  }
});

app.use((error, req, res, next) => {
  console.error('Request error:', error);
  res.status(400).json({ error: error.message || 'Upload မအောင်မြင်ပါ။' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`AI Smart Scanner running on port ${PORT}`);
});
