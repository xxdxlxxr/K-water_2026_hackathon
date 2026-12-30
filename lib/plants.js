// 정수장 법정수질검사 데이터 로더 — data/plants.json 을 읽어 캐시한다.
'use strict';
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'plants.json');
let cache = null;

function loadPlants() {
  if (cache) return cache;
  cache = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  return cache;
}

module.exports = { loadPlants, DATA_FILE };
