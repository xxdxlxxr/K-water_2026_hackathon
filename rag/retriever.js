// 우리집 수질 도우미 RAG 검색기 — 외부 패키지 없이 BM25 + 한글 2-gram + 도메인 동의어 확장
// 사용: const rag = require('./rag/retriever'); rag.retrieve('녹물이 나와요')
'use strict';
const fs = require('fs');
const path = require('path');

const KB_FILE = path.join(__dirname, 'kb.jsonl');
const SRC_FILE = path.join(__dirname, 'sources.json');

const K1 = 1.2;
const B = 0.75;
const TOP_K = 4;
const MAX_CHARS = 1400;
const MIN_SCORE = Number(process.env.RAG_MIN_SCORE || 4.0);   // 절대 컷오프
const MIN_REL = 0.42;                                         // 최고 점수 대비 상대 컷오프

const STOP_WORDS = new Set([
  '뭐예요', '뭐에요', '뭔가요', '뭐죠', '무엇', '어떻게', '어떡해', '알려줘', '알려주세요', '궁금해요', '궁금한데',
  '있나요', '있어요', '없나요', '해요', '하나요', '인가요', '이에요', '예요', '그리고', '그럼', '근데', '그런데',
  '대한', '대해', '관한', '관해', '우리', '우리집', '집', '이거', '그거', '저거', '좀', '좀요', 'please', 'the',
  '때', '경우', '건가요', '것같아요', '같아요', '하면', '되나요', '되요', '돼요', '인지', '어느', '무슨', '어떤'
]);

// 질의 표현 → 추가 검색어(가중치 0.6)
const SYNONYMS = [
  { t: ['쇠맛', '쇠냄새', '쇠 냄새', '녹물', '적수', '붉은물', '갈색물', '누런물'], a: ['철', '망간', '부식', '배관'] },
  { t: ['흙냄새', '흙맛', '곰팡이냄새', '곰팡이맛', '곰팡이', '비린내', '녹조'], a: ['지오스민', '2mib', '조류', '냄새'] },
  { t: ['소독약', '염소', '염소냄새', '염소맛', '표백'], a: ['잔류염소', '소독', '받아두기'] },
  { t: ['흘려', '버려', '첫물', '아침'], a: ['첫물', '흘려보내기'] },
  { t: ['끓여', '끓인', '끓이기', '삶아', '끓는'], a: ['끓이기', '3분', '보관'] },
  { t: ['무료', '검사', '수질검사', '방문', '검사받'], a: ['안심확인제', '아리수', '품질확인제'] },
  { t: ['정수기', '필터', '활성탄'], a: ['정수기', '필터', '교체'] },
  { t: ['흐려', '뿌옇', '하얀', '흰색', '하얗'], a: ['탁도', '기포'] },
  { t: ['정수장', '정수센터'], a: ['정수장', '위치', '주소'] },
  { t: ['별점', '점수'], a: ['별점', '기준초과'] },
  { t: ['가상', '실제', '진짜', '시연', '수도꼭지'], a: ['법정수질검사', '정수장', '수도꼭지'] },
  { t: ['배탈', '설사', '복통', '아파', '아픔'], a: ['배탈', '의료'] },
  { t: ['기름', '화학', '하수', '약품', '이상한냄새'], a: ['기름', '화학', '신고'] },
  { t: ['단수', '복구'], a: ['단수', '녹물'] },
  { t: ['변색', '샤워기'], a: ['필터', '변색', '망간'] }
];

// 질문 의도에 따른 근거 청크 부스트
const INTENT_BOOSTS = [
  { has: ['마셔', '먹어', '음용', '안전', '괜찮'], ids: ['faq-001', 'kb-001'], add: 1.0 },
  { has: ['설문'], all: ['다시'], ids: ['faq-014'], add: 2.0 },
  { has: ['별점', '점수'], ids: ['faq-012'], add: 1.0 },
  { has: ['가상', '실제', '진짜', '시연', '법정수질검사'], ids: ['faq-013', 'svc-003'], add: 1.0 },
  { has: ['정수장'], ids: ['faq-010'], add: 0.8 },
  { has: ['무료'], all: ['검사'], ids: ['kb-022', 'faq-009'], add: 0.8 },
  { has: ['정수기'], ids: ['faq-008', 'kb-026'], add: 0.5 },
  { has: ['배탈', '설사', '복통'], ids: ['faq-017'], add: 1.5 },
  { has: ['기름', '화학', '하수'], ids: ['faq-016'], add: 1.5 },
  { has: ['화면', '표기'], all: ['기준'], ids: ['faq-015'], add: 1.0 },
  { has: ['냄새'], all: ['원인'], ids: ['kb-013', 'kb-015', 'faq-003'], add: 2.0 }
];

const TRUST_WEIGHT = { high: 1.0, 'medium-high': 0.95, medium: 0.9 };

function normalize(text) {
  return String(text || '').toLowerCase().normalize('NFC')
    .replace(/(\d)\.(?=\d)/g, '$1')        // 소수점 제거(0.05 → 005): 질의·문서 동일 변환
    .replace(/[^가-힣a-z0-9]+/g, ' ')
    .trim();
}

const SINGLE_STOP = new Set(['이', '가', '은', '는', '을', '를', '에', '의', '도', '와', '과', '랑', '로', '만', '및', '더', '못', '안', '잘', '좀', '뭐', '왜', '어', '음', '응', '한', '할', '된', '될', '수', '것', '게', '대', '집', '물', '맛', '냄', '때', '등', '값', '개', '원', '점', '분', '터', '중', '내', '전', '후']);
// 질문 어미(인가요·되나요·해요 등)는 2-gram을 만들어도 항상 제목과 겹쳐 오탐이 나므로 제외
const ENDING_RE = /(인가요|가요|나요|예요|에요|어요|아요|잖아요|되나요|하나요|을까요|할까요|인지|는지|은지|는데|니까|지만|면서|하면|해서|해야|돼요|되요|이고|이에요|입니다|있어요|있나요|없어요|없나요|같아요|래요)$/;

function tokenize(text) {
  const out = [];
  const words = normalize(text).split(/\s+/).filter(Boolean);
  const pushWord = (w) => {
    if (w.length === 1) {
      if (/^[가-힣]$/.test(w) && !SINGLE_STOP.has(w)) out.push({ t: w, w: 1 });
      return;
    }
    if (!STOP_WORDS.has(w)) out.push({ t: w, w: 1 });
    if (/^[가-힣]+$/.test(w)) {
      for (let i = 0; i < w.length - 1; i++) out.push({ t: w.slice(i, i + 2), w: 0.5 });
    } else if (/^[a-z0-9]+$/.test(w) && w.length >= 3) {
      for (let i = 0; i < w.length - 1; i++) out.push({ t: w.slice(i, i + 2), w: 0.5 });
    }
  };
  for (const w of words) {
    // 한 글자 한글 토큰(철 등)도 의미 있으면 유지
    if (w.length === 1) { pushWord(w); continue; }
    // 질문 어미(인가요·되나요·해요 등)는 2-gram을 만들어도 제목과 겹쳐 오탐이 나므로 제외
    if (ENDING_RE.test(w)) continue;
    // 조사 제거형이 있으면 조사형 대신 어간만 사용(잔류염소가 → 잔류염소, 녹물이 → 녹물). 탁도·수도 같은 단어는 예외
    const stem = stripParticle(w);
    pushWord(stem !== w && stem.length >= 1 ? stem : w);
  }
  return out;
}

const PARTICLES2 = ['에서', '으로', '까지', '부터', '에게', '보다', '처럼', '이라', '라는', '이란', '하고', '이나', '이랑'];
const PARTICLES1 = ['이', '가', '은', '는', '을', '를', '에', '의', '도', '와', '과', '랑', '로', '만'];
const NO_STEM = new Set(['탁도', '경도', '색도', '농도', '온도', '제도', '정도', '속도', '밀도', '산도', '년도', '용도', '강도', '빈도', '각도', '고도', '수도', '포도', '유도', '태도']);

function stripParticle(w) {
  if (NO_STEM.has(w)) return w;
  for (const p of PARTICLES2) if (w.length >= p.length + 1 && w.endsWith(p)) return w.slice(0, -p.length);
  for (const p of PARTICLES1) if (w.length >= 2 && w.endsWith(p)) return w.slice(0, -p.length);
  return w;
}

function readJsonl(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l));
}

let INDEX = null;

function loadIndex(force) {
  if (INDEX && !force) return INDEX;
  const kb = readJsonl(KB_FILE);
  const sources = JSON.parse(fs.readFileSync(SRC_FILE, 'utf8')).sources;
  const srcById = new Map(sources.map(s => [s.id, s]));

  const df = new Map();
  const docs = kb.map(c => {
    const tf = new Map();
    const addTokens = (tokens, fieldWeight) => {
      for (const tk of tokens) tf.set(tk.t, (tf.get(tk.t) || 0) + tk.w * fieldWeight);
    };
    addTokens(tokenize(c.title || ''), 2);
    addTokens(tokenize((c.keywords || []).join(' ')), 2);
    addTokens(tokenize(c.text || ''), 1);

    let dl = 0;
    for (const v of tf.values()) dl += v;
    for (const k of tf.keys()) df.set(k, (df.get(k) || 0) + 1);

    return {
      id: c.id, cat: c.cat, title: c.title, text: c.text, trust: c.trust || 'high',
      applies: c.applies || '전국', updated: c.updated || '',
      keywords: (c.keywords || []).map(k => normalize(k)),
      keywordsRaw: c.keywords || [],
      keywordsNorm: normalize((c.keywords || []).join(' ')).replace(/\s+/g, ''),
      titleNorm: normalize(c.title || '').replace(/\s+/g, ''),
      sources: (c.sources || []).map(id => srcById.get(id)).filter(Boolean)
        .map(s => ({ id: s.id, org: s.org, name: s.name, url: s.url })),
      tf, dl
    };
  });
  const avgdl = docs.reduce((a, d) => a + d.dl, 0) / Math.max(1, docs.length);
  const idf = t => Math.log(1 + (docs.length - (df.get(t) || 0) + 0.5) / ((df.get(t) || 0) + 0.5));
  INDEX = { docs, df, idf, avgdl, byId: new Map(docs.map(d => [d.id, d])) };
  return INDEX;
}

function buildQuery(query) {
  const idx = loadIndex();
  const qTokens = new Map();      // token → weight
  const add = (t, w) => { if (w > (qTokens.get(t) || 0)) qTokens.set(t, w); };
  const base = tokenize(query || '');
  for (const tk of base) add(tk.t, tk.w);

  const plain = normalize(query || '').replace(/\s+/g, '');
  for (const syn of SYNONYMS) {
    if (syn.t.some(tr => plain.includes(normalize(tr).replace(/\s+/g, '')))) {
      for (const exp of syn.a) {
        for (const tk of tokenize(exp)) add(tk.t, tk.w * 0.6);
      }
    }
  }

  // 키워드 정확 일치·제목 매칭용 원 질의 토큰
  const wordTokens = [...new Set(base.filter(t => t.w === 1).map(t => t.t))];
  const bigrams = [...new Set(base.filter(t => t.w === 0.5).map(t => t.t))];
  const plainQuery = plain;

  // 의도 부스트 계산
  const boost = new Map();
  for (const rule of INTENT_BOOSTS) {
    const okHas = rule.has.some(h => plainQuery.includes(normalize(h).replace(/\s+/g, '')));
    const okAll = !rule.all || rule.all.every(h => plainQuery.includes(normalize(h).replace(/\s+/g, '')));
    if (okHas && okAll) {
      for (const id of rule.ids) boost.set(id, Math.max(boost.get(id) || 0, rule.add));
    }
  }
  return { qTokens, wordTokens, bigrams, plainQuery, boost, idx };
}

function retrieve(query, opts) {
  opts = opts || {};
  const topK = opts.topK || TOP_K;
  const maxChars = opts.maxChars || MAX_CHARS;
  const idx = loadIndex();
  const q = buildQuery(query);
  if (!q.qTokens.size) return [];

  const scored = [];
  for (const d of idx.docs) {
    // 관련성 게이트: 질의 단어가 문서에 있거나, 질의 2-gram이 제목·키워드에 있어야 후보
    const wordHit = q.wordTokens.some(wt => d.tf.has(wt));
    const titleKwHit = q.bigrams.some(bg => d.titleNorm.includes(bg) || d.keywordsNorm.includes(bg));
    if (!wordHit && !titleKwHit) continue;

    let score = 0;
    for (const [t, w] of q.qTokens) {
      const tf = d.tf.get(t);
      if (!tf) continue;
      const idf = idx.idf(t);
      score += w * idf * (tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * d.dl) / idx.avgdl));
    }
    if (score <= 0) continue;

    // 키워드 일치 보너스(정확 1점, 부분 포함 0.5점)
    if (q.wordTokens.length) {
      let hits = 0;
      for (const wt of q.wordTokens) {
        if (d.keywords.includes(wt)) hits += 1;
        else if (wt.length >= 2 && d.keywords.some(k => k.length >= 2 && (k.includes(wt) || wt.includes(k)))) hits += 0.5;
      }
      score += 2.0 * (hits / q.wordTokens.length);
    }
    // 제목 2-gram 포함 비율 보너스
    if (q.bigrams.length && d.titleNorm) {
      let hits = 0;
      for (const bg of q.bigrams) if (d.titleNorm.includes(bg)) hits++;
      score += 1.5 * (hits / q.bigrams.length);
    }
    score *= TRUST_WEIGHT[d.trust] || 1.0;
    if (q.boost.has(d.id)) score += q.boost.get(d.id);

    scored.push({ doc: d, score });
  }

  scored.sort((a, b) => b.score - a.score);
  if (!scored.length) return [];
  const topScore = scored[0].score;
  if (topScore < MIN_SCORE) return [];

  const out = [];
  let chars = 0;
  for (const s of scored) {
    if (out.length >= topK) break;
    if (s.score < MIN_SCORE) break;
    if (s.score < topScore * MIN_REL) break;
    if (out.length && chars + s.doc.text.length > maxChars) continue;
    out.push({
      id: s.doc.id, cat: s.doc.cat, title: s.doc.title, text: s.doc.text,
      updated: s.doc.updated, applies: s.doc.applies,
      sources: s.doc.sources,
      score: Math.round(s.score * 100) / 100
    });
    chars += s.doc.text.length;
  }
  return out;
}

module.exports = { retrieve, loadIndex, tokenize, normalize, _config: { TOP_K, MIN_SCORE, MIN_REL, MAX_CHARS } };
