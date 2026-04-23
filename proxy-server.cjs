/**
 * WindPark OS — proxy-server.cjs
 * Proxy pour Anthropic + OpenWeatherMap (API + tiles)
 * Lance avec : node proxy-server.cjs
 * Écoute sur http://localhost:3001
 */

const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');

// Lecture manuelle de .env.local sans dépendance externe
function loadEnvLocal() {
  const envPath = path.join(__dirname, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}
loadEnvLocal();

const PORT         = 3001;
const ANTHROPIC_KEY = process.env.VITE_ANTHROPIC_API_KEY || '';
const OWM_KEY       = process.env.VITE_OWM_API_KEY || '';

console.log('🔑 Anthropic :', ANTHROPIC_KEY ? '✅ ' + ANTHROPIC_KEY.slice(0,16) + '...' : '❌ manquante');
console.log('🌦️  OWM       :', OWM_KEY       ? '✅ ' + OWM_KEY.slice(0,8) + '...'       : '❌ manquante');

function proxyRequest(req, res, targetHost, targetPath, extraHeaders = {}) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    const options = {
      hostname: targetHost,
      path:     targetPath,
      method:   req.method,
      headers: {
        'Content-Type':  req.headers['content-type'] || 'application/json',
        'Content-Length': body ? Buffer.byteLength(body) : 0,
        ...extraHeaders,
      },
    };

    const proxyReq = https.request(options, (proxyRes) => {
      const ct = proxyRes.headers['content-type'] || 'application/octet-stream';
      res.writeHead(proxyRes.statusCode, {
        'Content-Type': ct,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=600',
      });
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('[proxy] Erreur:', err.message);
      res.writeHead(502);
      res.end(JSON.stringify({ error: err.message }));
    });

    if (body) proxyReq.write(body);
    proxyReq.end();
  });
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url = req.url || '';

  // ── Anthropic ──────────────────────────────────────
  if (url.startsWith('/anthropic/')) {
    const path = url.replace('/anthropic', '');
    return proxyRequest(req, res, 'api.anthropic.com', path, {
      'x-api-key':        ANTHROPIC_KEY,
      'anthropic-version': '2023-06-01',
    });
  }

  // ── OWM API (One Call 3.0) ─────────────────────────
  if (url.startsWith('/owm/')) {
    const base = url.replace('/owm', '');
    const sep  = base.includes('?') ? '&' : '?';
    const path = base + sep + 'appid=' + OWM_KEY;
    console.log('[OWM API]', path.split('?')[0]);
    return proxyRequest(req, res, 'api.openweathermap.org', path);
  }

  // ── OWM Tiles (wind, clouds, etc.) ────────────────
  if (url.startsWith('/owm-tiles/')) {
    const base = url.replace('/owm-tiles', '');
    const sep  = base.includes('?') ? '&' : '?';
    const path = base + sep + 'appid=' + OWM_KEY;
    return proxyRequest(req, res, 'tile.openweathermap.org', path);
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`\n✅ Proxy WindPark OS démarré sur http://localhost:${PORT}`);
  console.log(`   /anthropic → api.anthropic.com`);
  console.log(`   /owm       → api.openweathermap.org`);
  console.log(`   /owm-tiles → tile.openweathermap.org`);
});
