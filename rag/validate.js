// rag 검증: JSON/JSONL 파싱, 필드 누락, 출처 ID 참조 확인
const fs = require('fs');
const path = require('path');
const dir = __dirname;

function readJsonl(file) {
  return fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/).filter(Boolean).map((line, i) => {
    try { return JSON.parse(line); } catch (e) { throw new Error(file + ' line ' + (i + 1) + ': ' + e.message); }
  });
}

const sources = JSON.parse(fs.readFileSync(path.join(dir, 'sources.json'), 'utf8')).sources;
const srcIds = new Set(sources.map(s => s.id));
const kb = readJsonl('kb.jsonl');
const evalQ = readJsonl('eval_questions.jsonl');

const kbIds = new Set();
const problems = [];
for (const c of kb) {
  if (kbIds.has(c.id)) problems.push('duplicate kb id ' + c.id);
  kbIds.add(c.id);
  for (const f of ['id', 'cat', 'title', 'text', 'keywords', 'sources', 'trust', 'updated', 'applies']) {
    if (c[f] === undefined) problems.push(c.id + ' missing field ' + f);
  }
  for (const s of (c.sources || [])) if (!srcIds.has(s)) problems.push(c.id + ' unknown source ' + s);
  if (c.text.length < 60) problems.push(c.id + ' text too short');
  if (c.text.length > 700) problems.push(c.id + ' text too long (' + c.text.length + ')');
}
for (const q of evalQ) {
  for (const e of q.expected) if (!kbIds.has(e)) problems.push(q.id + ' expected unknown chunk ' + e);
  for (const f of ['id', 'question', 'expected', 'must_include', 'type']) {
    if (q[f] === undefined) problems.push(q.id + ' missing field ' + f);
  }
}
const byCat = {};
for (const c of kb) byCat[c.cat] = (byCat[c.cat] || 0) + 1;
console.log('sources:', sources.length, '| kb chunks:', kb.length, '| eval questions:', evalQ.length);
console.log('by category:', JSON.stringify(byCat));
const maxLen = Math.max(...kb.map(c => c.text.length));
console.log('avg text len:', Math.round(kb.reduce((a, c) => a + c.text.length, 0) / kb.length), '| max:', maxLen);
if (problems.length) { console.log('PROBLEMS:\n' + problems.join('\n')); process.exit(1); }
console.log('RAG DATA OK');
