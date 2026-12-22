require('dotenv').config();

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

// Data files
const HISTORY_FILE = path.join(ROOT, 'history.json');
const FORTUNE_HISTORY_FILE = path.join(ROOT, 'fortune-history.json');

// Create history files if missing
if (!fs.existsSync(HISTORY_FILE)) {
  fs.writeFileSync(HISTORY_FILE, '[]', 'utf8');
}

if (!fs.existsSync(FORTUNE_HISTORY_FILE)) {
  fs.writeFileSync(FORTUNE_HISTORY_FILE, '[]', 'utf8');
}

// Upload settings
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif'
    ];

    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('JPG, PNG, WEBP သို့မဟုတ် GIF ပုံကိုသာ တင်ပါ။'));
    }
  }
});

app.use(express.json({ limit: '1mb' }));

// =====================================
// STATIC WEBSITE FILES (ROOT DIRECTORY)
// =====================================

app.get('/', (req, res) => {
  res.sendFile(path.join(ROOT, 'index.html'));
});

app.get('/index.html', (req, res) => {
  res.sendFile(path.join(ROOT, 'index.html'));
});

app.get('/fortune.html', (req, res) => {
  res.sendFile(path.join(ROOT, 'fortune.html'));
});

app.get('/style.css', (req, res) => {
  res.sendFile(path.join(ROOT, 'style.css'));
});

app.get('/app.js', (req, res) => {
  res.sendFile(path.join(ROOT, 'app.js'));
});

app.get('/fortune.js', (req, res) => {
  res.sendFile(path.join(ROOT, 'fortune.js'));
});

// =====================================
// HISTORY FUNCTIONS
// =====================================

function readHistory() {
  try {
    const data = JSON.parse(
      fs.readFileSync(HISTORY_FILE, 'utf8')
    );

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('History read error:', error);
    return [];
  }
}

function writeHistory(items) {
  fs.writeFileSync(
    HISTORY_FILE,
    JSON.stringify(items, null, 2),
    'utf8'
  );
}

function readFortuneHistory() {
  try {
    const data = JSON.parse(
      fs.readFileSync(FORTUNE_HISTORY_FILE, 'utf8')
    );

    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('Fortune history read error:', error);
    return [];
  }
}

function writeFortuneHistory(items) {
  fs.writeFileSync(
    FORTUNE_HISTORY_FILE,
    JSON.stringify(items, null, 2),
    'utf8'
  );
}

// =====================================
// HEALTH CHECK
// =====================================

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    aiProvider: 'Google Gemini',
    aiConfigured: !!process.env.GEMINI_API_KEY
  });
});

// =====================================
// SCAN HISTORY
// =====================================

app.get('/api/history', (req, res) => {
  res.json(readHistory());
});

app.post('/api/history', (req, res) => {
  try {
    const { category, result } = req.body || {};

    if (
      !['quantity', 'type', 'color'].includes(category) ||
      !result ||
      !Array.isArray(result.items)
    ) {
      return res.status(400).json({
        error: 'History အချက်အလက် မမှန်ပါ။'
      });
    }

    const items = readHistory();

    const record = {
      id: ${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)},
      category,
      createdAt: new Date().toISOString(),
      total_count: Number(result.total_count) || 0,
      items: result.items,
      notes: result.notes || ''
    };

    items.unshift(record);

    writeHistory(items.slice(0, 500));

    res.status(201).json(record);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: 'History သိမ်းဆည်းမှု မအောင်မြင်ပါ။'
    });
  }
});

app.delete('/api/history/:id', (req, res) => {
  const items = readHistory();

  const next = items.filter(
    item => item.id !== req.params.id
  );
  if (!Array.isArray(result.items)) {
        throw new Error('AI ရလဒ်ပုံစံ မမှန်ပါ။');
      }

      result.total_count = result.items.reduce(
        (sum, item) =>
          sum + Math.max(0, Number(item.quantity) || 0),
        0
      );

      res.json(result);

    } catch (error) {
      console.error('Scanner error:', error);

      res.status(error.status || 500).json({
        error: error.message ||
          'Scan လုပ်ရာတွင် ပြဿနာဖြစ်နေပါသည်။'
      });
    }
  }
);

// =====================================
// FORTUNE SCANNER
// =====================================

app.post(
  '/api/fortune',
  upload.single('image'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: 'ဓာတ်ပုံတစ်ပုံ ရွေးပေးပါ။'
        });
      }

      const kind = req.body.kind;

      if (!['palm', 'face'].includes(kind)) {
        return res.status(400).json({
          error: 'ပုံအမျိုးအစားကို ရွေးပါ။'
        });
      }

      let prompt;

      if (kind === 'palm') {
        prompt = 
Read this palm photo as traditional palmistry entertainment only.

Do not claim scientific certainty or make guaranteed predictions.

Describe visible major palm lines cautiously.

Give a gentle traditional interpretation about:
- Relationships
- Work
- Money

If the palm or lines are unclear, say so.

Respond in Burmese.
;
      } else {
        prompt = 
Describe only directly visible non-sensitive visual details.

Do not identify who the person is.

Do not guess:
- Ethnicity
- Race
- Nationality
- Religion
- Personality
- Intelligence
- Morality
- Health
- Actual future events

Then provide playful fictional fortune-telling unrelated to the person's actual face or identity.

Include:
- အလုပ် / ပညာရေး
- မိတ်ဆွေ / အချစ်ရေး
- ငွေကြေး / အခွင့်အရေး

Clearly state that this is entertainment, not factual prediction.

Respond in Burmese.
;
      }

      const answer = await callGemini(
        prompt,
        req.file,
        false
      );

      const record = {
        id: ${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)},

        kind,

        createdAt: new Date().toISOString(),

        answer
      };

      const history = readFortuneHistory();

      history.unshift(record);

      writeFortuneHistory(history.slice(0, 300));

      res.json(record);

    } catch (error) {
      console.error('Fortune error:', error);

      res.status(error.status || 500).json({
        error: error.message ||
          'ဗေဒင်ဖတ်ရာတွင် ပြဿနာဖြစ်နေပါသည်။'
      });
    }
  }
);

// =====================================
// ERROR HANDLER
// =====================================

app.use((error, req, res, next) => {
  console.error(error);

  res.status(400).json({
    error: error.message || 'Upload မအောင်မြင်ပါ။'
  });
});

// =====================================
// START SERVER
// =====================================

app.listen(PORT, () => {
  console.log(
    AI Smart Scanner running on port ${PORT}
  );
});
