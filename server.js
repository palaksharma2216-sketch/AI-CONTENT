// server.js - AI Blog & Social Media Content Studio backend
// API keys are read only here, from the .env file.
require('dotenv').config();

const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 5000;

// ---------- Validation limits ----------
const LIMITS = {
  topic: { min: 3, max: 200 },
  audience: { min: 3, max: 120 },
};

// ---------- Allowed options ----------
const FORMATS = {
  outline: {
    label: 'Blog Outline',
    instruction:
      'Create a blog post outline. Include a catchy title, a short introduction summary, 4 to 5 section headings with one-line descriptions, and a conclusion summary.',
  },
  email: {
    label: 'Email Draft',
    instruction:
      'Write a professional-looking email draft. Start with a clear subject line on its own line prefixed with "Subject:", then the email body with a greeting and sign-off.',
  },
  caption: {
    label: 'Social Media Caption',
    instruction:
      'Write 2 social media captions. Each caption should be engaging, under 60 words, and include 3 relevant hashtags. Start the first line with a short title.',
  },
};

const TONES = {
  professional: 'Use a professional, polished and confident tone.',
  friendly: 'Use a warm, friendly and approachable tone.',
  creative: 'Use an imaginative, vivid and creative tone with fresh wording.',
  casual: 'Use a relaxed, conversational and casual tone.',
};

// ---------- Helpers ----------
function getProviderStatus() {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const key = provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY;
  return { provider, hasKey: Boolean(key && key.trim()) };
}

// Validates every input and returns a list of error messages.
function validateInput(body = {}) {
  const errors = [];

  const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
  const audience = typeof body.audience === 'string' ? body.audience.trim() : '';
  const format = typeof body.format === 'string' ? body.format : '';
  const tone = typeof body.tone === 'string' ? body.tone : '';

  if (!topic) {
    errors.push('Topic is required');
  } else if (topic.length < LIMITS.topic.min || topic.length > LIMITS.topic.max) {
    errors.push(`Topic must be ${LIMITS.topic.min} to ${LIMITS.topic.max} characters`);
  }

  if (!audience) {
    errors.push('Target audience is required');
  } else if (audience.length < LIMITS.audience.min || audience.length > LIMITS.audience.max) {
    errors.push(`Target audience must be ${LIMITS.audience.min} to ${LIMITS.audience.max} characters`);
  }

  if (!FORMATS[format]) {
    errors.push('Please choose a valid content format');
  }

  if (!TONES[tone]) {
    errors.push('Please choose a valid tone');
  }

  return { errors, data: { topic, audience, format, tone } };
}

// Builds the full instruction for the AI model
function buildPrompt({ topic, audience, format, tone }) {
  return [
    'You are a skilled content writer. Write only the requested content with no extra commentary.',
    FORMATS[format].instruction,
    TONES[tone],
    `Topic: ${topic}`,
    `Target audience: ${audience}`,
    'Format the answer as: first line is the title (or subject line), then the body. Do not use markdown symbols such as ** or #.',
  ].join('\n');
}

// Splits the AI text into a title and a body.
// The first non-empty line becomes the title, the rest becomes the body.
function splitTitleAndBody(text, format) {
  const lines = text.split('\n').map((line) => line.trimEnd());
  const firstIndex = lines.findIndex((line) => line.trim() !== '');
  if (firstIndex === -1) return { title: '', body: '' };

  let title = lines[firstIndex].trim();
  if (format === 'email' && /^subject:/i.test(title)) {
    title = title.replace(/^subject:\s*/i, '');
  }

  const body = lines.slice(firstIndex + 1).join('\n').replace(/^\n+/, '').trim();
  return { title, body };
}

// ---------- DEMO MODE sample content (clearly labelled) ----------
function demoContent({ topic, audience, format, tone }) {
  const tonePrefix = {
    professional: 'Professional',
    friendly: 'Friendly',
    creative: 'Creative',
    casual: 'Casual',
  }[tone];

  if (format === 'outline') {
    return {
      title: `[SAMPLE] ${tonePrefix} Blog Outline: ${topic}`,
      body:
        `Introduction\nA short hook about ${topic} written for ${audience}.\n\n` +
        `Section 1: The Basics\nExplain the core idea in simple terms.\n\n` +
        `Section 2: Why It Matters\nShow how this topic helps ${audience} in daily life.\n\n` +
        `Section 3: Practical Steps\nList three actions the reader can take this week.\n\n` +
        `Section 4: Common Mistakes\nPoint out two pitfalls and how to avoid them.\n\n` +
        `Conclusion\nSummarise the key takeaway and invite readers to share their thoughts.`,
    };
  }

  if (format === 'email') {
    return {
      title: `[SAMPLE] Subject: A quick note about ${topic}`,
      body:
        `Dear ${audience},\n\n` +
        `I hope you are doing well. I am writing to share a short update about ${topic}.\n\n` +
        `We would be glad to hear your thoughts. Please reply at your convenience, and we can arrange a short call if needed.\n\n` +
        `Thank you for your time.\n\nBest regards,\n[Your Name]`,
    };
  }

  // Social media caption
  return {
    title: `[SAMPLE] ${tonePrefix} caption about ${topic}`,
    body:
      `Thinking about ${topic}? Here is a simple idea that ${audience} can start using today. ` +
      `Small steps make a big difference!\n#${topic.split(' ')[0].replace(/[^a-zA-Z0-9]/g, '') || 'Ideas'} #Growth #Tips\n\n` +
      `Want more ideas like this? Drop a comment and tell us what you would like to read about next.\n#Community #Learn #Inspire`,
  };
}

// ---------- Provider calls (server-side only) ----------
class ProviderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function callGemini(prompt) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ProviderError(response.status, data.error?.message || 'Gemini request failed');
  }

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
  if (!text) throw new ProviderError(502, 'Gemini returned an empty response');
  return text;
}

async function callOpenAI(prompt) {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.8,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ProviderError(response.status, data.error?.message || 'OpenAI request failed');
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ProviderError(502, 'OpenAI returned an empty response');
  return text;
}

// ---------- Middleware ----------
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Routes ----------
app.get('/api/status', (req, res) => {
  const { provider, hasKey } = getProviderStatus();
  res.json({
    success: true,
    provider,
    mode: hasKey ? 'live' : 'demo',
    formats: Object.entries(FORMATS).map(([value, info]) => ({ value, label: info.label })),
    tones: Object.keys(TONES).map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })),
  });
});

app.post('/api/generate', async (req, res) => {
  const { errors, data } = validateInput(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: 'Validation failed', errors });
  }

  const { provider, hasKey } = getProviderStatus();

  // DEMO MODE: no API key configured
  if (!hasKey) {
    const sample = demoContent(data);
    return res.json({
      success: true,
      mode: 'demo',
      provider,
      format: data.format,
      title: sample.title,
      body: sample.body,
      message: 'DEMO MODE: no API key is configured. This is clearly labelled sample content.',
    });
  }

  // LIVE MODE
  try {
    const prompt = buildPrompt(data);
    const text = provider === 'openai' ? await callOpenAI(prompt) : await callGemini(prompt);
    const { title, body } = splitTitleAndBody(text, data.format);

    res.json({
      success: true,
      mode: 'live',
      provider,
      format: data.format,
      title,
      body,
      message: 'Content generated successfully',
    });
  } catch (err) {
    console.error('Provider error:', err.message);

    let status = err.status || 502;
    let message = err.message;

    if (status === 400 || status === 401 || status === 403) {
      status = 401;
      message = 'The API key was rejected. Check your key in the .env file.';
    } else if (status === 429) {
      message = 'The usage limit was reached. Please wait a moment and try again.';
    } else {
      status = 502;
      message = 'The AI service is unavailable right now. Please try again later.';
    }

    res.status(status).json({ success: false, message });
  }
});

// Unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Invalid JSON and other unexpected errors
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON in request body' });
  }
  console.error('Server error:', err.message);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ---------- Start ----------
app.listen(PORT, () => {
  const { provider, hasKey } = getProviderStatus();
  console.log(`AI Content Studio running at http://localhost:${PORT}`);
  console.log(`Provider: ${provider} | Mode: ${hasKey ? 'LIVE' : 'DEMO (no API key set)'}`);
});