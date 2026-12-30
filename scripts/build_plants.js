'use strict';
/*
 * data/plants.json 생성 스크립트
 *   수질 수치 : kwater-water-quality-2025_rev1.csv (C열 시설명 = 정수장 이름, 60개 항목)
 *   정수장·급수지역 : 11111111.xlsx (D열 정수장명 → Z열 급수지역 원문)
 * 실행: node scripts/build_plants.js
 *
 * 규칙
 *  - 정수장 44곳 = xlsx D열. CSV에 수치가 없는 5곳(군산·해평·온산·대불·파주)은 hasData=false ("자료 없음").
 *  - 이름이 다른 5쌍은 같은 정수장으로 매칭: 구미(생활)→구미, 시흥(생활)→시흥, 아산(생활)→아산, 청주(생활)→청주, 블루밸리정수장→블루베리
 *  - 급수지역(area) = Z열(괄호 안 제외, '한수원' 제외, '증'→'증평') → 없으면 소재지 시·군 → 없으면 공급_시·공급_군 → 없으면 취수장 위치 시·군
 *  - CSV 컬럼명은 기존 항목명으로 정규화: 수소이온농도→pH, 대장균_분원성대장균군→분원성대장균군, 1_2-…→1,2-… 등
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const CSV_FILE = path.join(ROOT, 'kwater-water-quality-2025_rev1.csv');
const XLSX_FILE = path.join(ROOT, '11111111.xlsx');
const OUT_FILE = path.join(ROOT, 'data', 'plants.json');

/* ---------- CSV ---------- */
function parseCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
function readCsv(file) {
  let raw = fs.readFileSync(file, 'utf8');
  if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
  const lines = raw.split(/\r?\n/).filter(l => l.trim() !== '');
  const header = parseCsvLine(lines[0]).map(s => s.trim());
  const rows = lines.slice(1).map(l => {
    const c = parseCsvLine(l); const o = {};
    header.forEach((h, i) => { o[h] = (c[i] || '').trim(); });
    return o;
  });
  return { header, rows };
}

/* ---------- XLSX (의존성 없이 zip + xml 직접 읽기) ---------- */
function readZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('zip: EOCD 없음');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = {};
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const data = buf.slice(dataStart, dataStart + compSize);
    entries[name] = method === 0 ? data : zlib.inflateRawSync(data);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
function xmlUnescape(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function readXlsx(file) {
  const entries = readZipEntries(fs.readFileSync(file));
  const sharedXml = entries['xl/sharedStrings.xml'] ? entries['xl/sharedStrings.xml'].toString('utf8') : '';
  const sst = [];
  sharedXml.replace(/<si>([\s\S]*?)<\/si>/g, (m, inner) => {
    let s = '';
    inner.replace(/<t[^>]*>([\s\S]*?)<\/t>/g, (mm, tt) => { s += tt; return mm; });
    sst.push(xmlUnescape(s));
    return m;
  });
  const sheetXml = entries['xl/worksheets/sheet1.xml'].toString('utf8');
  const rows = [];
  sheetXml.replace(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g, (m, r, inner) => {
    const cells = {};
    inner.replace(/<c r="([A-Z]+)(\d+)"([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g, (mm, col, rr, attrs, body) => {
      let val = '';
      if (body) {
        const vm = body.match(/<v>([\s\S]*?)<\/v>/);
        if (vm) {
          val = vm[1];
          if (/t="s"/.test(attrs)) val = sst[Number(val)] || '';
        } else {
          const im = body.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/);
          if (im) val = im[1];
        }
      }
      cells[col] = xmlUnescape(val).trim();
      return mm;
    });
    rows.push({ r: Number(r), cells });
    return m;
  });
  const headerRow = rows[0].cells;
  const colOf = {};
  Object.keys(headerRow).forEach(c => { colOf[headerRow[c]] = c; });
  const data = rows.slice(1).filter(x => x.cells[colOf['정수장명']]).map(x => {
    const o = {};
    Object.keys(colOf).forEach(h => { o[h] = x.cells[colOf[h]] || ''; });
    return o;
  });
  return data;
}

/* ---------- 항목명 정규화 ---------- */
const COL_ALIAS = {
  '수소이온농도': 'pH',
  '대장균_분원성대장균군': '분원성대장균군',
  '1_2-디브로모-3-클로로프로판': '1,2-디브로모-3-클로로프로판',
  '1_1_1-트리클로로에탄': '1,1,1-트리클로로에탄',
  '1_1-디클로로에틸렌': '1,1-디클로로에틸렌',
  '1_4-다이옥산': '1,4-다이옥산'
};
/* CSV 시설명 → xlsx 정수장명 (같은 정수장으로 매칭) */
const NAME_ALIAS = {
  '구미(생활)': '구미',
  '시흥(생활)': '시흥',
  '아산(생활)': '아산',
  '청주(생활)': '청주',
  '블루밸리정수장': '블루베리'
};
/* 급수지역 토큰 보정 — '증'은 원문이 잘린 '증평' */
const REGION_FIX = { '증': '증평' };
/* 시·도(광역) 약칭 — 시·군 이름이 아니므로 건너뜀 */
const PROVINCE = new Set(['서울', '부산', '대구', '인천', '광주', '대전', '울산', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']);
const REGION_DROP = new Set(['한수원']);

/* 급수지역 토큰 정리: 괄호 내용 제거, '증'→'증평', 시·군·구 접미사 제거 */
function cleanRegionToken(t) {
  let s = String(t || '').replace(/\([^)]*\)?/g, '').trim();
  s = REGION_FIX[s] || s;
  return s;
}
/* 주소 문자열에서 시·군 이름 추출: "충청남도 공주시 월송동" → "공주", "세종특별자치시 한솔동" → "세종", "전북 군산시 내흥동" → "군산" */
function regionFromAddress(addr) {
  const s = String(addr || '').replace(/\(.*?\)/g, ' ').trim();
  if (!s) return '';
  const parts = s.split(/[\s,]+/).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const t = parts[i];
    if (/특별자치시$/.test(t)) return t.replace(/특별자치시$/, '') || t;      // 세종특별자치시 → 세종
    if (/통합특별시$/.test(t)) continue;                                       // 전남광주통합특별시
    if (/(특별자치도|특별시|광역시|도)$/.test(t)) continue;                    // 시·도(광역) 토큰은 건너뜀
    if (PROVINCE.has(t.replace(/(특별자치도|특별시|광역시|도)$/, ''))) continue; // 전북·경북 같은 약칭도 건너뜀
    if (/(시|군|구)$/.test(t)) return t.replace(/(시|군|구)$/, '');
    return t.replace(/(시|군|구)$/, ''); // 접미사가 없으면 첫 토큰을 그대로 사용
  }
  return '';
}
function splitAreaList(text) {
  const out = [];
  const cleaned = String(text || '').replace(/\([^)]*\)?/g, '');
  cleaned.split(/[,\/]/).forEach(t => {
    let s = cleanRegionToken(t);
    if (!s || REGION_DROP.has(s)) return;
    if (/^[가-힣]+(시|군|구)$/.test(s)) s = s.replace(/(시|군|구)$/, '');
    if (!s || PROVINCE.has(s) || REGION_DROP.has(s)) return;
    if (out.indexOf(s) === -1) out.push(s);
  });
  return out;
}

/* ---------- 데이터 생성 ---------- */
function main() {
  const prev = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
  const mainDefs = prev.mainDefs, extraDefs = prev.extraDefs;
  const defs = mainDefs.concat(extraDefs);
  const defKeys = defs.map(d => d.k);

  const csv = readCsv(CSV_FILE);
  const xlsx = readXlsx(XLSX_FILE);

  // CSV → 정수장명 기준 맵
  const csvByName = {};
  csv.rows.forEach(r => {
    const raw = r['시설명'];
    const name = NAME_ALIAS[raw] || raw;
    if (csvByName[name]) throw new Error('CSV 시설명 중복: ' + name);
    csvByName[name] = r;
  });
  // CSV 항목 → 정규화 항목명
  const csvColOf = {};
  csv.header.slice(7).forEach(h => { csvColOf[COL_ALIAS[h] || h] = h; });
  const missingCols = defKeys.filter(k => !csvColOf[k]);
  if (missingCols.length) throw new Error('CSV에 없는 항목: ' + missingCols.join(', '));

  const rows = [];
  const report = [];
  const xlsxNames = new Set(xlsx.map(x => x['정수장명']));
  Object.keys(csvByName).forEach(n => { if (!xlsxNames.has(n)) throw new Error('xlsx에 없는 CSV 정수장: ' + n); });

  xlsx.forEach(x => {
    const name = x['정수장명'];
    const cr = csvByName[name] || null;
    const hasData = !!cr;
    const v = {};
    if (cr) defKeys.forEach(k => { v[k] = cr[csvColOf[k]] || ''; });

    const zArea = splitAreaList(x['급수지역(원문)']);
    let area = zArea, areaSrc = 'Z열';
    if (!area.length) {
      const r1 = regionFromAddress(cr ? cr['소재지'] : '');
      if (r1) { area = [r1]; areaSrc = '소재지'; }
    }
    if (!area.length) {
      const r2 = regionFromAddress(x['소재지']);
      if (r2) { area = [r2]; areaSrc = '소재지(xlsx)'; }
    }
    if (!area.length) {
      const vw = splitAreaList((x['공급_시'] || '') + ',' + (x['공급_군'] || '')).filter(t => /[가-힣]/.test(t) && !/^\d+(\.\d+)?$/.test(t));
      if (vw.length) { area = vw; areaSrc = '공급_시·군'; }
    }
    if (!area.length) {
      const r3 = regionFromAddress(String(x['취수장_위치'] || '').split('/')[0]);
      if (r3) { area = [r3]; areaSrc = '취수장 위치'; }
    }

    const addr = (cr && cr['소재지']) || x['소재지'] || '';
    const src = (cr && cr['수원']) || x['취수장_수원'] || '';
    const capRaw = (cr && cr['시설용량']) || '';
    const cap = capRaw ? Number(capRaw) : (x['시설용량(천㎥/일)'] ? Math.round(Number(x['시설용량(천㎥/일)']) * 1000) : null);
    const date = (cr && cr['채수일자']) || '';

    rows.push({
      id: name, name: name, addr: addr, area: area.join(','), areaSrc: areaSrc,
      src: src, cap: cap, date: date, hasData: hasData, v: v
    });
    report.push([name, hasData ? '수치있음' : '자료없음', area.join(',') || '(없음)', areaSrc, addr || '(소재지 없음)', src || '', cap == null ? '' : cap, date || '-'].join(' | '));
  });

  const out = {
    month: '2025-12',
    source: 'kwater-water-quality-2025_rev1.csv(수질 수치) + 11111111.xlsx(정수장·급수지역)',
    mainDefs: mainDefs,
    extraDefs: extraDefs,
    rows: rows
  };
  fs.writeFileSync(OUT_FILE, JSON.stringify(out), 'utf8');

  const summary = [
    '정수장 ' + rows.length + '곳 (수치 있음 ' + rows.filter(r => r.hasData).length + ', 자료 없음 ' + rows.filter(r => !r.hasData).length + ')',
    '',
    report.join('\n')
  ].join('\n');
  if (process.argv[2]) fs.writeFileSync(process.argv[2], summary, 'utf8');
  console.log('data/plants.json 생성 완료 — ' + rows.length + '곳 (수치 ' + rows.filter(r => r.hasData).length + ' / 자료없음 ' + rows.filter(r => !r.hasData).length + ')');
}

main();
