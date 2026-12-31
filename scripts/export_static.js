'use strict';
/*
 * /mobile 화면을 외부 파일 없이 열 수 있는 단일 HTML 파일로 저장한다.
 * 실행: node scripts/export_static.js  →  프로젝트 루트에 "물길_모바일.html" 생성
 *   - CSS(/public/mobile.css)와 JS(/public/mobile.js), 정수장 데이터(__PLANT_DATA__)를 모두 HTML 안에 인라인한다.
 *   - 단, 챗봇 AI 답변(/api/chat)과 GPS 주소 확인(/api/reverse-geocode)은 서버 기능이라
 *     이 파일을 file:// 로 열면 규칙 기반 답변으로 대체되고 GPS 역지오코딩은 안내 문구가 나온다.
 *   - 서버(/mobile)로 열면 모든 기능이 그대로 동작한다.
 */
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const { loadPlants } = require('../lib/plants.js');

const ROOT = path.join(__dirname, '..');
const TEMPLATE = path.join(ROOT, 'views', 'mobile.ejs');
const CSS = path.join(ROOT, 'public', 'mobile.css');
const JS = path.join(ROOT, 'public', 'mobile.js');
const OUT = path.join(ROOT, process.argv[2] || '물길_모바일.html');

function safeScript(s) { return s.replace(/<\/script/gi, '<\\/script'); }
function safeStyle(s) { return s.replace(/<\/style/gi, '<\\/style'); }

const LOGO = path.join(ROOT, 'public', 'kwater-logo.png');
const BANNER_CHAR = path.join(ROOT, 'public', 'banner-char.png');
const template = fs.readFileSync(TEMPLATE, 'utf8');
const css = fs.readFileSync(CSS, 'utf8');
const js = fs.readFileSync(JS, 'utf8');
const plants = loadPlants();
const logoUri = 'data:image/png;base64,' + fs.readFileSync(LOGO).toString('base64');
const bannerCharUri = 'data:image/png;base64,' + fs.readFileSync(BANNER_CHAR).toString('base64');
const CHAR_URIS = {};
['char-walk', 'char-stop'].forEach((name) => {
  const file = path.join(ROOT, 'public', name + '.png');
  if (fs.existsSync(file)) CHAR_URIS[name] = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
});

let html = ejs.render(template, { plants }, { filename: TEMPLATE });
html = html.replace(/<link rel="stylesheet" href="\/public\/mobile\.css">/, () => '<style>\n' + safeStyle(css) + '\n</style>');
html = html.replace(/<script src="\/public\/mobile\.js"><\/script>/, () => '<script>\n' + safeScript(js) + '\n</script>');
// 워터마크 로고는 data URI로 심는다 (파일 하나로 열어도 표시되도록)
html = html.replace(/src="\/public\/kwater-logo\.png"/g, () => 'src="' + logoUri + '"');
// 민원 신청 배너 캐릭터 이미지도 data URI로 심는다
html = html.replace(/src="\/public\/banner-char\.png"/g, () => 'src="' + bannerCharUri + '"');
// 하단 방울이 캐릭터 이미지 2장(걷기·멈춤)도 data URI로 심는다
html = html.replace(/src="\/public\/char-walk\.png"/g, () => 'src="' + CHAR_URIS['char-walk'] + '"');
html = html.replace(/src="\/public\/char-stop\.png"/g, () => 'src="' + CHAR_URIS['char-stop'] + '"');
// 데이터 리터럴도 </script> 안전 처리
html = html.replace(/(window\.__PLANT_DATA__ = )([\s\S]*?);<\/script>/, (m, a, b) => a + b.replace(/<\/script/gi, '<\\/script') + ';</script>');

fs.writeFileSync(OUT, html, 'utf8');
console.log('저장 완료: ' + OUT + ' (' + html.length + ' bytes)');
