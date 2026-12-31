/*
 * 우리집 수질 대시보드(모바일) 자동 품질 점검 스크립트
 * 실행: node tests/mobile_check.js
 * 의존성 없음 (Node 18+). HTML/CSS/JS 정적 검사 + WCAG 명도 대비 계산.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
// Node(Express + EJS) 구조: views/(템플릿) · public/(CSS·JS) · data/(정수장 데이터) · server.js
const FILES = {
  template: path.join(ROOT, 'views', 'mobile.ejs'),
  body: path.join(ROOT, 'views', 'partials', 'body.ejs'),
  bottle: path.join(ROOT, 'views', 'partials', 'bottle.ejs'),
  css: path.join(ROOT, 'public', 'mobile.css'),
  js: path.join(ROOT, 'public', 'mobile.js'),
  logo: path.join(ROOT, 'public', 'kwater-logo.png'),
  data: path.join(ROOT, 'data', 'plants.json'),
  itemInfo: path.join(ROOT, 'data', 'item-info.json'),
  libPlants: path.join(ROOT, 'lib', 'plants.js'),
  server: path.join(ROOT, 'server.js'),
  pkg: path.join(ROOT, 'package.json')
};
const templateHtml = fs.readFileSync(FILES.template, 'utf8');
const bodyPartial = fs.readFileSync(FILES.body, 'utf8');
const bottlePartial = fs.readFileSync(FILES.bottle, 'utf8');
const style = fs.readFileSync(FILES.css, 'utf8');
const script = fs.readFileSync(FILES.js, 'utf8');
const plantsData = JSON.parse(fs.readFileSync(FILES.data, 'utf8'));
const itemInfo = JSON.parse(fs.readFileSync(FILES.itemInfo, 'utf8'));
const libPlantsJs = fs.readFileSync(FILES.libPlants, 'utf8');
const serverJs = fs.readFileSync(FILES.server, 'utf8');
const pkg = JSON.parse(fs.readFileSync(FILES.pkg, 'utf8'));
// 정적 검사용으로 렌더 결과와 같은 순서의 조각들을 합친다
const html = templateHtml + '\n' + bodyPartial + '\n' + bottlePartial + '\n' + style + '\n' + script;
const bodyHtml = bodyPartial + '\n' + bottlePartial + '\n' + templateHtml.slice(templateHtml.indexOf('<body>'));

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}



/* ---------- 1. JavaScript 문법 ---------- */
console.log('\n[1] JavaScript 문법');
let syntaxOk = true, syntaxErr = '';
try {
  // IIFE 내부만 떼어내 Function 생성자로 파싱 검사
  const inner = script.replace(/^\s*\(function\s*\(\)\s*\{/, '').replace(/\}\)\(\)\s*;\s*$/, '');
  new Function(inner);
} catch (e) { syntaxOk = false; syntaxErr = e.message; }
check('스크립트 문법 검사', syntaxOk, syntaxErr);

/* ---------- 2. 기본 문서 구조 ---------- */
console.log('\n[2] 문서 구조·메타');
check('<!DOCTYPE html> 선언', /^<!DOCTYPE html>/i.test(html));
check('<html lang="ko">', /<html lang="ko">/.test(html));
check('viewport 메타 (viewport-fit=cover)', /name="viewport"[^>]*width=device-width/.test(html) && /viewport-fit=cover/.test(html));
check('<title> 존재', /<title>[^<]+<\/title>/.test(html));
check('<h1> 존재 (스크린리더용)', /<h1[^>]*>/.test(bodyHtml));
check('브라우저 로직 분리: /public/mobile.js (템플릿은 셸 + 데이터 주입만)', /<script src="\/public\/mobile\.js(\?v=[^"]*)?"><\/script>/.test(templateHtml) && /window\.__PLANT_DATA__/.test(templateHtml));
check('스타일 분리: /public/mobile.css 링크', /<link rel="stylesheet" href="\/public\/mobile\.css(\?v=[^"]*)?">/.test(templateHtml) && !/<style>/.test(templateHtml));
check('데이터 리터럴이 브라우저 JS에 직접 박혀 있지 않음 (data/plants.json 주입)', !/PLANT_ROWS\s*=\s*\[/.test(script) && /PLANT_ROWS = PD\.rows/.test(script));
check('onclick 등 인라인 핸들러 없음', !/\son(click|change|input|submit)=/i.test(html));
const extLinks = [...html.matchAll(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>/g)];
check('외부 링크는 모두 새 창 + noopener', extLinks.every(m => /target="_blank"/.test(m[0]) && /rel="noopener noreferrer"/.test(m[0])), '외부 링크 ' + extLinks.length + '개');

/* ---------- 3. 접근성 마크업 ---------- */
console.log('\n[3] 접근성 마크업');
check('main#view 에 aria-live 없음 (대영역 낭독 방지)', !/<main[^>]*aria-live/.test(bodyHtml));
check('#srStatus 상태 알림 영역 (role=status, aria-live=polite)', /id="srStatus"[^>]*role="status"[^>]*aria-live="polite"/.test(bodyHtml));
check('챗봇 패널 role="dialog" + aria-modal="true"', /id="chatPanel"[^>]*role="dialog"[^>]*aria-modal="true"/.test(bodyHtml));
check('챗봇 대화상자 aria-labelledby=chatTitle / aria-describedby=chatWho', /aria-labelledby="chatTitle"/.test(bodyHtml) && /aria-describedby="chatWho"/.test(bodyHtml) && /id="chatTitle"/.test(bodyHtml));
check('채팅 입력창 aria-label', /id="chatInput"[^>]*aria-label="질문 입력"/.test(bodyHtml));
check('기타 의견 textarea에 연결된 <label for="svEtcN"> (문항별 기타 입력란)', /<label class="other-label" for="svEtc' \+ q\.id \+ '">/.test(script) && /id="svEtc' \+ q\.id \+ '" data-sv-etc="/.test(script));
check('드롭다운 토글 aria-haspopup + aria-controls + aria-expanded', /aria-haspopup="listbox"[^>]*aria-controls="districtMenu"[^>]*aria-expanded=/.test(script));
check('드롭다운 메뉴 role=listbox / id=districtMenu', /id="districtMenu"[^>]*role="listbox"|role="listbox"[^>]*id="districtMenu"/.test(script));
check('드롭다운 키보드 이동 (ArrowDown/ArrowUp/Home/End) 구현', /'ArrowDown'/.test(script) && /'ArrowUp'/.test(script) && /'Home'/.test(script) && /'End'/.test(script));
check('챗봇 Esc 닫기 + Tab 포커스 트랩 구현', /'Escape'/.test(script) && /ev\.key !== 'Tab'/.test(script) && /chatPanel\.addEventListener\('keydown'/.test(script));
check('챗봇 열기/닫기 포커스 이동 (chatInput / chatFab)', /chatInput\.focus\(/.test(script) && /chatFab\.focus\(/.test(script));
check('설문 카드 제목 <h3> 사용', /<h3 class="rc-title">/.test(script));
check('장식용 방울이 캐릭터 aria-hidden', /id="bottleFriend"[^>]*aria-hidden="true"/.test(bodyHtml));
const charWalkFile = path.join(ROOT, 'public', 'char-walk.png');
const charStopFile = path.join(ROOT, 'public', 'char-stop.png');
const pngDims = (f) => { const b = fs.readFileSync(f); return (b[0] === 0x89 && b[1] === 0x50) ? (b.readUInt32BE(16) + 'x' + b.readUInt32BE(20)) : ''; };
check('방울이 캐릭터 = 이미지 2장 (걷기 char-walk 167×223 · 멈춤 char-stop 143×210, 투명 배경)',
  fs.existsSync(charWalkFile) && fs.existsSync(charStopFile) &&
  pngDims(charWalkFile) === '167x223' && pngDims(charStopFile) === '143x210' &&
  fs.readFileSync(charWalkFile)[25] === 6 && fs.readFileSync(charStopFile)[25] === 6);
check('방울이 마크업: SVG 포즈 6종 제거, <img> 2장(#bfWalk·#bfStop)만 — 한 마리만 표시(.bf-pose.on)',
  !/<svg/.test(bottlePartial) && !/bfPose/.test(bottlePartial + script) &&
  /<img class="bf-pose on" id="bfWalk" src="\/public\/char-walk\.png"/.test(bottlePartial) &&
  /<img class="bf-pose" id="bfStop" src="\/public\/char-stop\.png"/.test(bottlePartial) &&
  (bottlePartial.match(/<img /g) || []).length === 2 &&
  /\.bottle-friend img\{[^}]*display:none/.test(style) && /\.bottle-friend img\.on\{display:block\}/.test(style) && !/\.bottle-friend svg/.test(style));
check('방울이 동작: 걷기=첫 번째 이미지, 멈추면 두 번째 이미지로 전환 후 다시 걷기 (한 마리만 산책)',
  /poseEls = \{\s*walk: document\.getElementById\('bfWalk'\),\s*stop: document\.getElementById\('bfStop'\)\s*\}/.test(script) &&
  /function startStop\(sec\)\{\s*if \(bottleStopLeft <= 0\) setPose\('stop'\);/.test(script) &&
  /function startWalk\(\)\{\s*bottleStopLeft = 0;\s*setPose\('walk'\);/.test(script) &&
  /if \(bottleStopLeft > 0\)\{/.test(script) && /startStop\(STOP_AT_WALL\)/.test(script) &&
  !/POSE_NAMES|let ACTIONS =|nextActionAt|bottlePause/.test(script));
check('단일 HTML 내보내기: 방울이 이미지 2장도 data URI로 인라인', /char-walk/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'export_static.js'), 'utf8')) && /char-stop/.test(fs.readFileSync(path.join(ROOT, 'scripts', 'export_static.js'), 'utf8')));
check('민원 신청 배너 제목(b.rt) 글씨 확대: 20~25px 반응형(clamp) · 캐릭터와 겹치지 않게 여백 조정', /\.report-card \.rt\{[^}]*font-size:clamp\(20px, 5\.7vw, 25px\)/.test(style) && /\.report-card \.rhead\{[^}]*min-height:140px; padding-right:clamp\(100px, 28\.4vw, 122px\)/.test(style));
check('민원 신청 배너 캐릭터(방울이) 확대: 높이 108~138px 반응형(clamp, 기존 116px보다 큼) · 버튼과 겹치지 않게 rhead 높이 확보', /\.report-card \.rchar\{[^}]*height:clamp\(108px, 31vw, 138px\)/.test(style) && /\.report-card \.rhead\{[^}]*min-height:140px/.test(style));
check('설문 10문항 정의: 문항 제목·보기 전체 포함(1번 현재 수질 만족 여부 예/아니오 · 2·4·8·10 복수 선택 / 1·3·5·6·7·9 단일 선택)', [
  '현재 수질에 만족하십니까?',
  '평소 가정에서 수돗물을 어떤 용도로 사용하시나요?', '평소 수돗물을 직접 마시는 것에 대해 어떻게 생각하시나요?',
  '수돗물 사용 중 불편을 경험한 적이 있습니까?', '수돗물 사용 중 불편을 경험한 빈도는 어느 정도인가요?',
  '현재 거주 지역의 수돗물 품질에 전반적으로 얼마나 만족하시나요?', '현재 거주 지역에서 공급되는 수돗물이 안전하다고 신뢰하시나요?',
  '수돗물의 안전성과 품질을 확인하기 위해 가장 알고 싶은 정보는 무엇인가요?', '수돗물에 대한 신뢰도를 높이기 위해 K-water가 가장 우선적으로 개선해야 할 사항은 무엇이라고 생각하시나요?',
  '수돗물 수질 정보를 확인할 때 가장 중요하게 생각하는 요소는 무엇인가요?'
].every(t => script.indexOf(t) !== -1) &&
  /\{ id: 1, multi: false, etc: false, title: '현재 수질에 만족하십니까\?',\s*opts: \['예', '아니오'\] \}/.test(script) &&
  ['{ id: 2, multi: true', '{ id: 4, multi: true', '{ id: 8, multi: true', '{ id: 10, multi: true'].every(s => script.indexOf(s) !== -1) &&
  ['{ id: 1, multi: false', '{ id: 3, multi: false', '{ id: 5, multi: false', '{ id: 6, multi: false', '{ id: 7, multi: false', '{ id: 9, multi: false'].every(s => script.indexOf(s) !== -1) &&
  ['직접 음용', '정수기를 이용한 음용', '끓여서 음용', '음식 조리', '세면 및 샤워', '세탁 및 청소'].every(o => script.indexOf(o) !== -1) &&
  ['녹물 또는 이물질 발생', '수돗물에서 이상한 냄새 발생', '수돗물의 색깔 또는 탁도 이상', '수돗물 맛의 이상', '수압 저하 또는 단수', '수도관 및 배관 관련 문제', '기타 불편 사항', '불편 경험 없음'].every(o => script.indexOf(o) !== -1) &&
  ['최근 6개월간의 경험을 기준으로 선택한다.', '주 3회 이상', '주 1~2회', '월 2~3회', '월 1회', '2~3개월에 1회', '6개월에 1회 이하'].every(o => script.indexOf(o) !== -1) &&
  ['매우 만족한다.', '매우 불만족한다.', '매우 신뢰한다.', '전혀 신뢰하지 않는다.'].every(o => script.indexOf(o) !== -1));
check('실데이터 내장: 한국수자원공사 정수장 · 2025년 법정수질검사', /PLANT_ROWS/.test(script) && script.indexOf('한국수자원공사가 운영하는 정수장') !== -1 && script.indexOf('2025년 12월 법정수질검사') !== -1);
check('주소·지역·정수장 이름 검색(급수지역 인덱스) + 후보 카드 목록(.result-list)', /function findPlants\(/.test(script) && /function findRegionInQuery\(/.test(script) && /let AREA_INDEX = \{\}/.test(script) && /class="result-list"/.test(script) && /class="cand-note"/.test(script));
check('정수장 정보 카드 + 다른 검사 항목 보기(<details class="more-items">)', /class="plantcard"/.test(script) && /<details class="more-items">/.test(script) && /extraItemsHtml\(/.test(script));
check('가상 지역·가상 자료 문구 제거', !/가상|한빛구|새봄구|맑은구|다솜구/.test(html));
check('가상 지도(pinmap·가상 지역) 제거', !/pinMapSvg|class="pinmap"|한빛구|새봄구|맑은구|다솜구/.test(html));
check('정수장 선택 화면: 정수장 목록 블록(.plant-picker·.plant-grid) 전체 삭제 — 주소 검색·현 위치로 찾기만', !/plant-picker|plant-grid|mockmap-top|눌러서 선택/.test(html) && /data-act="search"/.test(script) && /data-act="locate"/.test(script) && /class="stepnav"/.test(script));
check("GPS '현 위치로 찾기' 버튼 (지역 찾기 아래) + 위치 권한 오류 안내", /data-act="locate"/.test(script) && /navigator\.geolocation\.getCurrentPosition/.test(script) && /현 위치로 찾기/.test(script) && /위치 권한이 거부됐어요/.test(script) && /function locateMe\(/.test(script));
check('GPS: 위도·경도 → 주소(역지오코딩 /api/reverse-geocode) → 주소 입력과 같은 급수지역 매칭', /fetch\('\/api\/reverse-geocode\?lat='/.test(script) && /findPlants\(addr\)/.test(script) && !/function distanceKm\(|function nearestPlant\(|state\.geo\.plantId/.test(script) && /app\.get\('\/api\/reverse-geocode'/.test(serverJs));
check('급수지역 후보 2곳 모두 표시 (cand-note + 후보별 진행 버튼) + 자료 없음 배지', /class="cand-note"/.test(script) && /ids\.length >= 2/.test(script) && /class="dna">자료 없음/.test(script) && /\.dna\{/.test(style) && /\.cand-note\{/.test(style));
check('자료 없음 정수장: 대시보드에 "– / 5"·안내 상자·항목 행 없음', /'– \/ 5'/.test(script) && /class="nodata-box"/.test(script) && /2025년 법정수질검사 결과 자료가 없어요/.test(script) && /\.verdict\.nodata\{/.test(style));
check('정수장 선택 제목: "주소로 우리 동네 정수장을 찾아보세요" 한 줄 표시 (br 없음 + nowrap)', /<h2 class="h2-one">주소로 우리 동네 정수장을 찾아보세요<\/h2>/.test(script) && !/<h2>정수장 이름이나 주소로/.test(script) && /h2\.h2-one\{white-space:nowrap; font-size:clamp\(16px, 5vw, 22px\)\}/.test(style));
check('정수장 선택 안내: "…법정수질검사 결과입니다." 한 줄 표시 + "예:" 다음 줄', /<span class="one-line">한국수자원공사가 운영하는 정수장 ' \+ total \+ '곳의 2025년 법정수질검사 결과입니다\.<\/span><br>예: /.test(script) && /\.one-line\{white-space:nowrap; font-size:12px; letter-spacing:-\.02em\}/.test(style));
check('카카오맵 잔여물 없음 (SDK 스크립트·키 설정·지도 코드·안내 문구 모두 삭제)', !/kakao|kmap/i.test(html) && !/KAKAO_JS_KEY|kakao\.key|kakaoJsKey/.test(serverJs));
check('K-water 로고 원본 PNG 그대로 사용 (public/kwater-logo.png · 281×127 · 리사이즈/가공 없음)', fs.existsSync(FILES.logo) && (() => { const b = fs.readFileSync(FILES.logo); return b.length > 1000 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 && b.readUInt32BE(16) === 281 && b.readUInt32BE(20) === 127; })());
const kwmTag = (bodyPartial.match(/<img class="kwm"[^>]*>/) || [''])[0];
check('워터마크 <img>: appbar 안 · src=/public/kwater-logo.png · alt="" aria-hidden · 항상 표시(hidden 없음)', /<div class="appbar">[\s\S]*?<img class="kwm" id="kwmLogo" src="\/public\/kwater-logo\.png" alt="" aria-hidden="true" width="80" height="36">[\s\S]*?<\/div>/.test(bodyPartial) && kwmTag !== '' && !/\shidden(\s|>)/.test(kwmTag));
check('워터마크 CSS: 오른쪽 정렬(space-between + margin-left:auto) · 80px · 클릭 통과', /\.appbar\{[^}]*justify-content:space-between/.test(style) && /\.appbar \.kwm\{[^}]*width:80px[^}]*margin-left:auto[^}]*pointer-events:none/.test(style));
check('워터마크 표시 범위: 모든 화면(문자·정수장 선택·설문·대시보드) — 화면별로 숨기지 않음', !/kwmLogo|kwm[^"']*\.hidden/.test(script) && /\.appbar \.kwm\[hidden\]/.test(style) === false);
check('이름 변경: 브랜드 "물길" + 부제 "우리집에 오는 물" + 문서 제목', /<div class="brand">물길<small>우리집에 오는 물<\/small><\/div>/.test(bodyPartial) && /<title>물길 — 우리집에 오는 물<\/title>/.test(templateHtml) && /<h1 class="sr-only">물길 — /.test(bodyPartial));
check('첫 화면 문구: "우리집에 오는 물, 믿고 먹을 수 있을까?" + 「물길 확인하기」 버튼', /“우리집에 오는 물, 믿고 먹을 수 있을까\?”/.test(script) && /data-act="open-link">물길 확인하기 →<\/button>/.test(script));
check('챗봇 이름 "물길 도우미" (패널 제목·인사·프롬프트)', /<b id="chatTitle">물길 도우미<\/b>/.test(bodyPartial) && /물길 도우미예요/.test(script) && /“물길 도우미” 챗봇이다/.test(script));
check('기존 브랜드 문구 잔여 없음 ("우리집 수질" · "어느 정도일까")', !/우리집 수질/.test(bodyPartial + templateHtml + script) && !/어느 정도일까/.test(bodyPartial + templateHtml + script));
check(':focus-visible 스타일 정의', /button:focus-visible/.test(style) && /\.dopt:focus-visible/.test(style));
check('prefers-reduced-motion 대응', /prefers-reduced-motion/.test(style));

/* ---------- 4. CSS 토큰·명도 대비 (WCAG AA 4.5:1) ---------- */
console.log('\n[4] 색 대비 (WCAG AA 4.5:1)');
const rootBlock = (style.match(/:root\{([\s\S]*?)\}/) || [, ''])[1];
const vars = {};
rootBlock.replace(/--([a-z0-9-]+)\s*:\s*([^;]+);/g, (_, k, v) => { vars[k] = v.trim(); });
function resolve(name) {
  const key = name.replace(/^--/, '');
  let v = vars[key] || name;
  let guard = 0;
  while (/^var\(/.test(v) && guard++ < 5) {
    const m = v.match(/^var\(--([a-z0-9-]+)\)$/);
    if (!m) break;
    v = vars[m[1]] || v;
  }
  return v;
}
function hexOf(name) {
  const v = resolve(name);
  const m = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(v);
  if (!m) return null;
  let c = m[1];
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  return c;
}
function luminance(hex) {
  const rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function ratio(a, b) {
  const la = luminance(a), lb = luminance(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
const contrastPairs = [
  ['--muted', '#ffffff', '보조 회색 글자 / 흰 카드'],
  ['--muted', '--bg', '보조 회색 글자 / 회색 배경'],
  ['--sub', '#ffffff', '보조 글자 / 흰 카드'],
  ['--sub', '--bg', '보조 글자 / 회색 배경'],
  ['--ink', '#ffffff', '본문 글자 / 흰 카드'],
  ['#ffffff', '--blue', '흰 글자 / 파랑 버튼'],
  ['#ffffff', '--blue-dark', '흰 글자 / 진한 파랑 버튼'],
  ['--blue-dark', '--blue-soft', '파랑 글자 / 연파랑 배경'],
  ['--warn', '--warn-bg', '주의 글자 / 주의 배경'],
  ['--danger', '--danger-bg', '경고 글자 / 경고 배경'],
  ['--pill-ok', '--pill-ok-bg', '적합 배지'],
  ['--pill-bad', '--pill-bad-bg', '기준 초과 배지'],
  ['--val-bad', '#ffffff', '초과 측정값 / 흰 카드']
];
contrastPairs.forEach(([fg, bg, label]) => {
  const f = hexOf(fg), b = hexOf(bg);
  if (!f || !b) { check('대비 ' + label, false, '색상 값 해석 실패: ' + fg + '/' + bg); return; }
  const r = ratio(f, b);
  check('대비 ' + label + ' ' + r.toFixed(2) + ':1', r >= 4.5, '기준 4.5:1 미달');
});

/* ---------- 5. 터치 타깃·최소 글자 크기 ---------- */
console.log('\n[5] 터치 타깃·글자 크기');
function ruleBlock(selector) {
  const idx = style.indexOf(selector + '{');
  if (idx === -1) return '';
  const end = style.indexOf('}', idx);
  return style.slice(idx, end + 1);
}
function minHeightPx(block) {
  const m = block.match(/min-height\s*:\s*(\d+)px/);
  if (m) return parseInt(m[1], 10);
  const h = block.match(/(?:^|[;{\s])height\s*:\s*(\d+)px/);
  return h ? parseInt(h[1], 10) : 0;
}
[
  ['.btn.sm', 44], ['.dselect-btn', 44], ['.chat-close', 44], ['.chat-quick button', 44],
  ['.dopt', 44], ['.chip', 44], ['.chat-form button', 44], ['.btn', 44]
].forEach(([sel, min]) => {
  const h = minHeightPx(ruleBlock(sel));
  check('터치 타깃 ' + sel + ' ≥ ' + min + 'px (현재 ' + h + 'px)', h >= min);
});
const smallFontLines = style.split(/\r?\n/).filter(l => /font-size\s*:\s*(10|11|11\.5)px/.test(l));
const smallAllowed = smallFontLines.every(l => /\.chev|::after/.test(l));
check('본문 글자 최소 12px (아이콘 장식 제외)', smallAllowed, smallFontLines.join(' | ').slice(0, 120));

/* ---------- 6. 기능·콘텐츠 회귀 방지 ---------- */
console.log('\n[6] 기능·콘텐츠 마커');
const NO_INFO = '죄송합니다. 질문하신 내용에 대한 정보가 없어 답해 드릴 수 없습니다.  수질에 더 궁금하신 내용이 있으면 말씀해주세요.';
check('고정 무응답 문구(정확히) 포함', script.indexOf(NO_INFO) !== -1);
check('문자 첫 화면 문구 유지', html.indexOf('우리 동네 수돗물 수질을 확인해 보세요.<br>1분 설문 후 우리 동네 수질을 보여드립니다.') !== -1);
check('대시보드 정수장 선택 드롭다운 (한국수자원공사 정수장 목록)', /data-view="' \+ id/.test(script) && /다른 정수장도 확인해 보세요/.test(script) && /한국수자원공사 ' \+ Object\.keys\(DISTRICTS\)\.length/.test(script));
check('동네 선택 목록: 정수장 이름 가나다순(오름차순) 정렬', /let PLANT_IDS_SORTED = PLANT_IDS\.slice\(\)\.sort\(function\(a, b\)\{\s*return DISTRICTS\[a\]\.rawName\.localeCompare\(DISTRICTS\[b\]\.rawName, 'ko'\);/.test(script) && /PLANT_IDS_SORTED\.forEach\(function\(id\)\{/.test(script));
check('정수장 소재지·급수지역 미기재 안내', script.indexOf('소재지 정보 없음') !== -1 && script.indexOf('미기재') !== -1);
check('수질 측정 결과 카드 (수질 측정 결과 / 항목 및 측정값 / 기준 대비 상태)', script.indexOf('수질 측정 결과') !== -1 && script.indexOf('항목 및 측정값') !== -1 && script.indexOf('기준 대비 상태') !== -1);
check('기준이란? 도움말(<details>)', /<details class="rc-guide">/.test(script));
check('검사 시기 중복 제거: 상단(제목 아래)에만 "2025년 12월 법정수질검사", 하단 정수장 정보 카드는 "채수일"만', /'<br><small>' \+ \(has \? '채수일 ' \+ esc\(d\.plant\.date\) : /.test(script) && !/2025년 12월 법정수질검사 · 채수일/.test(script) && /'취수원 ' \+ esc\(d\.plant\.src\) \+ ' · ' : ''\) \+ \(has \? '2025년 12월 법정수질검사'/.test(script));
check('대시보드 하단 출처 각주(p.footnote) 삭제', !/class="footnote"/.test(html) && !/\.footnote\{/.test(style) && !/kwater-water-quality-2025_rev1\.csv\)이며/.test(script));
check('담당자 화면 전환 버튼 제거됨', !/go-admin|whoBtn|K-water 담당자 화면 보기/.test(html));
check('챗봇 실패 시 "다시 시도" 버튼', /msg-retry/.test(script) && /retryLast\(/.test(script));
check('설문 결과 저장(localStorage) + 이어보기', /woorijip_survey_v2/.test(script) && /resumeSurvey\(/.test(script) && /data-act="resume-survey"/.test(script));
check('챗봇 API 경로 /api/chat (상대경로)', /fetch\('\/api\/chat'/.test(script));
check('클라이언트에 API 키/외부 API 도메인 없음', !/seiax\.xyz|ax-[a-z0-9]{10,}|Bearer\s/i.test(html));
check('var 미사용 (const/let 사용)', !/\bvar\s+[A-Za-z_$]/.test(script));
check('const/let 사용', /\b(let|const)\s+[A-Za-z_$]/.test(script));

/* ---------- 7. Node(Express + EJS) 구조 ---------- */
console.log('\n[7] Node 구조 (Express + EJS)');
check('package.json: express·ejs 의존성 + start 스크립트', !!(pkg.dependencies && pkg.dependencies.express && pkg.dependencies.ejs && pkg.scripts && /node server\.js/.test(pkg.scripts.start || '')));
check('server.js: Express 앱 + EJS 뷰 엔진', /require\('express'\)/.test(serverJs) && /app\.set\('view engine', 'ejs'\)/.test(serverJs));
check('server.js: 라우트 /mobile·/api/plants·/api/rag/search·/api/chat', /app\.get\('\/mobile'/.test(serverJs) && /app\.get\('\/api\/plants'/.test(serverJs) && /app\.get\('\/api\/rag\/search'/.test(serverJs) && /app\.post\('\/api\/chat'/.test(serverJs));
check("server.js: /mobile 은 res.render('mobile', …)", /res\.render\('mobile', \{ plants: loadPlants\(\), assetV: \{/.test(serverJs));
check('server.js: 관리자 페이지 접근 제어 — 로그인 전 /admin 은 admin/login.html(고정 시작 화면 + 로그인 카드), 로그인 후에만 담당자 화면 HTML · /api/admin/login·logout·session · HttpOnly 쿠키', /process\.env\.ADMIN_ID/.test(serverJs) && /process\.env\.ADMIN_PASSWORD/.test(serverJs) && /ADMIN_COOKIE = 'mk_admin'/.test(serverJs) && /HttpOnly; SameSite=Lax/.test(serverJs) && /app\.post\('\/api\/admin\/login'/.test(serverJs) && /app\.post\('\/api\/admin\/logout'/.test(serverJs) && /app\.get\('\/api\/admin\/session'/.test(serverJs) && /if \(!adminSession\(req\)\) return res\.sendFile\(ADMIN_LOGIN_FILE\);\s*return res\.sendFile\(ADMIN_FILE\);/.test(serverJs) && fs.existsSync(path.join(ROOT, 'admin', 'login.html')) && fs.existsSync(path.join(ROOT, 'admin', '우리집_수질_담당자화면_PC.html')) && /승인된 담당자만 이용할 수 있습니다/.test(fs.readFileSync(path.join(ROOT, 'admin', 'login.html'), 'utf8')) && !/3초 후 자동으로 열립니다|showIntro\(\)/.test(fs.readFileSync(path.join(ROOT, 'admin', '우리집_수질_담당자화면_PC.html'), 'utf8') + fs.readFileSync(path.join(ROOT, 'admin', 'login.html'), 'utf8')) && /includeFiles": "\{public,views,data,rag,lib,admin\}\/\*\*"/.test(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')));
check('server.js: 고정 무응답 문구(정확히) 포함', serverJs.indexOf(NO_INFO) !== -1);
check('server.js: 답변 규칙 4 — 실데이터 고지 문구', serverJs.indexOf('한국수자원공사가 운영하는 정수장의 2025년 법정수질검사 결과(정수장 채수)이며 댁 수도꼭지 수질과 다를 수 있다') !== -1);
check('server.js: API 키는 서버에서만 읽음 (클라이언트 노출 없음)', /process\.env\.SEIAX_API_KEY/.test(serverJs) && !/SEIAX_API_KEY|Bearer\s/i.test(script));

/* ---------- 설문 (9문항) ---------- */
console.log('\n[7-1] 설문 (9문항)');
check('설문 렌더: 한 화면에 한 문항(.svcard) + 문항 번호/유형 배지 + 복수·단일 선택 칩(data-sv) — 문항 카드는 svCardHtml 이 담당', /function svCardHtml\(q\)\{/.test(script) && /class="qcard svcard' \+ \(q\.multi \? ' sv-multi' : ''\) \+ '" data-q="' \+ q\.id \+ '"/.test(script) && /class="qhead"><span class="qno">문항 ' \+ q\.id \+ ' \/ ' \+ SV\.length/.test(script) && /class="qtype">' \+ \(q\.multi \? '복수 선택' : '단일 선택'\)/.test(script) && /data-sv="' \+ q\.id \+ '" data-val="' \+ esc\(o\) \+ '" aria-pressed="' \+ on \+ '"'/.test(script) && /function renderStep2\(\)\{[\s\S]{0,900}let q = SV\[state\.svQ - 1\];/.test(script) && /svCardHtml\(q\) \+/.test(script) && /한 화면에 한 문항씩 진행해요\. 답을 고른 뒤 다음 버튼을 눌러 주세요\./.test(script));
check('설문 한 문항씩: 진행 막대(.sv-prog) + 다음 문항 버튼(data-act="sv-next")/마지막 문항은 제출 버튼 + 이전 문항 버튼 + 현재 문항만 검증(svCheck·svNext) + prev·문항 이동 + 초기화', /let isLast = state\.svQ === SV\.length;/.test(script) && /class="sv-prog" role="progressbar"[^>]*aria-valuenow="' \+ state\.svQ \+ '"><i style="width:' \+ pct \+ '%"><\/i><\/div>/.test(script) && /'<button type="button" class="btn primary" data-act="sv-next">다음 문항 →<\/button>'/.test(script) && /'<button type="button" class="btn primary" data-act="submit-survey">설문 제출하고 대시보드 보기<\/button>'/.test(script) && /data-act="prev">← ' \+ \(state\.svQ > 1 \? '이전 문항' : '이전'\)/.test(script) && /function svCheck\(q\)\{/.test(script) && /function svNext\(\)\{/.test(script) && /if \(act === 'sv-next'\)\{ svNext\(\); return; \}/.test(script) && /state\.svQ = state\.svQ - 1;/.test(script) && /state\.svQ = first\.id;/.test(script) && /svQ: 1,/.test(script) && /state\.svQ = 1;\s*state\.surveyError = null;\s*state\.diagnosis = null;\s*state\.step = 2;/.test(script) && /\.sv-prog\{height:6px; border-radius:99px; background:#e3e9f2; overflow:hidden; margin-top:8px\}/.test(style) && /\.sv-prog i\{display:block; height:100%; border-radius:99px; background:var\(--blue\); transition:width \.2s\}/.test(style) && /\.sv-navcard\{/.test(style));
check('기타 의견 입력: 문항 2·4·8·9·10 에 ‘기타’ 선택 시 textarea("기타 의견을 작성해 주세요.") 표시 · 해제 시 숨기고 내용 초기화', /let SV_ETC_TITLE = '기타 의견을 작성해 주세요\.';/.test(script) && /\{ id: 2, multi: true, etc: true/.test(script) && /\{ id: 4, multi: true, etc: true, etcOpt: '기타 불편 사항'/.test(script) && /\{ id: 8, multi: true, etc: true/.test(script) && /\{ id: 9, multi: false, etc: true/.test(script) && /\{ id: 10, multi: true, etc: true/.test(script) && /<textarea class="other-input" id="svEtc' \+ q\.id \+ '" data-sv-etc="' \+ q\.id \+ '"/.test(script) && /if \(!on\)\{\s*let ta = etcWrap\.querySelector\('textarea'\);\s*if \(ta\) ta\.value = '';\s*if \(state\.sv\.etc\) state\.sv\.etc\[q\.id\] = '';\s*\}/.test(script));
check('문항 4 "불편 경험 없음" 단독 선택(다른 항목 자동 해제) + 문항 5 자동 처리(잠금·안내·자동 선택)', /exclusive: SV_Q4_NONE/.test(script) && /arr = \(idx === -1\) \? \[q\.exclusive\] : \[\];/.test(script) && /if \(q\.exclusive\)\{ let ni = arr\.indexOf\(q\.exclusive\); if \(ni !== -1\) arr\.splice\(ni, 1\); \}/.test(script) && /if \(none\) state\.sv\.q5 = SV_Q4_NONE;/.test(script) && /if \(qid === 5 && state\.sv\.q4\.indexOf\(SV_Q4_NONE\) !== -1\) return;/.test(script) && /문항 4에서 ‘불편 경험 없음’을 선택해 문항 5는 ‘불편 경험 없음’으로 자동 처리됩니다\./.test(script) && /b\.disabled = lockedQ5 && v !== SV_Q4_NONE;/.test(script) && /else if \(state\.sv\.q5 === SV_Q4_NONE\) state\.sv\.q5 = '';/.test(script));
check('필수 검증: 문항별 응답 누락·기타 의견 미작성 안내(svCheck → 문항별 오류 표시 + 해당 문항으로 이동) + 제출 시 누락 문항 요약·첫 누락 문항으로 점프', /function svCheck\(q\)\{/.test(script) && /if \(!ok\) return \{ id: q\.id, msg: '문항 ' \+ q\.id \+ '에 응답해 주세요\.', focus: 'chip' \};/.test(script) && /기타 의견을 작성해 주세요\./.test(script) && /function svSetError\(qid, msg\)\{/.test(script) && /card\.classList\.toggle\('invalid', !!msg\);/.test(script) && /state\.surveyError = '응답하지 않았거나 의견을 작성해야 하는 문항이 있어요: '/.test(script) && /if \(!missing\.length\)\{\s*state\.surveyError = null;\s*finishSurvey\(\);/.test(script) && /state\.svQ = first\.id;\s*render\(\);/.test(script));
check('복수 선택 문항 전용 디자인(.sv-multi): 연한 파랑 카드 + 흰색 둥근 행 + 왼쪽 원형 표시(선택 시 파란 점·연한 파랑 배경) — 단일 선택 문항은 기존 칩 유지', /\.svcard\.sv-multi\{background:#eef4fe; box-shadow:none/.test(style) && /\.sv-multi \.chips\{flex-direction:column; gap:8px; flex-wrap:nowrap\}/.test(style) && /\.sv-multi \.chip\{[^}]*min-height:48px[^}]*background:#fff/.test(style) && /\.sv-multi \.chip::before\{content:''; flex:0 0 22px; width:22px; height:22px;[^}]*border-radius:50%; border:2px solid #a8c3f3; background:#fff\}/.test(style) && /\.sv-multi \.chip\.sel\{background:#dfeaff; color:var\(--ink\); font-weight:700\}/.test(style) && /\.sv-multi \.chip\.sel::before\{border-color:var\(--blue\); background:radial-gradient\(circle at center, var\(--blue\) 0 4\.5px, #fff 5px\)\}/.test(style) && /class="qcard svcard' \+ \(q\.multi \? ' sv-multi' : ''\)/.test(script) && /\.chip\.sel\{background:var\(--blue\); color:#fff; font-weight:700\}/.test(style));
check('설문 CSS: 안내 상자·문항 유형 배지·잠금 안내·기타 입력란 숨김·문항 오류 표시·제출 오류 상자', /\.sv-intro\{/.test(style) && /\.qtype\{/.test(style) && /\.qlock\{/.test(style) && /\.qlock\[hidden\]\{display:none\}/.test(style) && /\.sv-etc\[hidden\]\{display:none\}/.test(style) && /\.q-errmsg\[hidden\]\{display:none\}/.test(style) && /\.q-errmsg\{[^}]*color:var\(--danger\)/.test(style) && /\.svcard\.invalid\{box-shadow:0 0 0 2px var\(--danger\)\}/.test(style) && /\.sv-err\{background:var\(--danger-bg\); color:var\(--danger\)/.test(style) && /\.chip\[disabled\]\{opacity:\.55/.test(style) && /\.chip\{[^}]*min-height:44px/.test(style));

/* ---------- 민원 접수 폼 ---------- */
console.log('\n[7-2] 민원 접수 폼');
check('민원 신청 버튼: 외부 링크 대신 민원 접수 폼 열기(data-act="open-complaint")', /<button type="button" class="rbtn" data-act="open-complaint">K-water 민원 신청하기 <span class="rar" aria-hidden="true">→<\/span><\/button>/.test(script) && !/<a class="rbtn"/.test(script) && /if \(act === 'open-complaint'\)\{ openComplaint\(\); return; \}/.test(script));
check('민원 접수 창: role="dialog" aria-modal + aria-labelledby/describedby + 닫기 버튼(aria-label)', /<section class="cmp-panel" id="cmpPanel" role="dialog" aria-modal="true" aria-labelledby="cmpTitle" aria-describedby="cmpWho" hidden>/.test(bodyPartial) && /id="cmpClose" aria-label="민원 접수 닫기"/.test(bodyPartial) && /<b id="cmpTitle">수질 민원 접수<\/b>/.test(bodyPartial));
check('민원 접수 폼 필드: 유형(5종 칩) · 발생 주소 · 민원 내용(최대 500자) · 성명 · 연락처 · 개인정보 동의(필수) · 제출 버튼', /id="cmpTypes"[\s\S]{0,600}data-cmp-type="맛·냄새"[\s\S]{0,600}data-cmp-type="기타"/.test(bodyPartial) && /<label for="cmpAddr">발생 주소/.test(bodyPartial) && /<label for="cmpContent">민원 내용/.test(bodyPartial) && /id="cmpContent"[^>]*maxlength="500"/.test(bodyPartial) && /<label for="cmpName">성명/.test(bodyPartial) && /<label for="cmpContact">연락처/.test(bodyPartial) && /<label class="cmp-agree" for="cmpAgree">[\s\S]{0,200}<input type="checkbox" id="cmpAgree">/.test(bodyPartial) && /<button type="submit" class="btn primary cmp-submit" id="cmpSubmit">민원 접수하기<\/button>/.test(bodyPartial));
check('민원 접수 완료 화면(접수번호·접수일시) · 공식 민원 페이지 링크 삭제', /<div class="cmp-done" id="cmpDone" hidden>/.test(bodyPartial) && /id="cmpReceipt"/.test(bodyPartial) && !/cmp-official|infoPage\.do/.test(bodyPartial + script + style + html));
check('민원 접수 JS: 열기/닫기·유효성 검사·POST /api/complaints·접수번호 표시·Esc/Tab 포커스 트랩', /function openComplaint\(\)\{/.test(script) && /function closeComplaint\(\)\{/.test(script) && /function submitComplaint\(\)\{/.test(script) && /fetch\('\/api\/complaints', \{ method: 'POST'/.test(script) && /function showComplaintDone\(j\)\{/.test(script) && /if \(cmpOpen\)\{ closeComplaint\(\); return; \}/.test(script) && /cmpPanel\.addEventListener\('keydown', function\(ev\)\{/.test(script) && ['민원 유형을 하나 이상 골라 주세요.', '발생 주소를 입력해 주세요.', '민원 내용을 10자 이상 입력해 주세요.', '성명을 입력해 주세요.', '연락처를 입력해 주세요.', '개인정보 수집·이용에 동의해 주세요.'].every(m => script.indexOf(m) !== -1));
check('성명 필수: 라벨 필수 배지 · 빈 값 검증(클라이언트·서버) · 필수 항목 안내 문구', /<label for="cmpName">성명 <span class="req">필수<\/span><\/label>/.test(bodyPartial) && !/<label for="cmpName">성명 <small>선택<\/small><\/label>/.test(bodyPartial) && /if \(!name\)\{ cmpShowError\('성명을 입력해 주세요\.', cmpName\); return; \}/.test(script) && /name: name, contact: contact/.test(script) && /if \(!name\) return res\.status\(400\)\.json\(\{ ok: false, error: '성명을 입력해 주세요\.' \}\)/.test(serverJs) && /<div class="cmp-err" id="cmpError"/.test(bodyPartial) && !/선택<\/small>/.test(bodyPartial));
check('연락처 필수 + 전화번호 전용: 라벨 필수 배지 · inputmode=tel · 하이픈 자동 입력(fmtPhone) · 숫자 검증 · 서버 검증', /<label for="cmpContact">연락처 <span class="req">필수<\/span><\/label>/.test(bodyPartial) && !/<label for="cmpContact">연락처 <small>선택<\/small><\/label>/.test(bodyPartial) && /<input id="cmpContact" type="text" inputmode="tel" maxlength="13" placeholder="예: 010-1234-5678" autocomplete="tel">/.test(bodyPartial) && !/전화번호 또는 이메일/.test(bodyPartial + script) && /function fmtPhone\(v\)\{/.test(script) && /cmpContact\.addEventListener\('input', function\(\)\{/.test(script) && /연락처는 전화번호를 정확히 입력해 주세요\. \(예: 010-1234-5678\)/.test(script) && /연락처로 처리 결과를 안내해 드려요/.test(script) && /if \(!contact\) return res\.status\(400\)\.json\(\{ ok: false, error: '연락처를 입력해 주세요\.' \}\)/.test(serverJs) && /const cdig = contact\.replace\(\/\[\^0-9\]\/g, ''\)/.test(serverJs));
check('민원 접수 창 CSS: 전체 화면 패널·칩 44px 터치 타깃·선택 상태·오류 상자·완료 카드', /\.cmp-panel\{[^}]*position:fixed; inset:0; z-index:45; margin:0 auto; max-width:430px/.test(style) && /\.cmp-panel\[hidden\]\{display:none\}/.test(style) && /\.cmp-type\{[^}]*min-height:44px/.test(style) && /\.cmp-type\[aria-pressed="true"\]\{background:var\(--blue\); color:#fff\}/.test(style) && /\.cmp-err\{background:var\(--danger-bg\); color:var\(--danger\)/.test(style) && /\.cmp-done\{/.test(style) && /\.cmp-receipt\{/.test(style) && /\.cmp-agree\{/.test(style));
check('민원 유형: 복수 선택 가능(토글 칩 · legend 안내 · types 배열 전송/저장)', /<legend>민원 유형 <small>복수 선택 가능<\/small> <span class="req">필수<\/span><\/legend>/.test(bodyPartial) && /let i = cmpSel\.indexOf\(t\);\s*if \(i === -1\) cmpSel\.push\(t\); else cmpSel\.splice\(i, 1\);/.test(script) && /types: cmpSel\.slice\(\), type: cmpSel\.join\(', '\)/.test(script) && /function cmpDefaultTypes\(\)\{/.test(script) && /const types = CMP_TYPES\.filter\(t => picked\.has\(t\)\)/.test(serverJs) && /types, type: types\.join\(', '\)/.test(serverJs));
check('server.js: POST /api/complaints — 유효성 검사·접수번호(WQ-YYYYMMDD-###)·complaints.json 저장', /app\.post\('\/api\/complaints', express\.json\(\{ limit: '64kb' \}\), async \(req, res\)/.test(serverJs) && /path\.join\(DATA_DIR, 'complaints\.json'\)/.test(serverJs) && /'WQ-' \+ ymd \+ '-' \+ String\(seq\)\.padStart\(3, '0'\)/.test(serverJs) && /res\.status\(201\)\.json\(\{ ok: true, id: row\.id, receivedAt: row\.receivedAt, receivedAtText, types \}\)/.test(serverJs) && /if \(!types\.length\) return res\.status\(400\)/.test(serverJs) && /b\.agree !== true/.test(serverJs));
const dataRows = plantsData.rows.filter(r => r.hasData);
const noRows = plantsData.rows.filter(r => !r.hasData);
check('data/plants.json: 정수장 44곳(xlsx) · 수질 수치 39곳 · 자료 없음 5곳(군산·해평·온산·대불·파주) · 2025-12 · 주 항목 5 · 추가 항목 55', Array.isArray(plantsData.rows) && plantsData.rows.length === 44 && dataRows.length === 39 && noRows.length === 5 && plantsData.month === '2025-12' && plantsData.mainDefs.length === 5 && plantsData.extraDefs.length === 55 && ['군산', '해평', '온산', '대불', '파주'].every(n => noRows.some(r => r.name === n)) && ['공주', '금산', '석성', '천안', '성남', '수지', '청주'].every(n => dataRows.some(r => r.name === n)));
check('data/plants.json: 수치 있는 정수장은 항목 60개 + 급수지역(area) · 자료 없는 곳은 빈 값(hasData=false)', dataRows.every(r => r.area && r.v && Object.keys(r.v).length === 60 && r.v['우라늄'] === '') && noRows.every(r => r.area && r.v && Object.keys(r.v).length === 0 && r.hasData === false));
check('data/plants.json: 주 항목 5개(pH·잔류염소·탁도·철·망간)가 모든 수치 정수장에 존재 · CSV 컬럼명 정규화(수소이온농도→pH)', dataRows.every(r => plantsData.mainDefs.every(d => typeof r.v[d.k] === 'string' && r.v[d.k] !== '')) && !dataRows.some(r => '수소이온농도' in r.v));
check('data/plants.json: 급수지역 규칙 — Z열>소재지>공급_시·군>취수장 위치 · 이름 불일치 5쌍 매칭 · 후보 2곳(수원→성남·수지, 안산→반월·시흥)', plantsData.rows.some(r => r.name === '성남' && r.area.split(',').indexOf('수원') !== -1 && r.areaSrc === 'Z열') && plantsData.rows.some(r => r.name === '수지' && r.area.split(',').indexOf('수원') !== -1) && plantsData.rows.some(r => r.name === '반월' && r.area === '안산') && plantsData.rows.some(r => r.name === '시흥' && r.area.split(',').indexOf('안산') !== -1) && plantsData.rows.some(r => r.name === '공주' && r.area === '공주,청양') && plantsData.rows.some(r => r.name === '군산' && r.area === '군산') && plantsData.rows.some(r => r.name === '블루베리') && plantsData.rows.every(r => ['Z열', '소재지', '소재지(xlsx)', '공급_시·군', '취수장 위치'].indexOf(r.areaSrc) !== -1));
check('data/plants.json: 정수장 id 중복 없음', new Set(plantsData.rows.map(r => r.id)).size === plantsData.rows.length);
check('지도 라이브러리·정적 라우트 잔여물 없음', !/vendor\/leaflet/.test(templateHtml) && !/vendor\/leaflet/.test(serverJs));
/* ---------- 항목별 쉬운 설명 (클릭해서 펼치기) ---------- */
console.log('\n[8] 항목별 쉬운 설명');
const allKeys = plantsData.mainDefs.concat(plantsData.extraDefs).map(d => d.k);
check('data/item-info.json: 60개 항목 모두 설명 보유 (what·sense·health 비어 있지 않음)', allKeys.length === 60 && allKeys.every(k => itemInfo[k] && typeof itemInfo[k].what === 'string' && itemInfo[k].what.length > 5 && typeof itemInfo[k].sense === 'string' && itemInfo[k].sense.length > 3 && typeof itemInfo[k].health === 'string' && itemInfo[k].health.length > 5) && Object.keys(itemInfo).length === 60);
check('data/item-info.json: 맛·냄새·색 설명에 기준/냄새·맛 안내 포함 (철·망간·탁도·잔류염소·pH)', ['철', '망간', '탁도', '잔류염소', 'pH'].every(k => /맛|냄새|색/.test(itemInfo[k].sense)));
check('lib/plants.js: item-info.json 을 읽어 itemInfo 로 함께 제공', /item-info\.json/.test(libPlantsJs) && /itemInfo: itemInfo/.test(libPlantsJs));
check('mobile.js: 항목 데이터에 설명 연결 (ITEM_INFO[def.k])', /ITEM_INFO = PD\.itemInfo \|\| \{\}/.test(script) && /info: ITEM_INFO\[def\.k\] \|\| null/.test(script));
check('수질 측정 결과: 항목 행이 <details class="rrow"> + <summary> + 설명 아이콘 + 설명 본문', /'<details class="rrow ' \+ \(it\.st === 'bad' \? 'bad' : 'ok'\) \+ '">'/.test(script) && /rinfoChipHtml\(\) \+/.test(script) && /'<\/summary>' \+[\s\S]{0,40}infoBodyHtml\(it\) \+[\s\S]{0,20}'<\/details>'/.test(script));
check('설명 아이콘: 모든 행에 같은 정보(ⓘ) SVG 아이콘 (rinfoChipHtml 공용) · "설명" 글자 배지 없음 · 스크린리더용 라벨 유지', (script.match(/rinfoChipHtml\(\)/g) || []).length >= 3 && /function rinfoChipHtml\(\)\{/.test(script) && /<span class="rinfo-chip">' \+[\s\S]{0,260}<svg viewBox="0 0 24 24"[\s\S]{0,200}<circle cx="12" cy="12" r="9"/.test(script) && /<span class="sr-only">설명<\/span>/.test(script) && !/rinfo-chip">설명</.test(script) && /\.rinfo-chip\{[^}]*width:22px; height:22px/.test(style) && /\.rinfo-chip svg\{display:block; width:15px; height:15px\}/.test(style) && /details\[open\] > summary \.rinfo-chip\{background:var\(--blue\); color:#fff\}/.test(style) && !/\.rinfo-chip::after/.test(style));
check('다른 검사 항목 55개: <details class="mrow"> + <summary> + 설명 본문', /'<details class="mrow"><summary>'/.test(script) && /<span class="mkn">' \+ esc\(it\.k\) \+ '<\/span><small>'/.test(script) && /infoBodyHtml\(it\) \+ '<\/details>'/.test(script));
check('설명 본문 구성: 이런 항목이에요 / 맛·냄새·색 / 건강에는', /이런 항목이에요/.test(script) && /맛·냄새·색/.test(script) && /건강에는/.test(script) && /function infoBodyHtml\(/.test(script));
check('설명 펼치기 안내 문구 (측정 결과 카드 + 다른 검사 항목 목록)', (script.match(/항목을 누르면/g) || []).length >= 2 && /class="rc-hint"/.test(script));
check('설명 토글 CSS: <summary> 터치 영역 44px 이상 · 포커스 표시 · 열림 상태 아이콘 강조', /\.rrow > summary\{[^}]*min-height:44px/.test(style) && /\.mrow > summary\{[^}]*min-height:44px/.test(style) && /\.rrow > summary:focus-visible/.test(style) && /\.mrow > summary:focus-visible/.test(style) && /details\[open\] > summary \.rinfo-chip\{background:var\(--blue\); color:#fff\}/.test(style) && /\.rinfo-body\{/.test(style));
check('설명 데이터가 템플릿 주입 데이터에 포함됨 (loadPlants → __PLANT_DATA__)', (() => { try { const lp = require(FILES.libPlants); const p = lp.loadPlants(); return !!(p && p.itemInfo && p.itemInfo['철'] && p.itemInfo['철'].what); } catch (e) { return false; } })());

/* ---------- 원인 진단 카드 시각화 ---------- */
console.log('\n[9] 원인 진단 시각화');
check('원인 진단 데이터: 고른 증상(symptoms) · 영향 인자(factors·matched) · 기준 진단 각주(foot) 분리', /let symptoms = picked\.map\(function\(p\)\{ return \{ label: p\.label, value: p\.value \}; \}\);/.test(script) && /return \{ cls: cls, title: title, lines: lines, symptoms: symptoms, factors: factors, matched: matched,/.test(script) && /foot: '\(2025년 12월 법정수질검사 결과 기준 진단\)'/.test(script));
check('원인 진단 렌더: diagHtml(d, dg) — 증상 칩(.dchip) → 영향 인자 행(.dfac: 측정값·기준·적합/초과 배지) → 요약(.diag-notes)', /function diagHtml\(d, dg\)\{/.test(script) && /function diagItemOf\(d, k\)\{/.test(script) && /diagHtml\(d, dg\) \+/.test(script) && /class="diag-badge">원인 진단</.test(script) && /class="diag-flag hit">기준 초과 항목과 일치</.test(script) && /class="diag-flag none">기준 초과 항목 없음</.test(script) && /class="dchip"><span class="dc-cat">/.test(script) && /class="dfac ' \+ \(hit \? 'bad' : 'ok'\)/.test(script) && /class="dfac-v">/.test(script) && /class="diag-notes">/.test(script) && /class="diag-foot">/.test(script) && !/<div class="diag ' \+ dg\.cls \+ '" role="note"><b class="t">원인 진단 — /.test(script) && !/ds-arrow/.test(script + style));
check('원인 진단 카드 CSS: 배지·상태 플래그·증상 칩·인자 행(초과=붉은 배경)·요약·각주', /\.diag-head\{/.test(style) && /\.diag-badge\{[^}]*background:var\(--blue-soft\); color:var\(--blue-dark\)/.test(style) && /\.diag-flag\.hit\{background:var\(--pill-bad-bg\); color:var\(--pill-bad\)\}/.test(style) && /\.diag-flag\.none\{background:var\(--soft\); color:var\(--sub\)\}/.test(style) && /\.dchip\{/.test(style) && /\.dfacs\{/.test(style) && /\.dfac\.bad\{background:var\(--pill-bad-bg\)\}/.test(style) && /\.diag-more\{[^}]*border-top:1px solid var\(--line\)/.test(style) && /\.diag-foot\{/.test(style) && /\.diag b\.t\{[^}]*font-size:16\.5px/.test(style));
check('원인 진단 해설·각주는 토글(<details class="diag-more">) 안에 — 기본 접힘, 누르면 펼쳐짐', /'<details class="diag-more">' \+\s*'<summary>진단 해설 보기<\/summary>' \+/.test(script) && /\.diag-more > summary\{[^}]*list-style:none; cursor:pointer; margin:6px 0 0; font-size:12px; font-weight:700; color:var\(--blue-dark\); background:var\(--blue-soft\); border-radius:99px; padding:3px 9px; min-height:28px/.test(style) && /\.diag-more > summary::-webkit-details-marker\{display:none\}/.test(style) && /\.diag-more > summary::after\{content:'▾'/.test(style) && /\.diag-more\[open\] > summary::after\{transform:rotate\(180deg\)\}/.test(style) && /\.diag-more > summary:focus-visible\{outline:3px solid var\(--blue-dark\)/.test(style) && !/<details class="diag-more" open/.test(script));
check('EJS 템플릿 렌더 성공 (include + 데이터 주입)', (() => {
  try {
    const out = require('ejs').render(templateHtml, { plants: plantsData, assetV: { css: '1', js: '1' } }, { filename: FILES.template });
    return out.indexOf('<div class="bottle-friend"') !== -1 && out.indexOf('window.__PLANT_DATA__ = {') !== -1 &&
      out.indexOf('<main id="view"></main>') !== -1 && out.indexOf('id="chatPanel"') !== -1 && out.indexOf('<%') === -1;
  } catch (e) { return false; }
})());

/* ---------- 결과 ---------- */
console.log('\n========================================');
console.log('통과 ' + pass + ' / 실패 ' + fail + ' (전체 ' + (pass + fail) + ')');
if (fail) {
  console.log('\n실패 항목:');
  failures.forEach(f => console.log('  - ' + f));
  process.exit(1);
}
console.log('MOBILE QUALITY CHECK OK');
