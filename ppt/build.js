/*
 * 물길 — 15조 MVP 발표 PPT 생성 스크립트
 * 실행: node ppt/build.js   (결과: 물길_발표.pptx)
 * 의존: pptxgenjs (node_modules, package.json에는 저장하지 않음)
 */
const fs = require('fs');
const path = require('path');
const PptxGenJS = require('pptxgenjs');

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in (LAYOUT_16x9는 10 x 5.625 in)
pptx.author = '15조';
pptx.company = 'K-water 물길';
pptx.title = '물길 — 우리집에 오는 물 (15조 MVP 발표)';
pptx.subject = '15조 MVP 발표';

const F = 'Malgun Gothic';
const C = {
  navy: '0B3B66', deep: '08294A', blue: '1259B3', accent: '00A3DC', cyan: '37C6F0',
  light: 'F1F6FB', soft: 'E6F2FC', card: 'FFFFFF', text: '16283C', muted: '5C6C7E',
  border: 'D9E4EF', white: 'FFFFFF', pale: 'CFE4F7', dim: '9FC3E3',
  chip: '12406B', chipLine: '2C6BA3',
};
/* pptxgenjs는 shadow 객체 값을 제자리에서 변환하므로 호출할 때마다 새 객체를 만든다 */
const SHADOW = () => ({ type: 'outer', color: '0B3B66', blur: 6, offset: 2, angle: 90, opacity: 0.14 });
const IMG = f => path.join(__dirname, 'img', f);
/* 디버그용: SLIDES=1,2,3 환경변수로 일부 슬라이드만 생성 */
const ONLY = process.env.SLIDES ? process.env.SLIDES.split(',').map(Number) : null;
let _slideNo = 0;
function slide(fn) { _slideNo++; if (!ONLY || ONLY.includes(_slideNo)) fn(); }
const aspect = f => { const b = fs.readFileSync(IMG(f)); return b.readUInt32BE(16) / b.readUInt32BE(20); };

/* ---------------- helpers ---------------- */
function footer(slide, n, dark) {
  slide.addShape(pptx.ShapeType.line, { x: 0.6, y: 6.95, w: 12.13, h: 0, line: { color: dark ? '2C5A85' : C.border, width: 1 } });
  slide.addText('물길 — 우리집에 오는 물  ·  15조', { x: 0.6, y: 7.0, w: 6, h: 0.28, fontSize: 10, color: dark ? C.dim : C.muted, fontFace: F, margin: 0, valign: 'middle' });
  slide.addText(String(n).padStart(2, '0'), { x: 11.73, y: 7.0, w: 1.0, h: 0.28, fontSize: 10, color: dark ? C.dim : C.muted, fontFace: F, align: 'right', margin: 0, valign: 'middle' });
}

function header(slide, kicker, title, sub, titleSize) {
  slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: 0.62, w: 0.3, h: 0.055, fill: { color: C.accent }, line: { color: C.accent, width: 0 } });
  slide.addText(kicker, { x: 1.02, y: 0.45, w: 7, h: 0.3, fontSize: 12, bold: true, color: C.accent, fontFace: F, charSpacing: 1.2, margin: 0, valign: 'middle' });
  slide.addText(title, { x: 0.6, y: 0.78, w: 12.15, h: 0.62, fontSize: titleSize || 26, bold: true, color: C.text, fontFace: F, margin: 0, valign: 'middle' });
  if (sub) slide.addText(sub, { x: 0.6, y: 1.43, w: 12.15, h: 0.3, fontSize: 13, color: C.muted, fontFace: F, margin: 0, valign: 'middle' });
}

function roundRect(slide, x, y, w, h, o = {}) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h, rectRadius: o.radius === undefined ? 0.08 : o.radius,
    fill: { color: o.fill || C.card },
    line: { color: o.line || C.border, width: o.lineWidth === undefined ? 1 : o.lineWidth },
    ...(o.shadow ? { shadow: SHADOW() } : {}),
  });
}

/* 번호 배지 + 제목 + 설명 카드 (tall: 2줄형, compact: 촘촘형) */
function pointCard(slide, x, y, w, h, num, title, desc, opts = {}) {
  roundRect(slide, x, y, w, h, { fill: opts.fill || C.card, line: opts.line || C.border, shadow: opts.shadow });
  slide.addShape(pptx.ShapeType.roundRect, { x, y: y + 0.16, w: 0.07, h: h - 0.32, rectRadius: 0.03, fill: { color: opts.bar || C.accent }, line: { color: opts.bar || C.accent, width: 0 } });
  const tall = h >= 1.15;
  const d = tall ? 0.46 : 0.4;
  slide.addShape(pptx.ShapeType.ellipse, { x: x + 0.22, y: y + (h - d) / 2, w: d, h: d, fill: { color: opts.badgeFill || C.soft }, line: { color: opts.badgeFill || C.soft, width: 0 } });
  slide.addText(String(num).padStart(2, '0'), { x: x + 0.22, y: y + (h - d) / 2, w: d, h: d, fontSize: tall ? 11 : 10, bold: true, color: opts.badgeColor || C.blue, fontFace: F, align: 'center', valign: 'middle', margin: 0 });
  const tx = x + 0.84, tw = w - 0.84 - 0.2;
  slide.addText(title, { x: tx, y: y + (tall ? 0.16 : 0.07), w: tw, h: tall ? 0.36 : 0.3, fontSize: tall ? 16 : 14, bold: true, color: opts.titleColor || C.text, fontFace: F, margin: 0, valign: 'middle' });
  slide.addText(desc, { x: tx, y: y + (tall ? 0.55 : 0.37), w: tw, h: h - (tall ? 0.65 : 0.43), fontSize: tall ? 12 : 11.5, color: opts.descColor || C.muted, fontFace: F, margin: 0, valign: 'top' });
}

/* 스마트폰 프레임 + 모바일 스크린샷 */
function phoneFrame(slide, file, x, y, w, h) {
  slide.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.26, fill: { color: '0E2438' }, line: { color: '0E2438', width: 0 }, shadow: SHADOW() });
  slide.addShape(pptx.ShapeType.roundRect, { x: x + w / 2 - 0.42, y: y + 0.055, w: 0.84, h: 0.07, rectRadius: 0.03, fill: { color: '2B4A63' }, line: { color: '2B4A63', width: 0 } });
  const pad = 0.13, top = 0.2, bottom = 0.14;
  const aw = w - pad * 2, ah = h - top - bottom;
  const a = aspect(file);
  let iw = aw, ih = aw / a;
  if (ih > ah) { ih = ah; iw = ah * a; }
  slide.addImage({ path: IMG(file), x: x + (w - iw) / 2, y: y + top + (ah - ih) / 2, w: iw, h: ih });
}

/* PC 브라우저 프레임 + 화면 캡처. y = 프레임 상단. 반환값 = 프레임 전체 높이 */
function browserFrame(slide, file, x, y, w, url) {
  const ih = w / aspect(file);
  const bar = 0.34, pad = 0.09;
  const total = bar + ih + pad;
  slide.addShape(pptx.ShapeType.roundRect, { x: x - pad, y, w: w + pad * 2, h: total, rectRadius: 0.07, fill: { color: 'FFFFFF' }, line: { color: C.border, width: 1 }, shadow: SHADOW() });
  ['FF5F57', 'FEBC2E', '28C840'].forEach((c, i) => {
    slide.addShape(pptx.ShapeType.ellipse, { x: x + 0.08 + i * 0.17, y: y + 0.12, w: 0.1, h: 0.1, fill: { color: c }, line: { color: c, width: 0 } });
  });
  const pw = Math.min(w - 0.85, 4.4);
  slide.addShape(pptx.ShapeType.roundRect, { x: x + 0.68, y: y + 0.065, w: pw, h: 0.21, rectRadius: 0.1, fill: { color: 'F1F5F9' }, line: { color: 'F1F5F9', width: 0 } });
  slide.addText(url, { x: x + 0.68, y: y + 0.065, w: pw, h: 0.21, fontSize: 8.5, color: C.muted, fontFace: F, align: 'center', valign: 'middle', margin: 0 });
  slide.addImage({ path: IMG(file), x, y: y + bar, w, h: ih });
  return total;
}

function qrCard(slide, x, y, w, h) {
  roundRect(slide, x, y, w, h, { fill: C.white, line: C.white, shadow: true, radius: 0.14 });
  const q = Math.min(w - 0.7, 2.5);
  slide.addImage({ path: IMG('qr_mobile.png'), x: x + (w - q) / 2, y: y + 0.3, w: q, h: q });
  const ty = y + 0.3 + q + 0.18;
  slide.addText('휴대폰으로 지금 접속', { x: x + 0.15, y: ty, w: w - 0.3, h: 0.34, fontSize: 15, bold: true, color: C.navy, fontFace: F, align: 'center', margin: 0, valign: 'middle' });
  slide.addText('mulmat.vercel.app/mobile', { x: x + 0.15, y: ty + 0.38, w: w - 0.3, h: 0.3, fontSize: 12.5, bold: true, color: C.accent, fontFace: F, align: 'center', margin: 0, valign: 'middle' });
  slide.addText('QR코드를 스캔해 주세요', { x: x + 0.15, y: ty + 0.72, w: w - 0.3, h: 0.28, fontSize: 11, color: C.muted, fontFace: F, align: 'center', margin: 0, valign: 'middle' });
}

function decorate(slide) {
  slide.addShape(pptx.ShapeType.ellipse, { x: 9.2, y: -1.9, w: 6.4, h: 6.4, fill: { color: '1E6FB0', transparency: 50 }, line: { color: '1E6FB0', width: 0 } });
  slide.addShape(pptx.ShapeType.ellipse, { x: -1.6, y: 5.0, w: 4.8, h: 4.8, fill: { color: '0F5E9E', transparency: 55 }, line: { color: '0F5E9E', width: 0 } });
  slide.addShape(pptx.ShapeType.ellipse, { x: 5.6, y: 5.9, w: 2.2, h: 2.2, fill: { color: '1E86C8', transparency: 65 }, line: { color: '1E86C8', width: 0 } });
}

/* ================= 1. 표지 ================= */
slide(() => {
  const s = pptx.addSlide();
  s.background = { color: C.navy };
  decorate(s);
  s.addText('K-water 물길  ·  15조 MVP 발표', { x: 0.85, y: 1.45, w: 7.5, h: 0.34, fontSize: 14, bold: true, color: C.cyan, fontFace: F, charSpacing: 1.5, margin: 0, valign: 'middle' });
  s.addText('물길', { x: 0.8, y: 1.8, w: 7.5, h: 1.5, fontSize: 84, bold: true, color: C.white, fontFace: F, margin: 0, valign: 'middle' });
  s.addShape(pptx.ShapeType.rect, { x: 0.9, y: 3.35, w: 0.7, h: 0.07, fill: { color: C.cyan }, line: { color: C.cyan, width: 0 } });
  s.addText('우리집에 오는 물,\n믿고 마실 수 있을까요?', { x: 0.85, y: 3.6, w: 7.6, h: 1.15, fontSize: 27, bold: true, color: C.pale, fontFace: F, margin: 0, valign: 'top' });
  s.addText('주소만 넣으면 우리 동네 수질을 쉬운 말로 보여주는 서비스', { x: 0.85, y: 4.88, w: 7.6, h: 0.36, fontSize: 15, color: C.dim, fontFace: F, margin: 0, valign: 'middle' });

  const chips = ['정수장 선택', '설문조사', '대시보드', '민원 신청', '담당자 처리'];
  const cw = [1.5, 1.25, 1.3, 1.3, 1.45];
  let cx = 0.85;
  chips.forEach((t, i) => {
    roundRect(s, cx, 5.7, cw[i], 0.46, { fill: C.chip, line: C.chipLine, radius: 0.23, lineWidth: 1 });
    s.addText(t, { x: cx, y: 5.7, w: cw[i], h: 0.46, fontSize: 12, bold: true, color: C.pale, fontFace: F, align: 'center', valign: 'middle', margin: 0 });
    cx += cw[i];
    if (i < chips.length - 1) {
      s.addText('→', { x: cx, y: 5.7, w: 0.36, h: 0.46, fontSize: 13, bold: true, color: '5FA8E0', fontFace: F, align: 'center', valign: 'middle', margin: 0 });
      cx += 0.36;
    }
  });
  qrCard(s, 9.3, 1.5, 3.35, 4.62);
  footer(s, 1, true);
  s.addNotes([
    '안녕하세요, 15조입니다.',
    '',
    '"우리집에 오는 물, 믿고 마실 수 있을까요?"',
    '',
    '수돗물 냄새나 맛 때문에 한 번쯤 불안했던 경험, 다들 있으시죠?',
    '',
    'K-water 정수장의 2025년 법정수질검사 결과는 공개되어 있습니다.',
    '그런데 숫자가 어려워서, 주민 입장에서는 내 동네 물이 어떤지 바로 알기 어렵습니다.',
    '',
    '그래서 저희는 주소만 넣으면 우리 동네 수질을 쉬운 말로 보여주는 서비스, \'물길\'을 만들었습니다.',
    '',
    '발표를 진행하기 앞서 화면에 띄어진 QR코드에 접속해 주시면 감사하겠습니다.',
  ].join('\n'));
});

/* ================= 2. 오프닝: index.html 첫 화면 + QR ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'OPENING', '법정수질검사는 공개되지만, 주민에게는 아직 어렵습니다',
    '냄새·맛 때문에 한 번쯤 불안했던 경험 — 결과는 공개되지만 숫자가 어려워 내 동네 물이 어떤지 바로 알기 어렵습니다');
  browserFrame(s, 'index_home.png', 0.6, 1.85, 5.95, 'mulmat.vercel.app — index.html 첫 화면');

  const x = 7.0, w = 5.73;
  const pts = [
    ['01', '냄새·맛 때문에 한 번쯤 불안', '수돗물을 믿고 마시기 어려웠던 경험'],
    ['02', '법정수질검사 결과는 공개', 'K-water 정수장의 2025년 법정수질검사 결과 공개'],
    ['03', '그런데 숫자가 어렵다', '주민 입장에서 내 동네 물이 어떤지 바로 알기 어렵게'],
  ];
  pts.forEach((p, i) => {
    const y = 1.85 + i * 0.95;
    pointCard(s, x, y, w, 0.84, p[0], p[1], p[2], { fill: C.light, line: C.light });
  });
  roundRect(s, x, 4.8, w, 0.82, { fill: C.navy, line: C.navy, radius: 0.1 });
  s.addText("→ 주소만 넣으면, 우리 동네 수질을 쉬운 말로\n    보여주는 서비스 — '물길'", { x: x + 0.25, y: 4.8, w: w - 0.5, h: 0.82, fontSize: 14.5, bold: true, color: C.white, fontFace: F, margin: 0, valign: 'middle' });

  s.addImage({ path: IMG('qr_mobile.png'), x, y: 5.8, w: 1.02, h: 1.02 });
  s.addText('화면의 QR코드로 접속해 주세요', { x: x + 1.2, y: 5.82, w: w - 1.2, h: 0.36, fontSize: 14, bold: true, color: C.text, fontFace: F, margin: 0, valign: 'middle' });
  s.addText('mulmat.vercel.app/mobile  ·  정수장 선택 화면으로 이동', { x: x + 1.2, y: 6.2, w: w - 1.2, h: 0.34, fontSize: 11.5, color: C.accent, fontFace: F, margin: 0, valign: 'middle' });
  footer(s, 2);
  s.addNotes([
    '[화면: index.html 첫 화면 + QR]',
    '',
    '"우리집에 오는 물, 믿고 마실 수 있을까요?"',
    '수돗물 냄새나 맛 때문에 한 번쯤 불안했던 경험, 다들 있으시죠?',
    'K-water 정수장의 2025년 법정수질검사 결과는 공개되어 있습니다.',
    '그런데 숫자가 어려워서, 주민 입장에서는 내 동네 물이 어떤지 바로 알기 어렵습니다.',
    '그래서 저희는 주소만 넣으면 우리 동네 수질을 쉬운 말로 보여주는 서비스, \'물길\'을 만들었습니다.',
    '발표를 진행하기 앞서 화면에 띄어진 QR코드에 접속해 주시면 감사하겠습니다.',
  ].join('\n'));
});

/* ================= 3. 사용 흐름 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'OVERVIEW', '사용 흐름 — 정수장 선택 → 설문 → 대시보드 → 민원 → 담당자 처리',
    '주민은 1분이면 우리 동네 수질을 확인하고, 불편이 있으면 바로 민원을 접수합니다', 23);

  const steps = [
    ['정수장 선택', '주소·지역·정수장 이름으로 검색\n\'현 위치로 찾기\'로 가까운 정수장 탐색'],
    ['설문조사', '수질 만족 여부(Q1)로 분기\n10문항 · 만족하면 바로 결과로'],
    ['결과 확인', '종합점수·판정(음용 가능)\n항목별 측정값·기준 적합\n\'인포메이션\' 쉬운 설명'],
    ['민원 신청', '하단 K-water 민원 신청\n민원 유형 선택 → 접수번호 발급'],
    ['담당자 처리', '관리자 대시보드 실시간 반영\n접수·이관·단계별 조치·이력'],
  ];
  const w = 2.2, gap = 0.33, y = 1.9, h = 3.5;
  steps.forEach((st, i) => {
    const x = 0.55 + i * (w + gap);
    roundRect(s, x, y, w, h, { fill: C.card, line: C.border, shadow: true, radius: 0.1 });
    s.addShape(pptx.ShapeType.rect, { x: x + 0.18, y: y + 0.22, w: w - 0.36, h: 0.07, fill: { color: i === 4 ? C.navy : C.accent }, line: { color: i === 4 ? C.navy : C.accent, width: 0 } });
    s.addText('STEP ' + String(i + 1).padStart(2, '0'), { x: x + 0.18, y: y + 0.42, w: w - 0.36, h: 0.28, fontSize: 10.5, bold: true, color: C.accent, fontFace: F, charSpacing: 1, margin: 0, valign: 'middle' });
    s.addText(st[0], { x: x + 0.18, y: y + 0.72, w: w - 0.36, h: 0.46, fontSize: 18, bold: true, color: C.text, fontFace: F, margin: 0, valign: 'middle' });
    s.addShape(pptx.ShapeType.line, { x: x + 0.18, y: y + 1.3, w: w - 0.36, h: 0, line: { color: C.border, width: 1 } });
    s.addText(st[1], { x: x + 0.18, y: y + 1.45, w: w - 0.36, h: 1.9, fontSize: 11.5, color: C.muted, fontFace: F, margin: 0, valign: 'top' });
    if (i < steps.length - 1) {
      s.addText('→', { x: x + w + 0.03, y: y + h / 2 - 0.25, w: 0.27, h: 0.5, fontSize: 16, bold: true, color: C.accent, fontFace: F, align: 'center', valign: 'middle', margin: 0 });
    }
  });

  roundRect(s, 0.55, 5.68, 6.1, 1.04, { fill: C.soft, line: 'CFE1F3', radius: 0.1 });
  s.addText('주민 (모바일)', { x: 0.78, y: 5.78, w: 3, h: 0.26, fontSize: 11.5, bold: true, color: C.accent, fontFace: F, margin: 0, valign: 'middle' });
  s.addText('QR 접속 → 정수장 선택 → 설문 → 대시보드 확인 → 민원 신청', { x: 0.78, y: 6.05, w: 5.7, h: 0.56, fontSize: 12, color: C.text, fontFace: F, margin: 0, valign: 'top' });

  roundRect(s, 6.78, 5.68, 6.11, 1.04, { fill: C.light, line: C.border, radius: 0.1 });
  s.addText('담당자 (PC 관리자)', { x: 7.01, y: 5.78, w: 3, h: 0.26, fontSize: 11.5, bold: true, color: C.blue, fontFace: F, margin: 0, valign: 'middle' });
  s.addText('로그인 → 설문·민원 현황 파악 → 조치 상태 관리 (접수 → 담당자 확인 → 현장 검사 → 주민 안내 → 완료)', { x: 7.01, y: 6.05, w: 5.7, h: 0.56, fontSize: 12, color: C.text, fontFace: F, margin: 0, valign: 'top' });
  footer(s, 3);
  s.addNotes([
    '[화면: 사용 흐름]',
    '',
    '사용 흐름은 다음과 같습니다.',
    '정수장 선택 → 설문조사 → 결과 확인 및 민원신청 관련 대시보드입니다.',
    '',
    '주민은 모바일에서 QR로 접속해 정수장을 고르고, 설문에 답하면 우리 동네 수질 대시보드를 보고,',
    '불편이 있으면 그 자리에서 민원을 접수합니다. 접수된 내용은 K-water 담당자 화면으로 전달됩니다.',
  ].join('\n'));
});

/* ================= 4. 모바일 ① 정수장 선택 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'MOBILE 01', '정수장 선택 — 주소·지역·정수장 이름으로 찾기',
    "QR 접속 후 첫 화면 · '금산' 검색 → 금산 정수장 선택");
  phoneFrame(s, 'mobile_select.png', 0.85, 1.72, 3.62, 5.12);
  const x = 5.0, w = 7.73, h = 1.45, gap = 0.22, y0 = 1.85;
  pointCard(s, x, y0, w, h, 1, '주소·지역·정수장 이름으로 검색', '주소나 지역 이름, 정수장 이름을 입력하면 후보 정수장을 보여줍니다.');
  pointCard(s, x, y0 + (h + gap), w, h, 2, "'현 위치로 찾기'", '위치 권한을 허용하면 현재 위치에서 가까운 정수장을 찾아 줍니다.');
  pointCard(s, x, y0 + (h + gap) * 2, w, h, 3, '선택한 정수장 기준으로 안내', '선택한 정수장의 법정수질검사 결과를 바탕으로 설문과 대시보드가 이어집니다.');
  footer(s, 4);
  s.addNotes([
    '[화면: 모바일 — 정수장 선택]',
    '',
    '이제 실제 사용자가 쓰는 모바일 화면입니다.',
    '(문자 링크 \'물길 확인하기\' 클릭)',
    '',
    'QR코드를 통해 접속을 하시면 정수장 선택 화면으로 이동합니다.',
    '주소나 지역 이름, 정수장 이름으로 검색할 수 있고,',
    '위치 권한이 있으면 \'현 위치로 찾기\'도 됩니다.',
  ].join('\n'));
});

/* ================= 5. 모바일 ② 설문조사 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'MOBILE 02', '설문조사 — 수질 만족 여부로 갈라지는 10문항',
    'Q1. 현재 수질에 만족하십니까? (예 / 아니오)');
  const x = 0.6, w = 7.72, h = 1.45, gap = 0.22, y0 = 1.85;
  pointCard(s, x, y0, w, h, 1, "'현재 수질에 만족하십니까?'", '첫 질문에 예·아니오로 답합니다.');
  pointCard(s, x, y0 + (h + gap), w, h, 2, "예 → '다음 문항' → 바로 대시보드", '만족하면 추가 문항 없이 설문을 완료하고 수질 결과 화면으로 이동합니다.');
  pointCard(s, x, y0 + (h + gap) * 2, w, h, 3, '아니오 → Q2~Q10 세부 항목', '맛·냄새·색깔·탁도 등 불편 경험을 세부 항목에서 선택할 수 있습니다.');
  phoneFrame(s, 'mobile_survey.png', 9.1, 1.72, 3.62, 5.12);
  footer(s, 5);
  s.addNotes([
    '[화면: 모바일 — 설문조사]',
    '',
    '다음으로 설문조사 항목입니다.',
    '수질에 만족하시는지 묻고,',
    '수질 만족여부에 따른 세부항목을 선택할 수 있게 표현했습니다.',
    '',
    '만족(예)을 선택하면 다음 문항을 누르는 순간 설문이 완료되고 대시보드로 이동합니다.',
    '불만족(아니오)이면 Q2부터 Q10까지 세부 항목을 선택합니다.',
  ].join('\n'));
});

/* ================= 6. 모바일 ③ 대시보드 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'MOBILE 03', '대시보드 — 어려운 수치를 쉬운 말로',
    '설문을 마치면 우리 동네에 급수되는 정수장의 수질현황을 보여줍니다');
  phoneFrame(s, 'mobile_dashboard.png', 0.85, 1.72, 3.62, 5.12);
  const x = 5.0, w = 7.73, h = 1.45, gap = 0.22, y0 = 1.85;
  pointCard(s, x, y0, w, h, 1, '종합점수 · 판정', "'종합점수 5/5', '음용 가능 — 모든 항목 기준 내'처럼 한눈에 판정을 보여줍니다.");
  pointCard(s, x, y0 + (h + gap), w, h, 2, '항목별 측정값 · 기준 적합', '철·망간·탁도·잔류염소·pH 등의 측정값과 기준 대비 적합 여부를 그래프로 보여줍니다.');
  pointCard(s, x, y0 + (h + gap) * 2, w, h, 3, "'인포메이션' — 쉬운 설명", '인자를 누르면 느껴지는 맛·냄새와 건강에 끼치는 영향을 쉬운 말로 설명합니다.');
  footer(s, 6);
  s.addNotes([
    '[화면: 모바일 — 대시보드]',
    '',
    '설문 조사 이후, 우리 동네에 급수되는 정수장의 수질현황을 볼 수 있습니다.',
    '종합 점수와 \'음용 가능\' 같은 판정을 보여주고,',
    '항목별 측정값과 기준 적합여부를 보여주게 됩니다.',
    '\'인포메이션\'을 누르면 각 인자에 대한 느껴지는 맛, 건강에 끼치는 영향들을 보여주게 됩니다.',
  ].join('\n'));
});

/* ================= 7. 모바일 ④ K-water 민원 신청 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'MOBILE 04', 'K-water 민원 신청 — 불편이 남으면 그 자리에서 접수',
    "대시보드 하단 'K-water 민원 신청' 버튼으로 바로 민원 접수");
  phoneFrame(s, 'mobile_complaint.png', 0.85, 1.72, 3.62, 5.12);
  const x = 5.0, w = 7.73, h = 1.45, gap = 0.22, y0 = 1.85;
  pointCard(s, x, y0, w, h, 1, "하단 'K-water 민원 신청' 버튼", '수질에 불편이 있으면 대시보드 하단에서 바로 민원 접수 창을 엽니다.');
  pointCard(s, x, y0 + (h + gap), w, h, 2, '정수장·판정·설문 응답 자동 첨부', '정수장과 수질 판정, 내 설문 응답, 검사 시기가 함께 접수됩니다.');
  pointCard(s, x, y0 + (h + gap) * 2, w, h, 3, '민원 유형 선택 → 접수번호 발급', '맛·냄새, 색깔·탁도, 이물질, 수압·단수 등을 선택해 접수하면 담당자 화면으로 전달됩니다.');
  footer(s, 7);
  s.addNotes([
    '[화면: 모바일 — K-water 민원 신청]',
    '',
    '그럼에도 불구하고 수질에 대한 불편이 존재하면',
    '하단 K-water 민원 신청시 바로 민원접수를 할 수 있게 됩니다.',
    '',
    '민원 접수 이후 K-water 담당자 화면을 통해 설문조사 현황, 민원접수 현황 등을 표현합니다.',
  ].join('\n'));
});

/* ================= 8. 관리자 ① 로그인 게이트 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'ADMIN 01', '담당자 화면 — 승인된 담당자만 들어옵니다',
    '두 번째 프로그램, 민원 작업관리자 페이지 · 외부 유입을 막기 위한 관리자 로그인');
  browserFrame(s, 'admin_login.png', 0.6, 1.9, 6.0, 'mulmat.vercel.app/admin — 담당자 로그인');
  const x = 7.15, w = 5.58, h = 1.3, gap = 0.22, y0 = 1.95;
  pointCard(s, x, y0, w, h, 1, '관리자 로그인 게이트', '승인된 담당자만 이용할 수 있습니다. 아이디·비밀번호로 로그인합니다.');
  pointCard(s, x, y0 + (h + gap), w, h, 2, '로그인 전에는 접근 불가', '대시보드·조치 목록 등 관리자 화면은 로그인 전 열리지 않습니다.');
  pointCard(s, x, y0 + (h + gap) * 2, w, h, 3, '로그인 후 관리자 화면 진입', '설문조사 현황과 민원 접수 현황을 한 화면에서 확인합니다.');
  footer(s, 8);
  s.addNotes([
    '[화면: 관리자 — 로그인 게이트]',
    '',
    '저희의 두 번째 프로그램은 민원에 대한 작업관리자 페이지입니다.',
    '이 페이지의 특징은 보시는 것과 같이 외부의 유입을 방지하기 위해 관리자 아이디를 이용해서 로그인을 하게 됩니다.',
    '(로그인 후 — 다음 화면)',
  ].join('\n'));
});

/* ================= 9. 관리자 ② 대시보드 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'ADMIN 02', '대시보드 — 지역별 누적 현황을 한눈에',
    '특징 1. 담당자가 작업 진행 및 민원 건수에 대한 파악이 용이합니다');
  const x = 0.6, w = 5.5, h = 1.4, gap = 0.22, y0 = 1.85;
  pointCard(s, x, y0, w, h, 1, '지역별 누적 민원 현황', '지역별 누적 응답과 정수장 위치를 지도 핀으로 확인');
  pointCard(s, x, y0 + (h + gap), w, h, 2, '누적 응답 · 불만족률', '누적 응답 29건, 불만족률 45% — 담당자의 작업 진행 현황을 바로 파악합니다.');
  pointCard(s, x, y0 + (h + gap) * 2, w, h, 3, '최근 7일 불만 · 실시간 반영', '최근 7일 불만 13건(직전 7일 0건 대비 +13). 새 설문·민원은 실시간으로 자동 반영됩니다.');
  browserFrame(s, 'admin_dashboard.png', 6.5, 1.85, 6.15, 'mulmat.vercel.app/admin — 설문조사 결과 대시보드');
  footer(s, 9);
  s.addNotes([
    '[화면: 관리자 — 대시보드]',
    '',
    '(로그인 후) 대시보드 전체적인 특징 설명',
    '1. 담당자가 작업 진행 및 민원건 수에 대한 파악이 용이함',
    '   - 지역별 누적 민원 현황을 파악 가능, 누적응답과 불만족률을 파악하여 담당자의 작업진행 현황 파악이 용이하다는 장점',
    '',
    '새로 접수된 설문·민원은 실시간으로 자동 반영되어 목록과 지표가 바로 갱신됩니다.',
  ].join('\n'));
});

/* ================= 10. 관리자 ③ 조치 상태 관리 ================= */
slide(() => {
  const s = pptx.addSlide();
  header(s, 'ADMIN 03', '조치 상태 관리 — 접수부터 완료·이력까지',
    '특징 2. 실시간 업로드 · 접수/이관 · 이력 관리   |   특징 3. 현장 검사·조치 후 주민 안내');
  browserFrame(s, 'admin_detail.png', 0.6, 1.85, 5.7, 'mulmat.vercel.app/admin — 조치 상태 관리 · 처리 상세');
  s.addText('목록 컬럼: 정수장 · 사유 · 관할 · 접수일 · 처리일 · 상태', { x: 0.6, y: 6.32, w: 5.9, h: 0.3, fontSize: 11, color: C.muted, fontFace: F, margin: 0, valign: 'middle' });

  const rx = 6.6, rw = 6.13;
  const stages = ['접수', '담당자 확인', '현장 검사', '주민 안내', '완료'];
  const sw = 1.07, sg = 0.19;
  stages.forEach((t, i) => {
    const sx = rx + i * (sw + sg);
    const last = i === stages.length - 1;
    roundRect(s, sx, 1.85, sw, 0.52, { fill: last ? C.navy : (i === 1 ? C.soft : C.light), line: last ? C.navy : 'CFE1F3', radius: 0.12 });
    s.addText(t, { x: sx, y: 1.85, w: sw, h: 0.52, fontSize: 10.5, bold: true, color: last ? C.white : (i === 1 ? C.blue : C.text), fontFace: F, align: 'center', valign: 'middle', margin: 0 });
    if (!last) s.addText('→', { x: sx + sw, y: 1.85, w: sg, h: 0.52, fontSize: 11, bold: true, color: C.accent, fontFace: F, align: 'center', valign: 'middle', margin: 0 });
  });

  const h = 0.86, gap = 0.13, y0 = 2.62;
  pointCard(s, rx, y0, rw, h, 1, '실시간 업로드', '설문·민원이 접수되면 조치 목록에 실시간으로 올라옵니다.');
  pointCard(s, rx, y0 + (h + gap), rw, h, 2, '접수 · 이관', '담당자의 판단에 따라 접수 또는 이관으로 진행합니다.');
  pointCard(s, rx, y0 + (h + gap) * 2, rw, h, 3, '이력 관리', '단계별 처리 내용이 이력으로 남아 사후 관리까지 가능합니다.');
  pointCard(s, rx, y0 + (h + gap) * 3, rw, h, 4, '현장 검사 → 주민 안내', '현장 검사와 조치 후 주민에게 안내해 신뢰할 수 있는 결과를 만듭니다.');
  footer(s, 10);
  s.addNotes([
    '[화면: 관리자 — 조치 상태 관리 / 처리 상세]',
    '',
    '2. 정수장별 민원에 대한 상세한 내용은 조치 상태 관리창에서 파악이 가능하며,',
    '   민원에 대해 실시간으로 업로드가 됩니다.',
    '   해당 내용은 담당자의 판단에 따라 접수와 이관으로 진행 할 수 있으며,',
    '   향후 조치 사항에 이력으로 남김으로 사후 관리까지 고려한 작업 진행방식으로 진행함',
    '',
    '3. 현장 검사 및 조치를 취한 후 주민에게 안내를 함으로써 민원인이 신뢰할 수 있는 결과를 도출할 수 있습니다.',
  ].join('\n'));
});

/* ================= 11. 마무리 ================= */
slide(() => {
  const s = pptx.addSlide();
  s.background = { color: C.navy };
  decorate(s);
  s.addText('CLOSING', { x: 0.85, y: 1.05, w: 5, h: 0.3, fontSize: 12, bold: true, color: C.cyan, fontFace: F, charSpacing: 1.5, margin: 0, valign: 'middle' });
  s.addText('물길 — 우리집에 오는 물', { x: 0.82, y: 1.4, w: 7.6, h: 0.9, fontSize: 40, bold: true, color: C.white, fontFace: F, margin: 0, valign: 'middle' });
  s.addText('쉬운 수질 안내에서 민원 접수·조치 이력까지, 한 흐름으로.', { x: 0.85, y: 2.35, w: 7.6, h: 0.42, fontSize: 17, color: C.pale, fontFace: F, margin: 0, valign: 'middle' });

  const vals = ['쉬운 말로 보는 우리 동네 수질', '한 번의 터치로 K-water 민원 신청', '끝까지 남는 조치 이력'];
  vals.forEach((t, i) => {
    const y = 3.25 + i * 0.72;
    s.addShape(pptx.ShapeType.ellipse, { x: 0.88, y: y + 0.08, w: 0.42, h: 0.42, fill: { color: C.accent }, line: { color: C.accent, width: 0 } });
    s.addText('0' + (i + 1), { x: 0.88, y: y + 0.08, w: 0.42, h: 0.42, fontSize: 10.5, bold: true, color: C.white, fontFace: F, align: 'center', valign: 'middle', margin: 0 });
    s.addText(t, { x: 1.5, y: y + 0.08, w: 6.5, h: 0.42, fontSize: 17, bold: true, color: C.white, fontFace: F, margin: 0, valign: 'middle' });
  });
  s.addText('감사합니다  ·  15조', { x: 0.85, y: 5.65, w: 7.2, h: 0.5, fontSize: 22, bold: true, color: C.cyan, fontFace: F, margin: 0, valign: 'middle' });
  qrCard(s, 8.95, 1.4, 3.75, 4.75);
  footer(s, 11, true);
  s.addNotes([
    '[화면: 마무리]',
    '',
    '정리하면, 물길은 주민에게는 쉬운 수질 안내와 간편한 민원 접수를,',
    'K-water 담당자에게는 실시간 현황 파악과 조치 이력 관리를 제공합니다.',
    '',
    '이상 15조였습니다. 감사합니다.',
    '(질의응답)',
  ].join('\n'));
});

/* ---------------- save ---------------- */
const outFile = path.join(__dirname, '..', process.env.OUT || '물길_발표.pptx');
pptx.writeFile({ fileName: outFile }).then(() => {
  const st = fs.statSync(outFile);
  console.log('saved', outFile, st.size, 'bytes, slides =', pptx.slides.length);
}).catch(e => { console.error('FAILED', e); process.exit(1); });
