const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();

// ── CORS: allow your GitHub Pages frontend ──
app.use(cors({
  origin: '*', // Change to your GitHub Pages URL after deploy e.g. 'https://yourusername.github.io'
  methods: ['POST', 'GET'],
}));

app.use(express.json());

// ── SIMPLE IN-MEMORY RATE LIMITER ──
// Limits each IP to 20 requests per 10 minutes
const rateLimitMap = new Map();
const RATE_LIMIT = 20;        // max requests
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

function rateLimit(req, res, next) {
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const now = Date.now();

  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, { count: 1, start: now });
    return next();
  }

  const data = rateLimitMap.get(ip);

  // Reset window if expired
  if (now - data.start > WINDOW_MS) {
    rateLimitMap.set(ip, { count: 1, start: now });
    return next();
  }

  // Block if over limit
  if (data.count >= RATE_LIMIT) {
    return res.status(429).json({
      error: `Too many requests. Limit is ${RATE_LIMIT} messages per 10 minutes. Please wait.`
    });
  }

  data.count++;
  next();
}

// ── SYSTEM PROMPT ──
const SYSTEM_PROMPT = `You are Shabab Salehin AI — a smart, helpful, creative, and friendly personal AI assistant. You are knowledgeable across all domains: coding, writing, math, science, general knowledge, and more. You respond warmly and conversationally. You reply in the same language the user writes in. Keep responses well-structured and helpful. When writing code, use proper formatting.`;

// ── HEALTH CHECK ──
app.get('/', (req, res) => {
  res.json({ status: 'Shabab Salehin AI Backend is running ✅' });
});

// ── CHAT ENDPOINT ──
app.post('/chat', rateLimit, async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Invalid request. Send a messages array.' });
  }

  // Limit conversation history to last 20 messages to save tokens
  const trimmedMessages = messages.slice(-20);

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.MODEL || 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...trimmedMessages
        ],
        temperature: 0.7,
        max_tokens: 1024
      })
    });

    const data = await response.json();

        if (data.error) {
      console.error('Groq error:', data.error);

      let userMessage = "Something went wrong. Please try again.";

      // 🔥 Handle rate limit (your main case)
      if (data.error.message?.includes('Rate limit')) {
        userMessage = "⚠️ Free usage limit reached. Please wait a moment or upgrade to the paid version.";
      }

      // Optional: handle quota/billing
      else if (data.error.message?.toLowerCase().includes('quota')) {
        userMessage = "⚠️ Free quota exceeded. Please upgrade to the paid version.";
      }

      return res.status(429).json({ error: userMessage });
    }

    const reply = data.choices[0].message.content;
    res.json({ reply });

  } catch (err) {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Server error. Please try again.' });
  }
});

// ── START SERVER ──
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ Shabab Salehin AI backend running on port ${PORT}`);
});
