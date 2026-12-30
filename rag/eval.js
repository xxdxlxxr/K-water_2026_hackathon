// RAG 검색 평가 (외부 비용 없음): rag/eval_questions.jsonl로 Recall@4 · MRR · 무응답 0-hit 확인
// 실행: node rag/eval.js
'use strict';
const fs = require('fs');
const path = require('path');
const rag = require('./retriever.js');

const evalQ = fs.readFileSync(path.join(__dirname, 'eval_questions.jsonl'), 'utf8')
  .split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l));

let recallHits = 0, mrrSum = 0, total = 0, unansOk = 0, unansTotal = 0;
const lines = [];

for (const q of evalQ) {
  const top = rag.retrieve(q.question, { topK: 8 });
  const ids = top.map(t => t.id);
  if (q.expected.length === 0) {
    unansTotal++;
    const ok = top.length === 0;
    if (ok) unansOk++;
    lines.push([q.id, 'UNANS', ok ? 'OK(0 hits)' : 'FAIL', ids.join(',')].join(' | '));
    continue;
  }
  total++;
  const top4 = ids.slice(0, 4);
  const hit = q.expected.some(e => top4.includes(e));
  if (hit) recallHits++;
  let rank = 0;
  for (let i = 0; i < ids.length; i++) if (q.expected.includes(ids[i])) { rank = i + 1; break; }
  if (rank) mrrSum += 1 / rank;
  lines.push([q.id, hit ? 'PASS' : 'FAIL', 'rank=' + rank, 'exp=' + q.expected.join(','),
    'got=' + top.slice(0, 5).map(t => t.id + '(' + t.score + ')').join(' ') + (top.length > 5 ? ' +' + (top.length - 5) : '')].join(' | '));
}

const recall = total ? recallHits / total : 0;
const mrr = total ? mrrSum / total : 0;
lines.push('');
lines.push('Recall@4 = ' + recallHits + '/' + total + ' = ' + (recall * 100).toFixed(1) + '%' +
  ' | MRR = ' + mrr.toFixed(3) + ' | unanswerable 0-hit = ' + unansOk + '/' + unansTotal);
console.log(lines.join('\n'));
