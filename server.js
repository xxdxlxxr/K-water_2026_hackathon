// 우리집 수질 사이트 로컬 서버 (의존성 없음)
// 실행: node server.js  →  http://localhost:8000
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 8000);
const ROOT = __dirname;

const ALIASES = {
  '/': 'index.html',
  '/mobile': '우리집_수질_대시보드_모바일.html',
  '/plan': '우리집_수질_대시보드_기획안.html'
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

/* ---------------- SEIAX LLM 프록시 (/api/chat) ---------------- */
const SEIAX_URL = 'https://seiax.xyz/v1/chat/completions';
const SEIAX_MODEL = process.env.SEIAX_MODEL || 'seiax-agent-v2';
const KEY_FILE = process.env.SEIAX_KEY_FILE || path.join(process.env.USERPROFILE || '', 'Downloads', 'SEIAX-V2-20261231.txt');
let cachedKey = null;

function getSeiaxKey() {
  if (process.env.SEIAX_API_KEY) return process.env.SEIAX_API_KEY.trim();
  if (cachedKey) return cachedKey;
  try {
    const txt = fs.readFileSync(KEY_FILE, 'utf8');
    const m = txt.match(/^ax-[A-Za-z0-9_-]+$/m);
    if (m) cachedKey = m[0];
  } catch (e) { /* 키 파일 없음 */ }
  return cachedKey;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', c => {
      b += c;
      if (b.length > 300000) req.destroy();
    });
    req.on('end', () => resolve(b));
    req.on('error', reject);
  });
}

async function handleChat(req, res) {
  const json = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  try {
    const key = getSeiaxKey();
    if (!key) return json(500, { error: 'SEIAX API 키를 찾을 수 없습니다.' });
    const raw = await readBody(req);
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch (e) { return json(400, { error: '잘못된 JSON' }); }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return json(400, { error: 'messages가 필요합니다.' });

    const upstream = await fetch(SEIAX_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key
      },
      body: JSON.stringify({ model: SEIAX_MODEL, messages })
    });
    const text = await upstream.text();
    if (!upstream.ok) {
      return json(502, { error: 'upstream ' + upstream.status, detail: text.slice(0, 500) });
    }
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* ignore */ }
    const reply = data && data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || '').trim() : '';
    if (!reply) return json(502, { error: '빈 응답' });
    return json(200, { reply: reply, model: SEIAX_MODEL, usage: data.usage || null });
  } catch (e) {
    return json(502, { error: e.message });
  }
}

const server = http.createServer((req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (req.method === 'POST' && urlPath === '/api/chat') {
      return handleChat(req, res);
    }
    const rel = ALIASES[urlPath] || urlPath.replace(/^\/+/, '');
    const filePath = path.join(ROOT, rel);
    // 폴더 밖으로 나가는 경로 차단
    if (!filePath.startsWith(ROOT)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('403 Forbidden');
    }
    fs.stat(filePath, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<meta charset="utf-8"><h1>404 — 파일을 찾을 수 없습니다</h1><p><a href="/mobile">모바일 사이트</a> · <a href="/">PC 첫 화면</a></p>');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 ' + e.message);
  }
});

server.listen(PORT, () => {
  console.log('우리집 수질 사이트 실행 중');
  console.log('  모바일(최신): http://localhost:' + PORT + '/mobile');
  console.log('  PC 첫 화면  : http://localhost:' + PORT + '/');
  console.log('  기획안      : http://localhost:' + PORT + '/plan');
});
