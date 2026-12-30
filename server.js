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

const server = http.createServer((req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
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
