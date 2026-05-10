// Proxy server for Yahoo Finance quotes + file-based portfolio storage
// Usage: node proxy.js  →  runs on http://localhost:3001
//
// GET  /health                           health check
// GET  /quote?symbols=VSP.TO,...         live quotes (chunked, with retry)
// GET  /history?symbol=VFV.TO&range=1y  real OHLC history
// GET  /data                            load portfolio data
// POST /data                            save portfolio data
// DELETE /data                          wipe portfolio data

const express = require('express');
const fetch   = require('node-fetch');
const fs      = require('fs');
const path    = require('path');
const app     = express();

const PORT      = process.env.PORT || 3001;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json({ limit: '10mb' }));

// CORS — allow all origins (local use only)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Browser-like headers for Yahoo Finance
const YF_HEADERS = {
  'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  'Accept':          'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  'Origin':          'https://finance.yahoo.com',
  'Referer':         'https://finance.yahoo.com/',
  'Connection':      'keep-alive'
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Fetch single quote with 429-aware retry ──────────────────────────────────
async function fetchQuote(symbol, retries = 3) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: YF_HEADERS });
      if (res.status === 429) {
        const wait = attempt * 1500;
        console.warn(`[proxy] 429 on ${symbol} — backing off ${wait}ms (attempt ${attempt}/${retries})`);
        await sleep(wait);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const meta = data?.chart?.result?.[0]?.meta;
      if (!meta) throw new Error('No meta');
      return {
        symbol,
        regularMarketPrice:         meta.regularMarketPrice         ?? meta.chartPreviousClose ?? 0,
        regularMarketPreviousClose: meta.chartPreviousClose         ?? meta.regularMarketPrice ?? 0,
        shortName:                  meta.shortName                  ?? symbol,
        currency:                   meta.currency                   ?? 'CAD',
      };
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(500 * attempt);
    }
  }
}

// ── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Bulk live quotes ─────────────────────────────────────────────────────────
app.get('/quote', async (req, res) => {
  const symbols = req.query.symbols;
  if (!symbols) return res.status(400).json({ error: 'Missing symbols' });

  const list = symbols.split(',').map(s => s.trim()).filter(Boolean);
  const result = [], errors = [];
  console.log(`[proxy] Fetching ${list.length} symbols...`);

  const CHUNK_SIZE = 5;
  for (let i = 0; i < list.length; i += CHUNK_SIZE) {
    const chunk = list.slice(i, i + CHUNK_SIZE);
    const chunkResults = await Promise.all(chunk.map(sym =>
      fetchQuote(sym).catch(err => {
        console.warn(`[proxy] Failed ${sym}: ${err.message}`);
        errors.push({ symbol: sym, error: err.message });
        return null;
      })
    ));
    chunkResults.forEach(r => { if (r) result.push(r); });
    if (i + CHUNK_SIZE < list.length) await sleep(200);
  }

  res.json({ quoteResponse: { result, errors: errors.length ? errors : null } });
});

// ── Real historical OHLC ─────────────────────────────────────────────────────
app.get('/history', async (req, res) => {
  const { symbol, range = '1y', interval = '1wk' } = req.query;
  if (!symbol) return res.status(400).json({ error: 'Missing symbol' });

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
  try {
    const r = await fetch(url, { headers: YF_HEADERS });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = await r.json();
    const result = data?.chart?.result?.[0];
    if (!result) throw new Error('No result');
    const timestamps = result.timestamp || [];
    const closes     = result.indicators?.quote?.[0]?.close || [];
    const points = timestamps
      .map((t, i) => ({ date: new Date(t * 1000).toISOString().split('T')[0], close: closes[i] ?? null }))
      .filter(p => p.close !== null);
    res.json({ symbol, range, points });
  } catch (err) {
    console.warn(`[proxy] History failed ${symbol}: ${err.message}`);
    res.status(500).json({ error: err.message });
  }
});

// ── File-based portfolio storage ─────────────────────────────────────────────
app.get('/data', (req, res) => {
  try {
    if (!fs.existsSync(DATA_FILE)) return res.json(null);
    res.json(JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
  } catch (err) {
    console.error('[proxy] Read data.json failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/data', (req, res) => {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(req.body), 'utf8');
    res.json({ ok: true });
  } catch (err) {
    console.error('[proxy] Write data.json failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/data', (req, res) => {
  try {
    if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[proxy] Running on http://localhost:${PORT}`);
  if (fs.existsSync(DATA_FILE)) {
    const size = Math.round(fs.statSync(DATA_FILE).size / 1024);
    console.log(`[proxy] Portfolio data: data.json (${size} KB) — persisted to disk`);
  } else {
    console.log(`[proxy] No data.json yet — will be created on first save`);
  }
});
