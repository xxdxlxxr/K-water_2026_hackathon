// 정수장 법정수질검사 데이터 로더 — data/plants.json 과 항목별 쉬운 설명(data/item-info.json)을 읽어 캐시한다.
'use strict';
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'plants.json');
const INFO_FILE = path.join(__dirname, '..', 'data', 'item-info.json');
let cache = null;

function loadPlants() {
  if (cache) return cache;
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  let itemInfo = {};
  try { itemInfo = JSON.parse(fs.readFileSync(INFO_FILE, 'utf8')); } catch (e) { itemInfo = {}; }
  cache = Object.assign({}, data, { itemInfo: itemInfo });
  return cache;
}

module.exports = { loadPlants, DATA_FILE, INFO_FILE };
