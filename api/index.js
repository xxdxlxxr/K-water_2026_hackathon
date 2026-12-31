// Vercel 서버리스 함수 진입점 — Express 앱(server.js)을 그대로 내보낸다.
// vercel.json 의 rewrites 로 모든 요청이 이 함수로 들어온다.
'use strict';
module.exports = require('../server.js');
