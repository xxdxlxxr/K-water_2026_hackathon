(function(){
  'use strict';

  /* ---------------- 정수장 법정수질검사 결과 (실제 자료) ----------------
     출처: kwater-water-quality-2025_rev1.csv(수질 수치, 2025년 12월 검사) + 11111111.xlsx(정수장 목록·급수지역)
     - 한국수자원공사가 운영하는 정수장 44곳 = 정수장 목록(xlsx D열). 이 중 39곳이 2025년 법정수질검사 수치가 있고,
       수치가 없는 5곳(군산·해평·온산·대불·파주)은 hasData=false → 화면에 '자료 없음'으로 표시합니다.
     - rows[].area = 급수지역(급수지역 Z열 → 없으면 소재지 시·군 → 없으면 공급_시·군 → 취수장 위치). 주소→정수장 매칭에 사용.
     - 기준: 환경부 「먹는물 수질기준」(수돗물). 기준을 벗어난 항목이 없으면 '적합'입니다. */
  let PD = window.__PLANT_DATA__ || { month: '', rows: [], mainDefs: [], extraDefs: [] };
  let PLANT_MONTH = PD.month;   // 최신 검사 연월
  let PLANT_ROWS = PD.rows;     // 한국수자원공사(K-water) 정수장 44곳 · 2025년 12월 법정수질검사 결과(39곳) + 자료 없음(5곳)
  let MAIN_DEFS = PD.mainDefs;  // 대시보드에 표시하는 5개 항목 (lo=하한, hi=상한)
  let EXTRA_DEFS = PD.extraDefs; // '다른 검사 항목 보기'에 표시하는 항목
  let ITEM_INFO = PD.itemInfo || {}; // 항목별 쉬운 설명 (data/item-info.json → { what, sense, health })

  function plantTitle(raw){
    return /정수장$/.test(raw) ? raw.replace(/정수장$/, ' 정수장') : raw + ' 정수장';
  }
  function isBlank(v){
    return v === '' || v === null || v === undefined;
  }
  function statOf(v, def){
    if (isBlank(v)) return 'na';   // 검사 결과가 비어 있는 항목
    if (def.text) return (v === '적합' || v === '불검출') ? 'ok' : 'bad';
    let x = Number(v);
    if (def.lo !== null && def.lo !== undefined && x < def.lo) return 'bad';
    if (x > def.hi) return 'bad';
    return 'ok';
  }
  // 막대 채움 비율(%) — 상한만 있으면 0~기준, 범위 기준이면 하한~상한 구간에서의 위치
  function barPct(x, lo, hi){
    let p = (lo === null) ? (x / hi) * 100 : ((x - lo) / (hi - lo)) * 100;
    return Math.max(0, Math.min(100, Math.round(p)));
  }
  function fmtCap(n){
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function capText(p){
    return (p && p.cap !== null && p.cap !== undefined && p.cap !== '') ? fmtCap(p.cap) + '㎥/일' : '시설용량 정보 없음';
  }
  function buildDistricts(){
    let out = {};
    PLANT_ROWS.forEach(function(p){
      let hasData = p.hasData !== false;
      let make = function(def, withPct){
        let raw = hasData ? p.v[def.k] : '';
        let st = hasData ? statOf(raw, def) : 'na';
        let v = isBlank(raw) ? '–' : raw;
        let o = { k: def.k, v: v, u: def.u, std: def.std, st: st, info: ITEM_INFO[def.k] || null };
        if (withPct){
          o.pct = st === 'na' ? 0 : (def.text ? (st === 'bad' ? 100 : 0) : barPct(Number(raw), def.lo, def.hi));
          o.note = st === 'na' ? '자료 없음' : (st === 'bad' ? ((def.lo !== null && Number(raw) < def.lo) ? '기준 미달' : '기준 초과') : '적합');
        }
        return o;
      };
      let items = hasData ? MAIN_DEFS.map(function(def){ return make(def, true); }) : [];
      let more = hasData ? EXTRA_DEFS.map(function(def){ return make(def, false); }) : [];
      let bad = items.concat(more).filter(function(it){ return it.st === 'bad'; }).map(function(it){ return it.k; });
      let title = plantTitle(p.name);
      out[p.id] = {
        id: p.id, name: title, rawName: p.name, hasData: hasData,
        plant: { name: title, addr: p.addr, area: p.area || '', areaSrc: p.areaSrc || '', src: p.src, cap: p.cap, date: p.date, month: PLANT_MONTH, hasData: hasData },
        verdict: !hasData
          ? { level: 'nodata', text: '자료 없음 — 2025년 법정수질검사 결과가 없어요' }
          : (bad.length
              ? { level: 'warn', text: '주의 — 기준을 벗어난 항목 있음 (' + bad.join('·') + ')' }
              : { level: 'ok', text: '음용 가능 — 모든 항목 기준 내' }),
        items: items, more: more, bad: bad
      };
    });
    return out;
  }
  let DISTRICTS = buildDistricts();
  let PLANT_IDS = Object.keys(DISTRICTS);
  let PLANT_TOTAL = PLANT_IDS.length;
  // 대시보드 '동네 선택' 목록은 정수장 이름 가나다순(오름차순)
  let PLANT_IDS_SORTED = PLANT_IDS.slice().sort(function(a, b){
    return DISTRICTS[a].rawName.localeCompare(DISTRICTS[b].rawName, 'ko');
  });

  /* ---------------- 주소 → 급수지역(시·군) → 정수장 매칭 ----------------
     data/plants.json 의 rows[].area(급수지역 목록)로 역인덱스를 만든다.
     예: '수원' → [성남, 수지] (두 정수장이 함께 공급), '공주' → [공주], '군산' → [군산(자료 없음)] */
  function splitRegions(area){
    return String(area || '').split(',').map(function(s){ return s.trim(); }).filter(Boolean);
  }
  let AREA_INDEX = {};
  PLANT_ROWS.forEach(function(p){
    splitRegions(p.area).forEach(function(r){
      if (!AREA_INDEX[r]) AREA_INDEX[r] = [];
      if (AREA_INDEX[r].indexOf(p.id) === -1) AREA_INDEX[r].push(p.id);
    });
  });
  // 시·도(광역) 약칭 — 시·군 이름이 아니므로 건너뜀
  let PROVINCE = { '서울': 1, '부산': 1, '대구': 1, '인천': 1, '광주': 1, '대전': 1, '울산': 1, '세종': 1, '경기': 1, '강원': 1, '충북': 1, '충남': 1, '전북': 1, '전남': 1, '경북': 1, '경남': 1, '제주': 1 };
  function stripRegionSuffix(t){ return String(t || '').replace(/(시|군|구)$/, ''); }
  /* 주소·지역 문자열에서 급수지역(시·군) 키 찾기: "충청남도 공주시 월송동" → "공주", "수원시" → "수원", "전북 군산시" → "군산" */
  function findRegionInQuery(q){
    let s = String(q || '').replace(/\(.*?\)/g, ' ').trim();
    if (!s) return '';
    let parts = s.split(/[\s,]+/).filter(Boolean);
    for (let i = 0; i < parts.length; i++){
      let t = parts[i];
      if (/특별자치시$/.test(t)){                       // 세종특별자치시 → 세종
        let sj = t.replace(/특별자치시$/, '');
        if (AREA_INDEX[sj]) return sj;
        continue;
      }
      if (/(통합특별시|특별자치도|특별시|광역시|도)$/.test(t)) continue; // 시·도(광역) 토큰은 건너뜀
      let base = t.replace(/(특별자치도|특별시|광역시|도)$/, '');
      if (PROVINCE[base]) continue;                      // 전북·경북 같은 약칭도 건너뜀
      if (AREA_INDEX[base]) return base;
      let k = stripRegionSuffix(t);
      if (AREA_INDEX[k]) return k;
    }
    return '';
  }
  /* 급수지역으로 못 찾으면 정수장 이름·소재지·급수지역 글자로 검색 (예: 석성, 평림) */
  function textMatches(q){
    let key = String(q || '').replace(/\s+/g, '');
    if (!key) return [];
    let res = [];
    PLANT_IDS.forEach(function(id){
      let d = DISTRICTS[id];
      let hay = (d.rawName + ' ' + d.name + ' ' + (d.plant.addr || '') + ' ' + d.plant.area).replace(/\s+/g, '');
      if (hay.indexOf(key) !== -1) res.push(id);
    });
    return res;
  }
  /* 주소·지역·정수장 이름 검색 → { region: '수원', ids: ['성남','수지'] } */
  function findPlants(q){
    let s = String(q || '').trim();
    if (!s) return { region: '', ids: [] };
    let region = findRegionInQuery(s);
    if (region) return { region: region, ids: AREA_INDEX[region].slice() };
    return { region: '', ids: textMatches(s) };
  }


  let TASTE = [
    { v: '쇠맛', f: ['철', '망간'] },
    { v: '흙맛', f: ['지오스민'] },
    { v: '곰팡이맛', f: ['2-MIB'] },
    { v: '염소맛', f: ['잔류염소'] },
    { v: '해당 없음', f: [] }
  ];
  let SMELL = [
    { v: '쇠 냄새', f: ['철', '망간'] },
    { v: '흙·곰팡이 냄새', f: ['지오스민', '2-MIB'] },
    { v: '염소 냄새', f: ['잔류염소'] },
    { v: '해당 없음', f: [] }
  ];
  let COLOR = [
    { v: '맑음', f: [] },
    { v: '누런색', f: ['철', '망간'] },
    { v: '붉은색·갈색', f: ['철', '망간'] },
    { v: '해당 없음', f: [] }
  ];

  /* ---------------- 설문 (10문항) ----------------
     문항 1은 현재 수질 만족 여부(예/아니오)입니다. 문항 1에서 '예'를 고르고 다음 문항 버튼을 누르면 나머지 문항 없이 바로 대시보드로 이동합니다.
     '아니오'를 고르면 2~10번 문항을 진행합니다.
     문항 2·4·8·10 복수 선택 · 3·5·6·7·9 단일 선택. 10문항 모두 필수입니다.
     '기타'가 있는 문항(2·4·8·9·10)은 '기타'를 고르면 의견 입력란(필수)이 펼쳐지고,
     선택을 해제하면 입력란을 숨기고 내용을 지웁니다.
     문항 4의 '불편 경험 없음'은 다른 항목과 함께 고를 수 없고, 고르면 문항 5는 '불편 경험 없음'으로 자동 처리됩니다. */
  let SV_Q4_NONE = '불편 경험 없음';
  let SV_ETC_TITLE = '기타 의견을 작성해 주세요.';
  let SV = [
    { id: 1, multi: false, etc: false, title: '현재 수질에 만족하십니까?',
      opts: ['예', '아니오'] },
    { id: 2, multi: true, etc: true, title: '평소 가정에서 수돗물을 어떤 용도로 사용하시나요?',
      opts: ['직접 음용', '정수기를 이용한 음용', '끓여서 음용', '음식 조리', '세면 및 샤워', '세탁 및 청소', '기타'] },
    { id: 3, multi: false, etc: false, title: '평소 수돗물을 직접 마시는 것에 대해 어떻게 생각하시나요?',
      opts: ['전혀 거부감 없이 마실 수 있다.', '대체로 마실 수 있다.', '보통이다.', '가급적 마시고 싶지 않다.', '절대 마시고 싶지 않다.'] },
    { id: 4, multi: true, etc: true, etcOpt: '기타 불편 사항', exclusive: SV_Q4_NONE,
      title: '수돗물 사용 중 불편을 경험한 적이 있습니까?',
      opts: ['녹물 또는 이물질 발생', '수돗물에서 이상한 냄새 발생', '수돗물의 색깔 또는 탁도 이상', '수돗물 맛의 이상', '수압 저하 또는 단수', '수도관 및 배관 관련 문제', '기타 불편 사항', '불편 경험 없음'] },
    { id: 5, multi: false, etc: false, note: '최근 6개월간의 경험을 기준으로 선택한다.', title: '수돗물 사용 중 불편을 경험한 빈도는 어느 정도인가요?',
      opts: ['주 3회 이상', '주 1~2회', '월 2~3회', '월 1회', '2~3개월에 1회', '6개월에 1회 이하', '불편 경험 없음'] },
    { id: 6, multi: false, etc: false, title: '현재 거주 지역의 수돗물 품질에 전반적으로 얼마나 만족하시나요?',
      opts: ['매우 만족한다.', '만족한다.', '보통이다.', '불만족한다.', '매우 불만족한다.'] },
    { id: 7, multi: false, etc: false, title: '현재 거주 지역에서 공급되는 수돗물이 안전하다고 신뢰하시나요?',
      opts: ['매우 신뢰한다.', '신뢰한다.', '보통이다.', '신뢰하지 않는다.', '전혀 신뢰하지 않는다.'] },
    { id: 8, multi: true, etc: true, title: '수돗물의 안전성과 품질을 확인하기 위해 가장 알고 싶은 정보는 무엇인가요?',
      opts: ['해당 지역 정수장의 수질 검사 결과', '잔류염소, 탁도 등 세부 수질 항목', '수질 검사 실시 시기 및 검사 기관', '정수장별 수질 관리 현황', '수질 이상 발생 및 조치 이력', '우리 지역의 수돗물 공급 및 관리 정보', '기타'] },
    { id: 9, multi: false, etc: true, title: '수돗물에 대한 신뢰도를 높이기 위해 K-water가 가장 우선적으로 개선해야 할 사항은 무엇이라고 생각하시나요?',
      opts: ['수질 검사 결과 및 관련 데이터의 투명한 공개', '수질 이상 발생 시 신속한 안내 및 대응', '노후 수도관 및 배관 관리 강화', '수돗물 관련 민원 처리 속도 개선', '민원 처리 과정 및 결과 공개', '수돗물 안전성에 대한 홍보 및 정보 제공', '기타'] },
    { id: 10, multi: true, etc: true, title: '수돗물 수질 정보를 확인할 때 가장 중요하게 생각하는 요소는 무엇인가요?',
      opts: ['최신 수질 검사 결과', '검사 항목별 기준치와 측정값 비교', '검사 결과의 업데이트 날짜', '검사 기관 및 검사 방법', '과거 수질 데이터와의 변화 추이', '수질 이상 발생 시 조치 내역', '기타'] }
  ];
  /* 문항 4에서 고른 불편 항목 → 원인 진단의 증상 칩·영향 인자 (측정 항목: 철·망간·탁도·지오스민·2-MIB·잔류염소) */
  let Q4_SYMPTOM = {
    '녹물 또는 이물질 발생': { cat: '이물질', val: '녹물·이물질 발생', f: ['철', '망간', '탁도'] },
    '수돗물에서 이상한 냄새 발생': { cat: '냄새', val: '이상한 냄새', f: ['지오스민', '2-MIB', '잔류염소'] },
    '수돗물의 색깔 또는 탁도 이상': { cat: '색깔', val: '색깔·탁도 이상', f: ['철', '망간', '탁도'] },
    '수돗물 맛의 이상': { cat: '맛', val: '맛의 이상', f: ['철', '망간', '지오스민', '2-MIB', '잔류염소'] },
    '수압 저하 또는 단수': { cat: '수압', val: '저하·단수', f: [] },
    '수도관 및 배관 관련 문제': { cat: '배관', val: '수도관·배관 문제', f: [] },
    '기타 불편 사항': { cat: '기타', val: '기타 불편 사항', f: [] }
  };
  function svQuestion(id){
    for (let i = 0; i < SV.length; i++) if (SV[i].id === id) return SV[i];
    return null;
  }
  function emptySurvey(){
    let sv = { etc: {} };
    SV.forEach(function(q){ sv['q' + q.id] = q.multi ? [] : ''; });
    return sv;
  }
  function svEtcOpt(q){ return q.etcOpt || '기타'; }
  function svEtcOn(q){
    let v = state.sv['q' + q.id];
    return q.multi ? (v || []).indexOf(svEtcOpt(q)) !== -1 : v === svEtcOpt(q);
  }
  // 저장(localStorage)·민원 전송용으로 검증된 형태로 정리
  function normalizeSurvey(raw){
    let out = emptySurvey();
    if (!raw || typeof raw !== 'object') return out;
    SV.forEach(function(q){
      let v = raw['q' + q.id];
      if (q.multi) out['q' + q.id] = Array.isArray(v) ? q.opts.filter(function(o){ return v.indexOf(o) !== -1; }) : [];
      else out['q' + q.id] = (typeof v === 'string' && q.opts.indexOf(v) !== -1) ? v : '';
      if (q.etc && raw.etc && typeof raw.etc === 'object' && typeof raw.etc[q.id] === 'string') out.etc[q.id] = raw.etc[q.id].slice(0, 500);
    });
    if (out.q4.indexOf(SV_Q4_NONE) !== -1) out.q5 = SV_Q4_NONE;
    return out;
  }
  function svSnapshot(){
    let out = {};
    SV.forEach(function(q){
      let v = state.sv['q' + q.id];
      out['q' + q.id] = q.multi ? (v || []).slice() : (v || '');
      if (q.etc) out.etc = out.etc || {};
      if (q.etc) out.etc[q.id] = String((state.sv.etc && state.sv.etc[q.id]) || '');
    });
    if (!out.etc) out.etc = {};
    return out;
  }

  /* ---------------- 상태 ---------------- */
  let state = {
    step: 0,             // 0 문자, 1 주소/지역, 2 설문, 3 대시보드
    district: null,      // 현재 대시보드에서 보는 동네
    myDistrict: null,    // 주소 선택·설문을 진행한 '내 동네'
    search: '',
    searchChecked: false,
    sv: emptySurvey(),   // 설문 응답(10문항) + 기타 의견(sv.etc)
    svQ: 1,              // 설문 현재 문항 번호(1~10) — 한 화면에 한 문항씩
    surveyError: null,
    diagnosis: null,
    geo: null,          // GPS '현 위치로 찾기' 결과 { ok, lat, lng, acc, region, ids, addr, display } 또는 { ok:false, msg, addr? }
    ddOpen: false       // 대시보드 동네 선택 드롭다운 열림 상태
  };

  let view = document.getElementById('view');

  /* ---------------- 유틸 ---------------- */
  function esc(s){
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function uniq(arr){
    let out = [];
    arr.forEach(function(x){ if (out.indexOf(x) === -1) out.push(x); });
    return out;
  }

  /* ---------------- 설문 결과 저장(localStorage) — 새로고침 후에도 '이어보기' 가능 ---------------- */
  let SURVEY_KEY = 'woorijip_survey_v2';
  function loadSavedSurvey(){
    try {
      let raw = window.localStorage && window.localStorage.getItem(SURVEY_KEY);
      if (!raw) return null;
      let s = JSON.parse(raw);
      if (!s || !s.districtId || !DISTRICTS[s.districtId]) return null;
      if (!s.sv || typeof s.sv !== 'object' || !s.savedAt) return null;
      return s;
    } catch (e) { return null; }
  }
  function saveSurvey(){
    try {
      let d = DISTRICTS[state.myDistrict];
      if (!d || !window.localStorage) return;
      window.localStorage.setItem(SURVEY_KEY, JSON.stringify({
        districtId: d.id,
        sv: svSnapshot(),
        savedAt: Date.now()
      }));
    } catch (e) { /* 저장 불가 환경(시크릿 모드 등)은 무시 */ }
  }
  function clearSavedSurvey(){
    try { if (window.localStorage) window.localStorage.removeItem(SURVEY_KEY); } catch (e) { /* ignore */ }
  }

  /* ---------------- 설문 응답 전송 대기열 ----------------
     설문 제출 시 응답을 바로 서버로 보내고, 네트워크 오류·응답 유실로 실패하면
     브라우저에 남겨 두었다가 다시 연결되었을 때(온라인·다음 방문·15초 간격) 자동으로 다시 보낸다.
     요청마다 clientId를 붙여 서버가 같은 응답을 두 번 저장하지 않도록 한다. */
  let SURVEY_QUEUE_KEY = 'woorijip_survey_queue_v1';
  let svQueueMem = null;
  let svQueueBusy = false;
  let svQueueTimer = 0;
  function newClientId(){
    try { if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID().replace(/-/g, ''); } catch (e) { /* ignore */ }
    return 'c' + Date.now().toString(36) + Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 12);
  }
  function loadSurveyQueue(){
    if (svQueueMem) return svQueueMem;
    let a = [];
    try {
      let raw = window.localStorage && window.localStorage.getItem(SURVEY_QUEUE_KEY);
      let p = raw ? JSON.parse(raw) : [];
      if (Array.isArray(p)) a = p.filter(function(x){ return x && x.clientId && x.payload; });
    } catch (e) { a = []; }
    svQueueMem = a;
    return svQueueMem;
  }
  function saveSurveyQueue(){
    try {
      if (!window.localStorage) return;
      if (svQueueMem && svQueueMem.length) window.localStorage.setItem(SURVEY_QUEUE_KEY, JSON.stringify(svQueueMem));
      else window.localStorage.removeItem(SURVEY_QUEUE_KEY);
    } catch (e) { /* 저장 불가 환경은 메모리 대기열로만 재시도 */ }
  }
  function flushSurveyQueue(){
    if (svQueueBusy || typeof window.fetch !== 'function') return;
    let q = loadSurveyQueue();
    if (!q.length) return;
    svQueueBusy = true;
    let item = q[0];
    let finish = function(ok){
      svQueueBusy = false;
      if (ok){
        svQueueMem = loadSurveyQueue().filter(function(x){ return x.clientId !== item.clientId; });
        saveSurveyQueue();
        if (svQueueMem.length){ setTimeout(flushSurveyQueue, 400); }
        else announce('설문 응답이 저장되었습니다.');
      } else if (!svQueueTimer){
        svQueueTimer = setTimeout(function(){ svQueueTimer = 0; flushSurveyQueue(); }, 15000);
      }
    };
    try {
      window.fetch('/api/surveys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item.payload) })
        .then(function(r){
          return r.json().catch(function(){ return {}; }).then(function(j){ return { ok: r.ok && j && j.ok === true, j: j }; });
        })
        .then(function(res){
          if (res.ok && res.j) state.surveySent = { id: res.j.id, at: res.j.at };
          finish(res.ok);
        })
        .catch(function(){ finish(false); });
    } catch (e) { finish(false); }
  }
  function resumeSurvey(){
    let s = loadSavedSurvey();
    if (!s){ render(); return; }
    let d = DISTRICTS[s.districtId];
    state.myDistrict = d.id;
    state.district = d.id;
    state.sv = normalizeSurvey(s.sv);
    state.diagnosis = diagnose(d, state.sv);
    state.surveyError = null;
    state.ddOpen = false;
    state.step = 3;
    chatLog = [];
    render();
    window.scrollTo(0, 0);
  }

  /* ---------------- 설문(문항 4 불편 경험) → 영향 인자 판단 ---------------- */
  function diagnose(d, sv){
    sv = sv || {};
    if (!d.hasData){
      return {
        cls: 'muted',
        title: '자료 없음',
        lines: ['이 정수장은 2025년 법정수질검사 결과가 없어 설문 응답과 대조할 측정값이 없습니다. 수치 기반 원인 진단을 할 수 없어요.']
      };
    }
    let q4 = Array.isArray(sv.q4) ? sv.q4 : [];
    let noExp = q4.indexOf(SV_Q4_NONE) !== -1;
    let picked = [], factors = [];
    q4.forEach(function(v){
      let m = Q4_SYMPTOM[v];
      if (!m) return;
      picked.push({ label: m.cat, value: m.val, f: m.f });
      m.f.forEach(function(f){ factors.push(f); });
    });
    factors = uniq(factors);

    if (picked.length === 0){
      return {
        cls: 'muted',
        title: noExp ? '설문상 불편 경험 없음' : '측정 항목과 연결되는 증상 없음',
        lines: [ noExp
          ? '수돗물 사용 중 불편 경험 없음으로 응답하셔서 측정값과 대조할 증상이 없습니다. 아래 수치와 판정은 측정값만 기준으로 한 결과입니다.'
          : '불편 경험으로 고르신 항목이 수압·배관·기타 등 수질 측정 항목(맛·냄새·색깔)과 직접 연결되지 않아 영향 인자를 좁히지 못했습니다. 아래 수치와 판정은 측정값만 기준으로 한 결과입니다.' ]
      };
    }
    if (factors.length === 0){
      return {
        cls: 'muted',
        title: '측정 항목과 연결되는 증상 없음',
        lines: ['불편 경험으로 고르신 항목이 수압·배관·기타 등 수질 측정 항목(맛·냄새·색깔)과 직접 연결되지 않아 영향 인자를 좁히지 못했습니다. 아래 수치와 판정은 측정값만 기준으로 한 결과입니다.'],
        symptoms: picked.map(function(p){ return { label: p.label, value: p.value }; })
      };
    }
    let matched = factors.filter(function(f){ return d.bad.indexOf(f) !== -1; });
    let unmatched = factors.filter(function(f){ return d.bad.indexOf(f) === -1; });
    let lines = [];
    let cls = matched.length ? '' : 'muted';
    let title = matched.length ? ('유력 영향 인자: ' + matched.join('·')) : '측정값에서 일치하는 초과 항목 없음';

    if (matched.length){
      lines.push('설문에서 고르신 불편 항목의 영향 인자 중 ' + matched.join('·') + '이(가) 이 정수장 측정값에서 기준을 넘었어요.');
    }
    if (unmatched.length){
      if (matched.length){
        lines.push(unmatched.join('·') + '은(는) 기준을 넘지 않았어요. 댁 내부 배관(노후 수도관)이나 일시적 요인도 함께 살펴보세요.');
      } else {
        lines.push('영향 인자가 이 정수장 법정검사 결과에서는 모두 기준 이내예요. 댁 내부 배관(노후 수도관)이나 일시적 요인일 수 있어요.');
      }
    }
    if (!matched.length && d.bad.length === 0){
      lines.push('이 정수장 측정값은 모든 항목이 기준 내예요.');
    }
    // 화면 시각화용 데이터: 고른 불편 항목(증상) → 영향 인자 → 측정값 비교
    let symptoms = picked.map(function(p){ return { label: p.label, value: p.value }; });
    return { cls: cls, title: title, lines: lines, symptoms: symptoms, factors: factors, matched: matched,
      foot: '(2025년 12월 법정수질검사 결과 기준 진단)' };
  }

  /* ---------------- 단계 표시 ---------------- */
  function stepsHtml(){
    let names = ['문자', '정수장 선택', '설문', '대시보드'];
    return '<div class="steps" aria-label="진행 단계">' + names.map(function(n, i){
      let cls = i < state.step ? 'done' : (i === state.step ? 'on' : '');
      return '<div class="st ' + cls + '"><span class="bar"></span><span>' + n + '</span></div>';
    }).join('') + '</div>';
  }

  /* ---------------- 국민 화면 ---------------- */
  function renderStep0(){
    let saved = loadSavedSurvey();
    let savedD = saved ? DISTRICTS[saved.districtId] : null;
    return stepsHtml() +
      '<div class="phone">' +
        '<div class="phone-top">문자 메시지 예시</div>' +
        '<div class="sms">' +
          '<div class="sms-from">한국수자원공사</div>' +
          '<p class="sms-msg"><b>“우리집에 오는 물, 믿고 먹을 수 있을까?”</b><br>우리 동네 수돗물 수질을 확인해 보세요.<br>1분 설문 후 우리 동네 수질을 보여드립니다.</p>' +
          '<button type="button" class="link-btn" data-act="open-link">물길 확인하기 →</button>' +
        '</div>' +
      '</div>' +
      (savedD ? '<div class="resume-card">' +
          '<div class="rc-txt"><b>이어서 볼 수 있어요</b><span>' + esc(savedD.name) + ' 설문 결과가 저장되어 있어요.</span></div>' +
          '<button type="button" class="btn ghost sm" data-act="resume-survey">이어보기</button>' +
        '</div>' : '') +
      '<p class="center mt12"><small>문자 메시지 예시입니다. 링크를 누르면 정수장 선택으로 이동합니다.</small></p>';
  }

  /* ---------------- GPS '현 위치로 찾기' ----------------
     GPS로 위도·경도를 받아 → 서버 /api/reverse-geocode 로 주소를 확인 → 주소 입력과 같은 방식(급수지역 매칭)으로 정수장을 찾는다. */
  function locateMe(btn){
    if (!navigator.geolocation){
      state.geo = { ok: false, msg: '이 브라우저에서는 위치 기능을 사용할 수 없어요.' };
      render();
      return;
    }
    if (btn){ btn.disabled = true; btn.textContent = '현재 위치 확인 중…'; }
    state.geo = null;
    navigator.geolocation.getCurrentPosition(function(pos){
      let lat = pos.coords.latitude, lng = pos.coords.longitude;
      let acc = Math.round(pos.coords.accuracy || 0);
      fetch('/api/reverse-geocode?lat=' + encodeURIComponent(lat) + '&lng=' + encodeURIComponent(lng))
        .then(function(res){
          return res.json().then(function(j){ return { ok: res.ok, j: j }; });
        })
        .then(function(r){
          let j = r.j || {};
          if (!r.ok || !j.ok){
            state.geo = { ok: false, msg: (j && j.error) || '현재 위치의 주소를 확인하지 못했어요. 주소나 지역 이름으로 검색해 주세요.' };
            render();
            return;
          }
          let addr = j.address || j.display || '';
          let found = findPlants(addr);
          if (!found.ids.length && j.display) found = findPlants(j.display);
          if (!found.ids.length){
            state.geo = { ok: false, addr: addr || j.display || '', msg: '현재 위치 주소(' + (addr || j.display || '알 수 없음') + ')에 물을 공급하는 정수장을 찾지 못했어요. 주소나 지역 이름으로 검색해 주세요.' };
          } else {
            state.geo = { ok: true, lat: lat, lng: lng, acc: acc, region: found.region, ids: found.ids, addr: addr || j.display || '', display: j.display || '' };
          }
          render();
        })
        .catch(function(){
          state.geo = { ok: false, msg: '현재 위치의 주소를 확인하지 못했어요(주소 확인 서버 연결 실패). 잠시 후 다시 시도하거나 주소로 검색해 주세요.' };
          render();
        });
    }, function(err){
      let msg = '위치 정보를 가져오지 못했어요. 잠시 후 다시 시도해 주세요.';
      if (err && err.code === 1) msg = '위치 권한이 거부됐어요. 브라우저 주소창의 위치 권한을 허용한 뒤 다시 눌러 주세요.';
      else if (err && err.code === 2) msg = '현재 위치를 확인할 수 없어요. 실내에서는 GPS 신호가 약할 수 있어요.';
      else if (err && err.code === 3) msg = '위치 확인 시간이 초과됐어요. 다시 시도해 주세요.';
      state.geo = { ok: false, msg: msg };
      render();
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }

  /* 검색 결과·GPS 결과에 보여 줄 정수장 후보 카드 목록 (급수지역 후보 1~2곳) */
  function candidateListHtml(ids, region){
    let html = '';
    if (ids.length >= 2){
      html += '<div class="cand-note" role="status"><b>‘' + esc(region || '이 지역') + '’에는 정수장 ' + ids.length + '곳이 함께 물을 공급해요.</b>' +
        '어느 정수장이 댁에 물을 보내는지 정확히 알 수 없어 후보 ' + ids.length + '곳을 모두 보여드려요. 하나를 골라 주세요.</div>';
    } else if (region){
      html += '<div class="cand-note" role="status"><b>‘' + esc(region) + '’에 물을 공급하는 정수장은 ' + ids.length + '곳이에요.</b></div>';
    }
    html += '<div class="result-list">';
    ids.forEach(function(id){
      let d = DISTRICTS[id];
      html += '<div class="result-item' + (d.hasData ? '' : ' nodata') + '">' +
        '<span class="ri-main"><b>' + esc(d.name) + (d.hasData ? '' : ' <span class="dna">자료 없음</span>') + '</b>' +
        '<br><small>' + (d.plant.addr ? esc(d.plant.addr) + ' · ' : '') + '급수지역 ' + esc(d.plant.area ? d.plant.area.split(',').join('·') : '미기재') + '</small>' +
        (d.hasData ? '<br><small>취수원 ' + esc(d.plant.src) + ' · 2025년 12월 법정수질검사 결과 있음</small>' : '<br><small>2025년 법정수질검사 결과가 없어 대시보드에 ‘자료 없음’으로 표시돼요.</small>') +
        '</span>' +
        '<button type="button" class="btn primary sm" style="width:auto" data-pick="' + esc(d.id) + '">' + esc(d.rawName) + ' 진행 →</button></div>';
    });
    html += '</div>';
    return html;
  }

  function renderStep1(){
    let q = state.search;
    let total = PLANT_TOTAL;
    let ex = ['공주', '금산'].filter(function(n){ return !!DISTRICTS[n]; }).join(', ') || PLANT_ROWS.slice(0, 2).map(function(p){ return p.name; }).join(', ');
    let html = stepsHtml() +
      '<h2 class="h2-one">주소로 우리 동네 정수장을 찾아보세요</h2>' +
      '<p><small><span class="one-line">한국수자원공사가 운영하는 정수장 ' + total + '곳의 2025년 법정수질검사 결과입니다.</span><br>예: ' + esc(ex) + '</small></p>' +
      '<div class="addr-row">' +
        '<input id="addrInput" type="search" placeholder="예: 충청남도 공주시 월송동" value="' + esc(q) + '" autocomplete="off" enterkeyhint="search" aria-label="주소·지역·정수장 이름 검색">' +
        '<button type="button" class="btn primary sm" style="width:auto" data-act="search">찾기</button>' +
      '</div>' +
      '<div class="locate-row"><button type="button" class="btn ghost" data-act="locate">📍 현 위치로 찾기</button></div>';

    if (state.geo){
      if (state.geo.ok){
        let gids = state.geo.ids || [];
        let gnames = gids.map(function(id){ return DISTRICTS[id].name; }).join(' · ');
        let geoHtml = '<div class="locate-result ok" role="status"><b>현재 위치 주소로 찾은 정수장: ' + esc(gnames) + '</b>' +
          '<span class="lm">현재 위치 주소: ' + esc(state.geo.addr || '주소 정보 없음') + '</span>' +
          '<span class="lm">GPS 정확도 ±' + state.geo.acc + 'm · 주소 입력과 같은 방식으로 급수지역을 확인했어요.</span>';
        if (gids.length === 1){
          let gp = DISTRICTS[gids[0]];
          geoHtml += '<button type="button" class="btn primary sm" data-pick="' + esc(gp.id) + '">' + esc(gp.name) + '으로 진행 →</button>';
        } else {
          geoHtml += '<div class="geo-picks">' + gids.map(function(id){
            let gp = DISTRICTS[id];
            return '<button type="button" class="btn primary sm" data-pick="' + esc(gp.id) + '">' + esc(gp.name) + (gp.hasData ? '' : ' (자료 없음)') + '으로 진행 →</button>';
          }).join('') + '</div>';
        }
        geoHtml += '</div>';
        html += geoHtml;
      } else {
        html += '<div class="locate-result err" role="alert"><b>현 위치로 찾지 못했어요</b>' +
          '<span>' + esc(state.geo.msg) + '</span>' +
          '<span class="lm">주소나 지역 이름으로 검색해 주세요.</span></div>';
      }
    }

    if (state.searchChecked){
      let found = findPlants(q);
      if (found.ids.length === 0){
        html += '<div class="empty-box" role="status"><b>검색 결과가 없습니다</b>' +
          '입력한 검색어: “' + esc(q) + '”<br>' +
          '주소(예: 충청남도 공주시 월송동)나 지역 이름(예: 공주, 수원, 청양), 정수장 이름(예: 석성, 평림)으로 다시 검색해 주세요. ' +
          '(한국수자원공사 정수장 ' + total + '곳의 급수지역만 안내해요)' +
          '<div class="acts"><button type="button" class="btn light sm" data-act="clear-search">검색어 지우기</button></div>' +
        '</div>';
      } else {
        html += candidateListHtml(found.ids, found.region);
      }
    }

    html += '<div class="stepnav"><button type="button" class="btn light sm" data-act="prev">← 이전</button></div>';
    return html;
  }

  /* ---------------- 설문 화면 (10문항 · 모두 필수 · 기타 의견 입력) ---------------- */
  function svEtcHtml(q){
    if (!q.etc) return '';
    let showEtc = svEtcOn(q);
    let ta = (state.sv.etc && state.sv.etc[q.id]) || '';
    return '<div class="sv-etc" data-etc="' + q.id + '"' + (showEtc ? '' : ' hidden') + '>' +
      '<label class="other-label" for="svEtc' + q.id + '">' + SV_ETC_TITLE + '<small>(필수)</small></label>' +
      '<textarea class="other-input" id="svEtc' + q.id + '" data-sv-etc="' + q.id + '" rows="3" maxlength="500" placeholder="‘' + esc(svEtcOpt(q)) + '’에 대한 의견을 적어 주세요.">' + esc(ta) + '</textarea>' +
    '</div>';
  }
  function svCardHtml(q){
    let val = state.sv['q' + q.id];
    let lockedQ5 = q.id === 5 && state.sv.q4.indexOf(SV_Q4_NONE) !== -1;
    let html = '<section class="qcard svcard' + (q.multi ? ' sv-multi' : '') + '" data-q="' + q.id + '" aria-labelledby="svt' + q.id + '">' +
      '<div class="qhead"><span class="qno">문항 ' + q.id + ' / ' + SV.length + '</span>' +
        '<span class="qtype">' + (q.multi ? '복수 선택' : '단일 선택') + '</span></div>' +
      '<h3 class="qtext" id="svt' + q.id + '">' + esc(q.title) + '</h3>' +
      (q.note ? '<p class="qnote">' + esc(q.note) + '</p>' : '') +
      (q.id === 1 ? '<p class="qnote">‘예’를 선택하고 다음 문항 버튼을 누르면 나머지 문항 없이 바로 대시보드로 이동합니다.</p>' : '');
    if (q.id === 5){
      html += '<p class="qlock" role="status"' + (lockedQ5 ? '' : ' hidden') + '>문항 4에서 ‘불편 경험 없음’을 선택해 문항 5는 ‘불편 경험 없음’으로 자동 처리됩니다.</p>';
    }
    html += '<div class="chips" role="group" aria-labelledby="svt' + q.id + '">';
    q.opts.forEach(function(o){
      let on = q.multi ? val.indexOf(o) !== -1 : val === o;
      let dis = lockedQ5 && o !== SV_Q4_NONE;
      html += '<button type="button" class="chip' + (on ? ' sel' : '') + '" data-sv="' + q.id + '" data-val="' + esc(o) + '" aria-pressed="' + on + '"' + (dis ? ' disabled' : '') + '>' + esc(o) + '</button>';
    });
    html += '</div>' + svEtcHtml(q) +
      '<div class="q-errmsg" data-qerr="' + q.id + '" role="alert" hidden></div>' +
    '</section>';
    return html;
  }
  // 설문 화면: 한 화면에 한 문항씩 (문항 1 → 10), 다음/이전 버튼으로 이동
  function renderStep2(){
    let d = DISTRICTS[state.district];
    if (!(state.svQ >= 1 && state.svQ <= SV.length)) state.svQ = 1;
    let q = SV[state.svQ - 1];
    let isLast = state.svQ === SV.length;
    let pct = Math.round(state.svQ / SV.length * 100);
    return stepsHtml() +
      '<p class="center" style="margin-top:0"><small>선택한 정수장: <b>' + esc(d.name) + '</b>' + (d.plant.addr ? ' · ' + esc(d.plant.addr) : '') + '</small></p>' +
      '<div class="sv-intro"><b>수돗물 사용 설문 · ' + SV.length + '문항</b>' +
        '<span>한 화면에 한 문항씩 진행해요. 답을 고른 뒤 다음 버튼을 눌러 주세요.</span>' +
        '<div class="sv-prog" role="progressbar" aria-label="설문 진행" aria-valuemin="1" aria-valuemax="' + SV.length + '" aria-valuenow="' + state.svQ + '"><i style="width:' + pct + '%"></i></div>' +
      '</div>' +
      svCardHtml(q) +
      '<div class="sv-navcard">' +
        (state.surveyError ? '<div class="sv-err" id="svErr" role="alert">' + esc(state.surveyError) + '</div>' : '') +
        '<div class="q-submit">' +
          (isLast
            ? '<button type="button" class="btn primary" data-act="submit-survey">설문 제출하고 대시보드 보기</button>'
            : '<button type="button" class="btn primary" data-act="sv-next">다음 문항 →</button>') +
        '</div>' +
        '<div class="stepnav"><button type="button" class="btn light sm" data-act="prev">← ' + (state.svQ > 1 ? '이전 문항' : '이전') + '</button></div>' +
      '</div>';
  }
  // 설문 화면을 다시 그리지 않고 칩·잠금·기타 입력란만 갱신 (스크롤 위치·포커스 유지)
  function svPaint(){
    let none = state.sv.q4.indexOf(SV_Q4_NONE) !== -1;
    if (none) state.sv.q5 = SV_Q4_NONE;
    SV.forEach(function(q){
      let card = view.querySelector('.svcard[data-q="' + q.id + '"]');
      if (!card) return;
      let val = state.sv['q' + q.id];
      let lockedQ5 = q.id === 5 && none;
      [].slice.call(card.querySelectorAll('.chip[data-sv]')).forEach(function(b){
        let v = b.getAttribute('data-val');
        let on = q.multi ? val.indexOf(v) !== -1 : val === v;
        b.classList.toggle('sel', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (q.id === 5) b.disabled = lockedQ5 && v !== SV_Q4_NONE;
      });
      let lockEl = card.querySelector('.qlock');
      if (lockEl) lockEl.hidden = !lockedQ5;
      let etcWrap = card.querySelector('.sv-etc');
      if (etcWrap){
        let on = svEtcOn(q);
        if (!on){
          let ta = etcWrap.querySelector('textarea');
          if (ta) ta.value = '';
          if (state.sv.etc) state.sv.etc[q.id] = '';
        }
        etcWrap.hidden = !on;
      }
    });
  }
  // 선택 클릭: 복수 선택은 토글, 단일 선택은 교체. 문항 4 '불편 경험 없음'은 단독 선택
  function svPick(qid, val){
    let q = svQuestion(qid);
    if (!q) return;
    let key = 'q' + qid;
    if (q.multi){
      let arr = (state.sv[key] || []).slice();
      let idx = arr.indexOf(val);
      if (q.exclusive && val === q.exclusive){
        arr = (idx === -1) ? [q.exclusive] : [];
      } else {
        if (q.exclusive){ let ni = arr.indexOf(q.exclusive); if (ni !== -1) arr.splice(ni, 1); }
        if (idx !== -1) arr.splice(idx, 1); else arr.push(val);
      }
      state.sv[key] = arr;
    } else {
      if (qid === 5 && state.sv.q4.indexOf(SV_Q4_NONE) !== -1) return; // 잠긴 문항 5
      state.sv[key] = val;
    }
    if (qid === 4){
      // 불편 경험 없음 → 문항 5 자동 처리 / 해제하면 문항 5 다시 선택
      if (state.sv.q4.indexOf(SV_Q4_NONE) !== -1) state.sv.q5 = SV_Q4_NONE;
      else if (state.sv.q5 === SV_Q4_NONE) state.sv.q5 = '';
    }
    svClearError(qid);
    svPaint();
  }
  function svSetError(qid, msg){
    let card = view.querySelector('.svcard[data-q="' + qid + '"]');
    if (!card) return;
    let e = card.querySelector('[data-qerr]');
    if (e){ e.textContent = msg || ''; e.hidden = !msg; }
    card.classList.toggle('invalid', !!msg);
  }
  function svClearError(qid){
    svSetError(qid, '');
    if (!view.querySelector('.svcard.invalid')){
      state.surveyError = null;
      let sum = document.getElementById('svErr');
      if (sum){ sum.textContent = ''; sum.hidden = true; }
    }
  }
  function svEtcValue(qid){
    return String((state.sv.etc && state.sv.etc[qid]) || '').trim();
  }
  // 필수 검증(문항 하나): 응답 누락 + 기타 선택 시 의견 미작성
  function svCheck(q){
    let val = state.sv['q' + q.id];
    let ok = q.multi ? (val && val.length > 0) : !!val;
    if (!ok) return { id: q.id, msg: '문항 ' + q.id + '에 응답해 주세요.', focus: 'chip' };
    if (q.etc && svEtcOn(q) && !svEtcValue(q.id)){
      return { id: q.id, msg: '문항 ' + q.id + '에서 ‘' + svEtcOpt(q) + '’를 고르셨습니다. 기타 의견을 작성해 주세요.', focus: 'etc' };
    }
    return null;
  }
  function svMissing(){
    let missing = [];
    SV.forEach(function(q){ let m = svCheck(q); if (m) missing.push(m); });
    return missing;
  }
  function svFocusCardError(m){
    let card = view.querySelector('.svcard[data-q="' + m.id + '"]');
    if (!card) return;
    svSetError(m.id, m.msg);
    let target = (m.focus === 'etc') ? card.querySelector('.sv-etc textarea') : card.querySelector('.chip[data-sv]');
    if (target) target.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'nearest' });
    announce(m.msg);
  }
  // 다음 문항: 현재 문항만 검증하고 통과하면 다음 문항으로 (마지막 문항이면 제출)
  function svNext(){
    let q = SV[state.svQ - 1];
    if (!q) return;
    let m = svCheck(q);
    if (m){ svFocusCardError(m); return; }
    svSetError(q.id, '');
    if (state.svQ === 1 && state.sv.q1 === '예'){
      // 문항 1에서 '예'를 고르고 다음 문항 버튼을 누르면 나머지 문항은 건너뛰고 설문 제출 후 대시보드로 이동한다
      state.surveyError = null;
      finishSurvey();
      return;
    }
    if (state.svQ < SV.length){
      state.svQ = state.svQ + 1;
      state.surveyError = null;
      render();
      window.scrollTo(0, 0);
      let first = view.querySelector('.svcard .chip[data-sv]');
      if (first) first.focus({ preventScroll: true });
      announce('문항 ' + state.svQ + ' / ' + SV.length + '.');
    } else {
      submitSurvey();
    }
  }
  function submitSurvey(){
    let missing = svMissing();
    if (!missing.length){
      state.surveyError = null;
      finishSurvey();
      return;
    }
    let first = missing[0];
    state.surveyError = '응답하지 않았거나 의견을 작성해야 하는 문항이 있어요: ' + missing.map(function(m){ return '문항 ' + m.id; }).join(', ') + '번. 표시된 문항을 확인해 주세요.';
    state.svQ = first.id;
    render();
    window.scrollTo(0, 0);
    svFocusCardError(first);
    announce('설문 응답이 필요합니다. ' + missing.map(function(m){ return '문항 ' + m.id; }).join(', ') + '번을 확인해 주세요.');
  }

  /* 다른 동네 보기: 설문하지 않은 동네는 측정값 기준 요약 진단을 보여 줍니다 */
  function measureDiagnosis(d, myName){
    if (!d.hasData){
      return {
        cls: 'muted',
        title: '자료 없음 — 측정값 없음',
        lines: ['이 정수장은 2025년 법정수질검사 결과가 없어 측정값 기준 진단을 할 수 없어요.',
          '설문은 ' + (myName || '내 동네') + ' 기준으로 진행되었습니다. ‘동네 선택’에서 다른 정수장을 골라 확인해 보세요.']
      };
    }
    if (d.bad.length){
      let syms = [];
      [['맛', TASTE], ['냄새', SMELL], ['색깔', COLOR]].forEach(function(pair){
        pair[1].forEach(function(o){
          let hit = o.f.some(function(f){ return d.bad.indexOf(f) !== -1; });
          if (hit) syms.push(pair[0] + ' ' + o.v);
        });
      });
      let lines = ['기준 초과 항목: ' + d.bad.join('·')];
      if (syms.length) lines.push('이 항목과 연결되는 증상: ' + uniq(syms).join(', '));
      lines.push('설문은 ' + (myName || '내 동네') + ' 기준으로 진행되어 이 동네에는 설문 기반 원인 진단이 적용되지 않습니다. 측정값 기준 요약이에요.');
      return { cls: '', title: '측정값 기준 — ' + d.bad.join('·') + ' 기준 초과', lines: lines };
    }
    return {
      cls: 'muted',
      title: '측정값 기준 — 기준 초과 없음',
      lines: ['모든 항목이 기준 내예요.',
        '설문은 ' + (myName || '내 동네') + ' 기준으로 진행되어 이 동네에는 설문 기반 원인 진단이 적용되지 않습니다.']
    };
  }

  function currentDiagnosis(){
    let d = DISTRICTS[state.district];
    if (!d) return null;
    if (d.id === state.myDistrict && state.diagnosis) return state.diagnosis;
    let my = state.myDistrict ? DISTRICTS[state.myDistrict] : null;
    return measureDiagnosis(d, my ? my.name : '');
  }

  /* 원인 진단 카드 — 한눈에 들어오도록 시각화:
     [설문 증상 칩] → (화살표) → [영향 인자별 측정값·기준 비교 행] → [요약 문장] */
  function diagItemOf(d, k){
    let all = d.items.concat(d.more || []);
    for (let i = 0; i < all.length; i++) if (all[i].k === k) return all[i];
    return null;
  }
  function diagHtml(d, dg){
    let hasFlow = !!(dg.factors && dg.factors.length);
    let hitAny = !!(dg.matched && dg.matched.length);
    let html = '<div class="diag ' + (dg.cls || '') + '" role="note">' +
      '<div class="diag-head"><span class="diag-badge">원인 진단</span>' +
        (hasFlow ? (hitAny
          ? '<span class="diag-flag hit">기준 초과 항목과 일치</span>'
          : '<span class="diag-flag none">기준 초과 항목 없음</span>') : '') +
      '</div>' +
      '<b class="t">' + esc(dg.title) + '</b>';

    if (hasFlow){
      html +=
        '<div class="diag-sec">' +
          '<div class="ds-lab">설문에서 고르신 증상</div>' +
          '<div class="dchips">' +
            (dg.symptoms || []).map(function(s){
              return '<span class="dchip"><span class="dc-cat">' + esc(s.label) + '</span>' + esc(s.value) + '</span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="diag-sec">' +
          '<div class="ds-lab">측정값과 비교한 영향 인자</div>' +
          '<div class="dfacs">' +
            dg.factors.map(function(k){
              let it = diagItemOf(d, k);
              let hit = (dg.matched || []).indexOf(k) !== -1;
              let st = hit ? 'bad' : (it ? it.st : 'na');
              let valTxt = it ? (it.v + (it.u && it.v !== '–' ? ' ' + it.u : '')) : '–';
              let pillTxt = hit ? '기준 초과' : (st === 'na' ? '자료 없음' : '기준 내');
              let pillCls = hit ? 'bad' : (st === 'na' ? 'na' : 'ok');
              return '<div class="dfac ' + (hit ? 'bad' : 'ok') + '">' +
                '<div class="dfac-l">' +
                  '<span class="dfac-k">' + esc(k) + '</span>' +
                  (it && it.std ? '<span class="dfac-s">' + esc(it.std) + '</span>' : '') +
                '</div>' +
                '<div class="dfac-r">' +
                  '<span class="dfac-v">' + esc(valTxt) + '</span>' +
                  '<span class="rpill ' + pillCls + '">' + pillTxt + '</span>' +
                '</div>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>';
    }

    // 요약 문장·각주는 '진단 해설 보기' 토글 안에 넣어 카드를 한눈에 보이게 한다
    if (dg.lines && dg.lines.length){
      html += '<details class="diag-more">' +
        '<summary>진단 해설 보기</summary>' +
        '<div class="diag-notes">' +
          dg.lines.map(function(l){ return '<p>' + esc(l) + '</p>'; }).join('') +
        '</div>' +
        (dg.foot ? '<div class="diag-foot">' + esc(dg.foot) + '</div>' : '') +
      '</details>';
    } else if (dg.foot){
      html += '<div class="diag-foot">' + esc(dg.foot) + '</div>';
    }
    html += '</div>';
    return html;
  }

  function districtSelectHtml(d){
    let open = !!state.ddOpen;
    let html = '<div class="dselect">' +
      '<button type="button" class="dselect-btn" data-act="dd-toggle" aria-haspopup="listbox" aria-controls="districtMenu" aria-expanded="' + open + '">' +
        '<span class="ic" aria-hidden="true">🌐</span> 동네 선택 <span class="chev" aria-hidden="true">▾</span>' +
      '</button>';
    if (open){
      html += '<div class="dselect-menu" id="districtMenu" role="listbox" aria-label="다른 정수장 대시보드 보기" tabindex="-1">' +
        '<div class="dselect-note">다른 정수장도 확인해 보세요 (한국수자원공사 ' + Object.keys(DISTRICTS).length + '곳)</div>';
      PLANT_IDS_SORTED.forEach(function(id){
        let dd = DISTRICTS[id];
        let on = (id === d.id);
        html += '<button type="button" role="option" aria-selected="' + on + '" class="dopt' + (on ? ' on' : '') + '" data-view="' + id + '">' +
          esc(dd.name) + (id === state.myDistrict ? '<span class="dt">내 동네</span>' : '') + '</button>';
      });
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  function switchDistrict(id){
    let dd = DISTRICTS[id];
    if (!dd || id === state.district) { state.ddOpen = false; render(); return; }
    state.district = id;
    state.ddOpen = false;
    chatLog = [];
    chatBusy = false;
    render();
    let toggle = document.querySelector('[data-act="dd-toggle"]');
    if (toggle) toggle.focus({ preventScroll: true });
    if (chatOpen) chatSeed();
    window.scrollTo(0, 0);
  }

  function renderStep3(){
    let d = DISTRICTS[state.district];
    let isMine = (d.id === state.myDistrict);
    let dg = currentDiagnosis() || { cls: 'muted', title: '진단 없음', lines: ['설문 정보가 없습니다.'] };
    let has = d.hasData;
    let exceed = d.bad.length;
    let score = has ? Math.max(0, 5 - exceed) : null;
    let starsHtml = '';
    if (has){
      for (let si = 1; si <= 5; si++) starsHtml += (si <= score ? '★' : '<span class="off">★</span>');
    } else {
      for (let sj = 1; sj <= 5; sj++) starsHtml += '<span class="off">★</span>';
    }
    let html = stepsHtml() +
      '<div class="dash-head">' +
        '<div class="where">' + (isMine ? '내 동네' : '다른 동네') + ' · 한국수자원공사 정수장</div>' +
        '<h2>' + esc(d.name) + '</h2>' +
        '<div class="where">' + (d.plant.src ? '취수원 ' + esc(d.plant.src) + ' · ' : '') + (has ? '2025년 12월 법정수질검사' : '2025년 법정수질검사 결과 없음') + '</div>' +
        districtSelectHtml(d) +
      '</div>' +
      '<div class="score-box' + (has ? '' : ' nodata') + '" role="group" aria-label="' + (has ? '종합점수 별 다섯 개 만점 중 ' + score + '개' : '자료 없음 — 종합점수 없음') + '">' +
        '<div class="sleft"><div class="sl">종합점수</div><div class="stars" aria-hidden="true">' + starsHtml + '</div></div>' +
        '<div class="sv">' + (has ? score + ' / 5' : '– / 5') + '</div>' +
      '</div>' +
      '<div class="verdict ' + d.verdict.level + '">' + esc(d.verdict.text) + '</div>' +
      (has
      ? '<div class="result-card" role="group" aria-label="수질 측정 결과">' +
        '<h3 class="rc-title">수질 측정 결과</h3>' +
        '<div class="rc-cols"><span>항목 및 측정값</span><span>기준 대비 상태</span></div>' +
        '<p class="rc-hint">항목을 누르면 맛·냄새·건강 영향 같은 쉬운 설명을 볼 수 있어요.</p>' +
        '<details class="rc-guide"><summary>기준이란?</summary><div class="rc-guide-body">' +
          '기준은 환경부 「먹는물 수질기준」이에요. 기준 이하이면 적합, 기준을 넘으면 주의가 필요해요. ' +
          '잔류염소·pH처럼 범위 기준이 있는 항목은 위아래 한도를 벗어나면 주의가 필요해요. ' +
          '수치는 한국수자원공사 정수장에서 채수한 2025년 12월 법정수질검사 결과예요. 댁 수도꼭지의 실제 수치는 관할 지자체 수도사업소에 문의해 주세요.' +
        '</div></details>' +
        d.items.map(function(it){
          return '<details class="rrow ' + (it.st === 'bad' ? 'bad' : 'ok') + '">' +
            '<summary>' +
              '<span class="rmain">' +
                '<span class="rrow-top">' +
                  '<span class="rk-name">' + esc(it.k) + '</span>' +
                  '<span class="rk-std">' + esc(it.std) + '</span>' +
                  rinfoChipHtml() +
                '</span>' +
                '<span class="rbar" aria-hidden="true"><i style="width:' + it.pct + '%"></i></span>' +
              '</span>' +
              '<span class="rside">' +
                '<span class="rk-val">' + esc(it.v) + (it.u ? '<small>' + esc(it.u) + '</small>' : '') + '</span>' +
                '<span class="rpill ' + (it.st === 'bad' ? 'bad' : 'ok') + '">' + esc(it.note) + '</span>' +
              '</span>' +
            '</summary>' +
            infoBodyHtml(it) +
          '</details>';
        }).join('') +
      '</div>'
      : '<div class="result-card nodata" role="group" aria-label="수질 측정 결과 — 자료 없음">' +
        '<h3 class="rc-title">수질 측정 결과</h3>' +
        '<div class="nodata-box" role="status"><b>2025년 법정수질검사 결과 자료가 없어요</b>' +
          '<span>' + esc(d.name) + '은(는) 한국수자원공사 정수장 목록에는 있지만, 2025년 법정수질검사 결과(수질 수치) 자료가 없어 측정값을 보여드릴 수 없어요.</span>' +
          '<span>‘동네 선택’에서 다른 정수장을 고르거나, 아래 「다른 주소로 다시 하기」로 주소를 다시 찾아 주세요.</span>' +
        '</div>' +
      '</div>') +
      diagHtml(d, dg) +
      '<div class="report-card">' +
        '<div class="rhead"><span class="rk">민원 신청</span><b class="rt">물이 이상할 땐<br>민원으로 알려주세요</b></div>' +
        '<span class="rchar" aria-hidden="true"><img src="/public/banner-char.png" alt="" width="210" height="268" decoding="async"></span>' +
        '<button type="button" class="rbtn" data-act="open-complaint">K-water 민원 신청하기 <span class="rar" aria-hidden="true">→</span></button>' +
        '<span class="rnote">K-water 고객센터 1577-0600 · 접수 후 담당 부서에서 확인해요</span>' +
      '</div>' +
      '<div class="plantcard">' +
        '<div class="pk">정수장 정보</div>' +
        '<div class="pv">' + esc(d.plant.name) + '</div>' +
        '<div class="pd">' + (d.plant.addr ? esc(d.plant.addr) : '소재지 정보 없음') +
          '<br>' + (d.plant.src ? '취수원 ' + esc(d.plant.src) + ' · ' : '') + '시설용량 ' + esc(capText(d.plant)) +
          (d.plant.area ? '<br>급수지역 ' + esc(d.plant.area.split(',').join(' · ')) : '') +
          '<br><small>' + (has ? '채수일 ' + esc(d.plant.date) : '2025년 법정수질검사 결과 없음 (자료 없음)') + '</small></div>' +
        (has ? extraItemsHtml(d) : '') +
      '</div>' +
      '<div class="dash-acts">' +
        (isMine ? '<button type="button" class="btn light sm" data-act="prev">← 이전</button>' : '') +
        '<button type="button" class="btn ghost" data-act="restart">← 다른 주소로 다시 하기</button>' +
      '</div>';
    return html;
  }

  /* 항목별 쉬운 설명 본문 — 항목을 누르면 펼쳐지는 <details> 안에 들어간다 (data/item-info.json) */
  function infoBodyHtml(it){
    let inf = it && it.info;
    if (!inf) return '';
    return '<div class="rinfo-body">' +
      (inf.what ? '<p><b>이런 항목이에요</b>' + esc(inf.what) + '</p>' : '') +
      (inf.sense ? '<p><b>맛·냄새·색</b>' + esc(inf.sense) + '</p>' : '') +
      (inf.health ? '<p><b>건강에는</b>' + esc(inf.health) + '</p>' : '') +
    '</div>';
  }

  /* 항목 쉬운 설명 아이콘 — 모든 행에 똑같은 정보(ⓘ) 아이콘. 스크린리더용으로 '설명' 라벨을 함께 둔다 */
  function rinfoChipHtml(){
    return '<span class="rinfo-chip">' +
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">' +
        '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<path d="M12 11v5.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="12" cy="7.8" r="1.2" fill="currentColor"/>' +
      '</svg>' +
      '<span class="sr-only">설명</span>' +
    '</span>';
  }

  /* 정수장 정보 카드 안 '다른 검사 항목 보기' (접었다 펼침) — 항목을 누르면 쉬운 설명도 펼쳐진다 */
  function extraItemsHtml(d){
    return '<details class="more-items"><summary>다른 검사 항목 보기 (' + d.more.length + '개)</summary><div class="more-list">' +
      '<p class="rc-hint">항목을 누르면 쉬운 설명을 볼 수 있어요.</p>' +
      d.more.map(function(it){
        let pcls = it.st === 'bad' ? 'bad' : (it.st === 'na' ? 'na' : 'ok');
        let ptxt = it.st === 'bad' ? '주의' : (it.st === 'na' ? '자료 없음' : '적합');
        return '<details class="mrow"><summary>' +
          '<span class="mk"><span class="mkn">' + esc(it.k) + '</span><small>' + esc(it.std) + '</small>' + rinfoChipHtml() + '</span>' +
          '<span class="mv">' + esc(it.v) + (it.u && it.v !== '–' ? ' ' + esc(it.u) : '') + '</span>' +
          '<span class="rpill ' + pcls + '">' + ptxt + '</span>' +
          '</summary>' + infoBodyHtml(it) + '</details>';
      }).join('') +
    '</div></details>';
  }

  /* ---------------- 렌더 ---------------- */
  // 화면이 바뀔 때만 스크린리더용 상태 영역(#srStatus)에 짧게 알려 줍니다.
  let srStatusEl = document.getElementById('srStatus');
  let lastA11y = { step: 0, district: null };
  function announce(msg){
    if (!srStatusEl || !msg) return;
    srStatusEl.textContent = '';
    srStatusEl.textContent = msg;
  }
  function stepAnnouncement(){
    if (state.step === 0) return '첫 화면입니다. 물길 확인하기 버튼을 누르면 시작합니다.';
    if (state.step === 1) return '정수장 선택 단계입니다. 주소·지역이나 정수장 이름으로 검색하거나, 현 위치로 찾기를 눌러 주세요.';
    if (state.step === 2) return '설문 단계입니다. 수돗물 사용 설문 ' + SV.length + '문항 중 ' + state.svQ + '번 문항입니다. 답을 고른 뒤 다음 문항 버튼을 눌러 주세요.';
    let dd = DISTRICTS[state.district];
    if (!dd) return '수질 대시보드입니다.';
    if (!dd.hasData) return dd.name + ' 대시보드입니다. 2025년 법정수질검사 결과 자료가 없어 측정값을 표시하지 않습니다.';
    return dd.name + ' 대시보드입니다. ' + dd.verdict.text +
      '. 기준 초과 항목: ' + (dd.bad.length ? dd.bad.join(', ') : '없음');
  }
  function render(){
    // 챗봇(수질 도우미)은 첫 화면(문자)부터 대시보드까지 어디서나 사용 가능
    chatFab.hidden = chatOpen;
    // 방울이는 문자(0)·지역 선택(1) 화면에서만 표시 — 설문·대시보드 화면에서는 숨김
    let showBottle = (state.step === 0 || state.step === 1) && !chatOpen;
    if (bottleFriend) bottleFriend.classList.toggle('off', !showBottle);
    if (state.step === 0) view.innerHTML = renderStep0();
    else if (state.step === 1) view.innerHTML = renderStep1();
    else if (state.step === 2) view.innerHTML = renderStep2();
    else view.innerHTML = renderStep3();
    if (state.step !== lastA11y.step || state.district !== lastA11y.district){
      lastA11y.step = state.step;
      lastA11y.district = state.district;
      announce(stepAnnouncement());
    }
  }

  /* ---------------- 동작 ---------------- */
  function resetToStart(){
    chatLog = [];
    clearSavedSurvey();
    state.step = 0;
    state.district = null;
    state.myDistrict = null;
    state.sv = emptySurvey();
    state.svQ = 1;
    state.surveyError = null;
    state.diagnosis = null;
    state.search = '';
    state.searchChecked = false;
    state.geo = null;
    state.ddOpen = false;
    render();
  }

  function pickDistrict(id){
    let d = DISTRICTS[id];
    if (!d) return;
    chatLog = [];
    state.geo = null;
    state.district = id;
    state.myDistrict = id;
    state.sv = emptySurvey();
    state.svQ = 1;
    state.surveyError = null;
    state.diagnosis = null;
    state.step = 2;
    render();
    window.scrollTo(0, 0);
  }

  /* 설문 응답을 서버(/api/surveys)로 보내 담당자 화면의 응답·불만 집계에 반영한다.
     서버에 못 보내도 화면 진행은 그대로 막지 않고, 대기열에 남겨 두었다가 자동으로 다시 보낸다. */
  function sendSurveyResult(d){
    if (!d || typeof window.fetch !== 'function') return;
    let clientId = newClientId();
    let payload = {
      clientId: clientId,
      plantId: d.id, plant: d.name, plantAddr: (d.plant && d.plant.addr) || '',
      verdict: d.verdict ? d.verdict.text : '', bad: d.bad || [], date: (d.plant && d.plant.date) || '',
      survey: svSnapshot()
    };
    try {
      state.surveySent = null;
      let q = loadSurveyQueue();
      if (q.length >= 20) q = q.slice(-19);
      q.push({ clientId: clientId, payload: payload, at: Date.now() });
      svQueueMem = q;
      saveSurveyQueue();
      flushSurveyQueue();
    } catch (e) { /* ignore */ }
  }

  function finishSurvey(){
    let d = DISTRICTS[state.district];
    state.diagnosis = diagnose(d, state.sv);
    state.surveyError = null;
    saveSurvey();
    sendSurveyResult(d);
    state.step = 3;
    render();
    window.scrollTo(0, 0);
  }

  function goPrev(){
    if (state.step === 1){
      state.step = 0;
      state.searchChecked = false;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (state.step === 2){
      if (state.svQ > 1){
        state.svQ = state.svQ - 1;
        state.surveyError = null;
        render();
        window.scrollTo(0, 0);
        let c = view.querySelector('.svcard .chip[data-sv]');
        if (c) c.focus({ preventScroll: true });
        announce('문항 ' + state.svQ + ' / ' + SV.length + '.');
        return;
      }
      state.step = 1;
      state.surveyError = null;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (state.step === 3){
      state.step = 2;
      state.diagnosis = null;
      state.svQ = 1;
      render();
      window.scrollTo(0, 0);
    }
  }

  view.addEventListener('click', function(ev){
    let t = ev.target.closest ? ev.target.closest('button') : null;
    if (!t) return;
    let act = t.getAttribute('data-act');
    if (act === 'open-link'){ state.step = 1; render(); return; }
    if (act === 'search'){
      let input = document.getElementById('addrInput');
      state.search = input ? input.value : '';
      state.searchChecked = true;
      render();
      let i2 = document.getElementById('addrInput');
      if (i2) i2.focus();
      return;
    }
    if (act === 'clear-search'){
      state.search = ''; state.searchChecked = false; render();
      let i3 = document.getElementById('addrInput'); if (i3) i3.focus();
      return;
    }
    if (act === 'dd-toggle'){
      state.ddOpen = !state.ddOpen;
      render();
      if (state.ddOpen){
        // 메뉴를 열면 현재 선택된 항목(없으면 첫 항목)으로 포커스 이동
        let selOpt = document.querySelector('#districtMenu .dopt[aria-selected="true"]') || document.querySelector('#districtMenu .dopt:not([disabled])');
        if (selOpt) selOpt.focus({ preventScroll: true });
      } else {
        let ddToggle = document.querySelector('[data-act="dd-toggle"]');
        if (ddToggle) ddToggle.focus({ preventScroll: true });
      }
      return;
    }
    if (t.hasAttribute('data-view')){ switchDistrict(t.getAttribute('data-view')); return; }
    if (t.hasAttribute('data-pick')){ pickDistrict(t.getAttribute('data-pick')); return; }
    if (t.hasAttribute('data-sv')){
      svPick(Number(t.getAttribute('data-sv')), t.getAttribute('data-val'));
      return;
    }
    if (act === 'prev'){ goPrev(); return; }
    if (act === 'sv-next'){ svNext(); return; }
    if (act === 'locate'){ locateMe(t); return; }
    if (act === 'submit-survey'){ submitSurvey(); return; }
    if (act === 'resume-survey'){ resumeSurvey(); return; }
    if (act === 'restart'){ resetToStart(); window.scrollTo(0, 0); return; }
    if (act === 'open-complaint'){ openComplaint(); return; }
  });

  view.addEventListener('input', function(ev){
    let et = ev.target;
    if (et && et.getAttribute && et.getAttribute('data-sv-etc')){
      let qid = Number(et.getAttribute('data-sv-etc'));
      if (!state.sv.etc) state.sv.etc = {};
      state.sv.etc[qid] = et.value;
      svClearError(qid);
    }
  });

  view.addEventListener('keydown', function(ev){
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'addrInput'){
      ev.preventDefault();
      state.search = ev.target.value;
      state.searchChecked = true;
      render();
      let i2 = document.getElementById('addrInput'); if (i2) i2.focus();
      return;
    }

    let et = ev.target;
    // 동네 선택 드롭다운: 토글 버튼에서 ↓/↑ → 메뉴를 열고 항목으로 포커스 이동
    if (et && et.getAttribute && et.getAttribute('data-act') === 'dd-toggle' && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && !state.ddOpen){
      ev.preventDefault();
      state.ddOpen = true;
      render();
      let opened = [].slice.call(document.querySelectorAll('#districtMenu .dopt:not([disabled])'));
      if (opened.length) (ev.key === 'ArrowDown' ? opened[0] : opened[opened.length - 1]).focus();
      return;
    }
    // 메뉴 항목 간 이동: ↑/↓/Home/End (선택은 Enter/Space → 버튼 클릭)
    if (et && et.classList && et.classList.contains('dopt')){
      let opts = [].slice.call(document.querySelectorAll('#districtMenu .dopt:not([disabled])'));
      let oi = opts.indexOf(et);
      if (ev.key === 'ArrowDown'){ ev.preventDefault(); if (opts[oi + 1]) opts[oi + 1].focus(); }
      else if (ev.key === 'ArrowUp'){
        ev.preventDefault();
        if (opts[oi - 1]) opts[oi - 1].focus();
        else { let tgBtn = document.querySelector('[data-act="dd-toggle"]'); if (tgBtn) tgBtn.focus(); }
      }
      else if (ev.key === 'Home'){ ev.preventDefault(); if (opts[0]) opts[0].focus(); }
      else if (ev.key === 'End'){ ev.preventDefault(); if (opts[opts.length - 1]) opts[opts.length - 1].focus(); }
    }
  });

  // 동네 선택 드롭다운: 바깥 클릭·포커스 이탈·Esc 로 닫기 (Esc 시 토글 버튼으로 포커스 복귀)
  document.addEventListener('click', function(ev){
    if (!state.ddOpen) return;
    let t = ev.target;
    if (t && t.closest && t.closest('.dselect')) return;
    state.ddOpen = false;
    if (state.step === 3) render();
  });
  document.addEventListener('focusin', function(ev){
    if (!state.ddOpen) return;
    let t = ev.target;
    if (t && t.closest && t.closest('.dselect')) return;
    state.ddOpen = false;
    if (state.step === 3) render();
  });
  document.addEventListener('keydown', function(ev){
    if (ev.key !== 'Escape') return;
    // 민원 접수 창이 열려 있으면 먼저 닫습니다
    if (cmpOpen){ closeComplaint(); return; }
    // 챗봇 대화상자가 열려 있으면 먼저 닫고 포커스를 되돌립니다
    if (chatOpen){ closeChat(); return; }
    if (state.ddOpen){
      state.ddOpen = false;
      if (state.step === 3) render();
      let tgl = document.querySelector('[data-act="dd-toggle"]');
      if (tgl) tgl.focus({ preventScroll: true });
    }
  });

  /* ================= 대시보드 챗봇 (규칙 기반 · 법정수질검사 결과) ================= */
  let chatFab = document.getElementById('chatFab');
  let chatPanel = document.getElementById('chatPanel');
  let chatMsgs = document.getElementById('chatMsgs');
  let chatQuick = document.getElementById('chatQuick');
  let chatForm = document.getElementById('chatForm');
  let chatInput = document.getElementById('chatInput');
  let chatClose = document.getElementById('chatClose');
  let chatWho = document.getElementById('chatWho');

  let chatOpen = false;
  let chatLog = [];   // {who:'bot'|'user', text, note}

  let QUICK_REPLIES = [
    '마셔도 되나요?',
    '쇠맛 원인이 뭐예요?',
    '냄새 원인이 뭐예요?',
    '정수장이 어디예요?',
    '수치 기준이 뭐예요?',
    '설문 다시 하기'
  ];

  function itemOf(d, k){
    for (let i = 0; i < d.items.length; i++) if (d.items[i].k === k) return d.items[i];
    return null;
  }
  function itemText(d, k){
    let it = itemOf(d, k);
    if (!it) return k + ' 항목은 이 정수장 법정검사 항목에 없어요';
    return it.k + ' ' + it.v + (it.u ? ' ' + it.u : '') + ' (' + it.std + ', ' + it.note + ')';
  }
  function hasWord(t, words){
    for (let i = 0; i < words.length; i++) if (t.indexOf(words[i]) !== -1) return true;
    return false;
  }

  function botReply(q){
    let d = DISTRICTS[state.district];
    let t0 = q.replace(/\s+/g, '');
    if (!d){
      // 첫 화면 등 지역 선택 전: 일반 안내(서버 미연결 시 폴백)
      if (hasWord(t0, ['설문다시', '다시설문', '처음부터', '다시하기'])){
        return '알겠어요. 처음 화면(문자)으로 돌아갈게요. 「물길 확인하기」를 눌러 지역을 고르고 설문을 다시 진행해 주세요.';
      }
      if (hasWord(t0, ['안녕', '하이', 'hello', '반가'])){
        return '안녕하세요! 물길 도우미예요. 수돗물 수질에 대해 궁금한 걸 물어보세요.\n정수장을 고르고 설문을 마치면 우리 동네 수치도 함께 안내해 드려요.';
      }
      if (hasWord(t0, ['고마', '감사', 'thanks', 'thank'])){
        return '도움이 되었다니 다행이에요. 궁금한 게 더 있으면 언제든 물어보세요.';
      }
      if (hasWord(t0, ['정수장', '어디', '위치', '우리동네', '우리지역'])){
        return '아직 정수장을 선택하지 않아서 우리 동네 정수장은 안내할 수 없어요.\n첫 화면의 「물길 확인하기」를 눌러 정수장 이름이나 주소로 정수장을 골라 주세요.';
      }
      return '아직 정수장을 선택하지 않아서 우리 동네 수치에 대한 안내는 어려워요.\n첫 화면의 「물길 확인하기」를 눌러 정수장을 고르면 우리 동네 수질을 확인할 수 있어요.';
    }
    let dg = currentDiagnosis() || { title: '진단 없음', lines: [] };
    let t = q.replace(/\s+/g, '');
    let badTxt = d.bad.length ? d.bad.join('·') : '없음';

    // 자료 없음 정수장: 수질 수치·판정 질문에는 자료가 없다고 안내
    if (!d.hasData && hasWord(t, ['마셔', '먹어', '음용', '안전', '괜찮', '마실수', '기준', '수치', '항목', '측정', 'ph', '탁도', '잔류염소', '수질', '진단', '원인', '결과', '점수', '별점'])){
      return d.name + '은(는) 2025년 법정수질검사 결과 자료가 없어 수질 수치를 안내해 드릴 수 없어요.\n대시보드의 ‘동네 선택’에서 다른 정수장을 골라 확인해 보세요.';
    }
    // 설문 다시 하기
    if (hasWord(t, ['설문다시', '다시설문', '처음부터', '다시하기'])){
      return '알겠어요. 처음 화면(문자)으로 돌아갈게요. 아래에서 지역을 다시 골라 설문을 다시 진행할 수 있어요.';
    }
    // 인사
    if (hasWord(t, ['안녕', '하이', 'hello', '반가'])){
      return d.name + ' 수질 자료를 바탕으로 답해 드려요. "마셔도 되나요?", "쇠맛 원인", "냄새 원인", "정수장 위치", "수치 기준" 같은 걸 물어보세요.';
    }
    // 감사
    if (hasWord(t, ['고마', '감사', 'thanks', 'thank'])){
      return '도움이 되었다니 다행이에요. 궁금한 게 더 있으면 언제든 물어보세요.';
    }
    // 음용 가능 여부
    if (hasWord(t, ['마셔', '먹어', '음용', '안전', '괜찮', '마실수'])){
      if (d.verdict.level === 'ok'){
        return d.name + ' 법정수질검사 결과는 모든 항목이 기준 내예요(2025년 12월 검사).\n' +
          '그래도 댁 수도꼭지 상태는 옥내 배관·저수조에 따라 달라질 수 있어 냄새·색·맛이 평소와 다르면 음용을 멈추고 관할 수도사업소에 확인해 보세요.';
      }
      return d.name + '은(는) ' + d.verdict.text + ' 판정이에요.\n' +
        '기준을 벗어난 항목: ' + badTxt + '\n' +
        '물을 끓여 마시거나, 수돗물 이상이 계속되면 관할 정수장·상수도 문의처에 확인해 보세요.';
    }
    // 쇠맛/녹물/철/망간/변색
    if (hasWord(t, ['쇠맛', '쇠냄새', '쇠', '녹물', '철', '망간', '변색', '붉은', '빨간', '갈색', '누런', '누렇'])){
      let iron = itemOf(d, '철'), mn = itemOf(d, '망간');
      if (d.bad.indexOf('철') !== -1 || d.bad.indexOf('망간') !== -1){
        return '쇠맛·녹물은 보통 철·망간에서 와요.\n' +
          d.name + ' 측정값: ' + (iron ? itemText(d, '철') : '철 자료 없음') + ' / ' + (mn ? itemText(d, '망간') : '망간 자료 없음') + '\n' +
          '기준을 넘은 상태라 노후 배관 녹물 등의 가능성이 있어요.';
      }
      return d.name + ' 측정값은 철·망간이 모두 기준 내예요.\n' +
        (iron ? '· ' + itemText(d, '철') + '\n' : '') +
        (mn ? '· ' + itemText(d, '망간') + '\n' : '') +
        '그런데도 쇠맛·변색이 난다면 댁 내부 배관(노후 수도관)·온수기 등 집 안쪽 원인일 수 있어요.';
    }
    // 냄새/흙/곰팡이/지오스민/염소
    if (hasWord(t, ['냄새', '흙', '곰팡이', '지오스민', '2-mib', '2mib', '염소', '소독'])){
      if (d.bad.indexOf('지오스민') !== -1){
        return '흙·곰팡이 냄새는 지오스민·2-MIB 같은 냄새 물질에서 올 수 있어요.\n' +
          d.name + ' 측정값: ' + itemText(d, '지오스민') + '\n' +
          '냄새 감지 참고 역치를 넘은 상태예요.';
      }
      let cl = itemOf(d, '잔류염소');
      return d.name + ' 측정값에서 냄새 관련 기준 초과 항목은 없어요.\n' +
        (cl ? '· ' + itemText(d, '잔류염소') + '\n' : '') +
        '염소 냄새는 소독용 잔류염소 때문일 수 있어요. 물을 잠시 받아 두면 줄어드는 경우가 있고, 흙·곰팡이 냄새가 계속되면 측정값에 없는 요인(지오스민·2-MIB 등)일 수 있어요.';
    }
    // 정수장 위치
    if (hasWord(t, ['정수장', '어디', '위치', '거리', '주소'])){
      return d.name + ' 정보예요.\n' +
        '· 소재지: ' + (d.plant.addr || '자료에 미기재') + '\n' +
        '· ' + (d.plant.src ? '취수원: ' + d.plant.src + ' · ' : '') + '시설용량: ' + capText(d.plant) + '\n' +
        (d.plant.area ? '· 급수지역: ' + d.plant.area.split(',').join(', ') + '\n' : '') +
        (d.hasData ? '· 2025년 12월 법정수질검사 결과 (채수일 ' + d.plant.date + ')' : '· 2025년 법정수질검사 결과: 자료 없음');
    }
    // 설문 결과/진단
    if (hasWord(t, ['진단', '원인', '결과', '영향인자'])){
      return '원인 진단: ' + dg.title + '\n' + (dg.lines || []).join('\n');
    }
    // 수치 기준
    if (hasWord(t, ['기준', '수치', '항목', '측정', 'ph', '탁도', '잔류염소', '수질'])){
      return d.name + ' 2025년 12월 법정수질검사 결과예요.\n' +
        d.items.map(function(it){
          return '· ' + it.k + ' ' + it.v + (it.u ? ' ' + it.u : '') + ' — ' + it.std + ' (' + it.note + ')';
        }).join('\n') +
        '\n그 밖의 검사 항목은 대시보드의 「다른 검사 항목 보기」에서 확인할 수 있어요.';
    }
    // 다른 지역/주소 변경
    if (hasWord(t, ['다른지역', '다른주소', '지역변경', '바꾸'])){
      return '대시보드 아래 「다른 주소로 다시 하기」 버튼을 누르면 지역을 다시 고를 수 있어요.';
    }
    // 기본 응답 (관련 정보 없음)
    return '죄송합니다. 질문하신 내용에 대한 정보가 없어 답해 드릴 수 없습니다.  수질에 더 궁금하신 내용이 있으면 말씀해주세요.';
  }

  function chatRender(){
    let d = DISTRICTS[state.district];
    chatWho.textContent = d ? d.name + ' 법정검사 결과 기준' : '수질 지식 기준';
    chatMsgs.innerHTML = chatLog.map(function(m){
      let srcLine = '';
      if (m.who === 'bot' && m.sources && m.sources.length){
        let titles = m.sources.slice(0, 3).map(function(s){ return s.title; });
        srcLine = '<span class="src">근거: ' + esc(titles.join(' · ')) + '</span>';
      }
      // 서버 연결 실패로 기본 답변이 나온 경우 '다시 시도' 버튼 표시
      let retryLine = (m.who === 'bot' && m.retry)
        ? '<button type="button" class="msg-retry" data-act="chat-retry">다시 시도</button>' : '';
      return '<div class="msg ' + m.who + '">' + esc(m.text) + srcLine + retryLine +
        (m.who === 'bot' ? '<span class="note">정수장 법정수질검사 결과 기준 · 댁 수도꼭지 수질과 다를 수 있음</span>' : '') +
      '</div>';
    }).join('');
    chatQuick.innerHTML = QUICK_REPLIES.map(function(q){
      return '<button type="button" data-quick="' + esc(q) + '">' + esc(q) + '</button>';
    }).join('');
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
  }

  function chatSeed(){
    let d = DISTRICTS[state.district];
    chatLog = [];
    if (d && state.step === 3 && !d.hasData){
      chatLog.push({
        who: 'bot',
        text: d.name + ' 대시보드를 보고 계시네요.\n' +
          '· ' + d.verdict.text + '\n' +
          '· 2025년 법정수질검사 결과가 없어 수치 안내는 어려워요. ‘동네 선택’에서 다른 정수장을 골라 보세요.'
      });
    } else if (d && state.step === 3){
      chatLog.push({
        who: 'bot',
        text: d.name + ' 대시보드를 보고 계시네요. 수질에 대해 궁금한 걸 물어보세요.\n' +
          '· ' + d.verdict.text + '\n' +
          '· 기준 초과 항목: ' + (d.bad.length ? d.bad.join('·') : '없음')
      });
    } else if (d){
      chatLog.push({
        who: 'bot',
        text: '안녕하세요, 물길 도우미예요. 수돗물 수질에 대해 궁금한 걸 물어보세요.\n' +
          '· ' + d.name + ' 자료를 기준으로 안내해 드려요.\n' +
          '· 설문을 마치면 우리 동네 수치 대시보드도 보여드려요.'
      });
    } else {
      chatLog.push({
        who: 'bot',
        text: '안녕하세요, 물길 도우미예요. 수돗물 수질이 궁금한 걸 물어보세요.\n' +
          '· 기준·냄새·녹물·무료 수질검사 같은 일반 안내를 해드려요.\n' +
          '· 정수장을 고르고 설문을 마치면 우리 동네 수치도 함께 안내해 드려요.'
      });
    }
    chatRender();
  }

  /* ---- LLM 연결: 로컬 서버 /api/chat 프록시 사용, 실패 시 규칙 기반 대체 ---- */
  let chatBusy = false;

  function buildSystemPrompt(){
    let d = DISTRICTS[state.district];
    if (!d) return [
      '너는 “물길 도우미” 챗봇이다. 아직 정수장이 선택되지 않은 첫 화면에서 대화하고 있다.',
      '수질 기준·원인·대처법·제도 같은 일반 안내는 서버가 덧붙이는 [참고 근거]로 답한다. 선택된 정수장 데이터는 없다.',
      '우리 동네 측정값·정수장·판정처럼 정수장 정보가 필요한 질문에는 첫 화면의 「물길 확인하기」를 눌러 정수장 이름이나 주소로 정수장을 고르면 확인할 수 있다고 안내한다.',
      '이 사이트의 수치는 한국수자원공사가 운영하는 정수장의 2025년 법정수질검사 결과이며, 댁 수도꼭지 수질과 다를 수 있다.'
    ].join('\n');
    let dg = currentDiagnosis() || {};
    let items = d.items.map(function(it){
      return it.k + ' ' + it.v + (it.u ? ' ' + it.u : '') + ' (' + it.std + ', ' + it.note + ')';
    }).join('; ');
    let more = d.more.map(function(it){
      return it.k + ' ' + it.v + (it.u ? ' ' + it.u : '') + (it.st === 'bad' ? ' (주의)' : '');
    }).join('; ');
    let lines = [
      '너는 “물길 도우미” 챗봇이다. 이 사이트의 수치는 한국수자원공사가 운영하는 정수장의 2025년 법정수질검사 결과(정수장에서 채수)이며, 댁 수도꼭지 수질과 다를 수 있다.',
      '아래는 현재 대시보드의 정수장 데이터다. 수질 지식 근거와 답변 규칙은 서버가 [참고 근거] 블록과 함께 덧붙인다.',
      '현재 정수장: ' + d.name,
      '소재지: ' + (d.plant.addr || '자료에 미기재') + (d.plant.src ? ' · 취수원: ' + d.plant.src : '') + ' · 시설용량: ' + capText(d.plant) +
        (d.plant.area ? ' · 급수지역: ' + d.plant.area : '')
    ];
    if (!d.hasData){
      lines.push('검사 결과: 자료 없음 — 이 정수장은 2025년 법정수질검사 결과(수질 수치)가 없다. 수치·판정·원인 진단을 물으면 자료가 없다고 안내하고, 대시보드의 ‘동네 선택’에서 다른 정수장을 골라 확인하도록 안내한다.');
    } else {
      lines.push('검사 시기: ' + PLANT_MONTH + ' (채수일 ' + d.plant.date + ')');
      lines.push('종합 판정: ' + d.verdict.text);
      lines.push('기준 초과 항목: ' + (d.bad.length ? d.bad.join(', ') : '없음'));
      lines.push('측정값: ' + items);
      lines.push('그 밖의 법정검사 항목: ' + more);
      if (dg.title) lines.push('설문 기반 원인 진단: ' + dg.title + ' — ' + (dg.lines || []).join(' '));
    }
    return lines.join('\n');
  }

  function finishPending(replyText, sources){
    chatBusy = false;
    for (let i = chatLog.length - 1; i >= 0; i--){
      if (chatLog[i].pending){
        chatLog[i].text = replyText;
        if (sources && sources.length) chatLog[i].sources = sources;
        delete chatLog[i].pending;
        break;
      }
    }
    chatRender();
  }

  function askLlm(){
    let messages = [{ role: 'system', content: buildSystemPrompt() }];
    chatLog.filter(function(m){ return !m.pending && m.text; }).slice(-12).forEach(function(m){
      messages.push({ role: m.who === 'user' ? 'user' : 'assistant', content: m.text });
    });
    chatLog.push({ who: 'bot', text: '답변을 작성하고 있어요…', pending: true });
    chatBusy = true;
    chatRender();

    fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: messages })
    }).then(function(res){
      return res.json().then(function(j){
        if (!res.ok || !j || !j.reply) throw new Error((j && j.error) || ('HTTP ' + res.status));
        return j;
      });
    }).then(function(j){
      finishPending(j.reply, j.sources);
    }).catch(function(){
      // 서버 미연결(file://로 열었거나 서버 꺼짐) → 규칙 기반 기본 답변으로 대체 + '다시 시도' 버튼
      let lastUser = '';
      for (let i = chatLog.length - 1; i >= 0; i--){
        if (chatLog[i].who === 'user'){ lastUser = chatLog[i].text; break; }
      }
      finishPending(botReply(lastUser) + '\n(서버에 연결되지 않아 기본 답변으로 안내했어요)');
      let lastMsg = chatLog[chatLog.length - 1];
      if (lastMsg && lastMsg.who === 'bot' && !lastMsg.pending){
        lastMsg.retry = true;
        chatRender();
      }
    });
  }

  function retryLast(){
    if (chatBusy) return;
    // 실패한 기본 답변을 지우고 마지막 질문을 그대로 다시 서버에 보냅니다
    while (chatLog.length && chatLog[chatLog.length - 1].who === 'bot' && chatLog[chatLog.length - 1].retry) chatLog.pop();
    if (!chatLog.some(function(m){ return m.who === 'user'; })) return;
    askLlm();
  }

  function chatSend(text){
    text = (text || '').trim();
    if (!text || chatBusy) return;
    let plain = text.replace(/\s+/g, '');
    chatLog.push({ who: 'user', text: text });
    if (hasWord(plain, ['설문다시', '다시설문', '처음부터', '다시하기'])){
      chatLog.push({ who: 'bot', text: '알겠어요. 처음 화면으로 돌아갈게요. 지역을 다시 골라 설문을 다시 진행해 주세요.' });
      chatRender();
      chatOpen = false;
      chatPanel.hidden = true;
      chatLog = [];
      resetToStart();
      window.scrollTo(0, 0);
      if (chatFab && !chatFab.hidden) chatFab.focus({ preventScroll: true });
      return;
    }
    // 인사·감사는 LLM 없이 바로 응답
    if (hasWord(plain, ['안녕', '하이', 'hello', '반가', '고마', '감사', 'thanks'])){
      chatLog.push({ who: 'bot', text: botReply(text) });
      chatRender();
      return;
    }
    chatRender();
    askLlm();
  }

  function openChat(){
    chatOpen = true;
    chatPanel.hidden = false;
    chatFab.hidden = true;
    bottleFriend.classList.add('off');
    if (!chatLog.length || !chatLog.some(function(m){ return m.who === 'bot'; })) chatSeed();
    chatRender();
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
    // 대화상자 열림: 입력창으로 포커스 이동
    chatInput.focus({ preventScroll: true });
  }
  function closeChat(){
    chatOpen = false;
    chatPanel.hidden = true;
    bottleFriend.classList.remove('off');
    render();
    // 대화상자를 닫으면 원래 버튼(수질 도우미)으로 포커스 복귀
    if (chatFab && !chatFab.hidden) chatFab.focus({ preventScroll: true });
  }

  // 대화상자 안에서 Tab 포커스가 빠져나가지 않도록 가두기 (role="dialog" aria-modal)
  chatPanel.addEventListener('keydown', function(ev){
    if (ev.key !== 'Tab') return;
    let focusables = [].slice.call(chatPanel.querySelectorAll('button, input, a[href], textarea, [tabindex]:not([tabindex="-1"])')).filter(function(el){
      return !el.disabled && el.getClientRects().length > 0;
    });
    if (!focusables.length) return;
    let first = focusables[0], last = focusables[focusables.length - 1];
    if (ev.shiftKey && (document.activeElement === first || !chatPanel.contains(document.activeElement))){
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last){
      ev.preventDefault();
      first.focus();
    }
  });

  chatFab.addEventListener('click', openChat);
  chatClose.addEventListener('click', closeChat);
  chatMsgs.addEventListener('click', function(ev){
    let b = ev.target.closest ? ev.target.closest('[data-act="chat-retry"]') : null;
    if (!b) return;
    retryLast();
  });
  chatForm.addEventListener('submit', function(ev){
    ev.preventDefault();
    let v = chatInput.value;
    chatInput.value = '';
    chatSend(v);
    chatInput.focus();
  });
  chatQuick.addEventListener('click', function(ev){
    let b = ev.target.closest ? ev.target.closest('button[data-quick]') : null;
    if (!b) return;
    chatSend(b.getAttribute('data-quick'));
  });

  /* ================= 민원 접수 폼 (K-water 민원 신청하기 → 민원 접수) ================= */
  let cmpPanel = document.getElementById('cmpPanel');
  let cmpForm = document.getElementById('cmpForm');
  let cmpClose = document.getElementById('cmpClose');
  let cmpTarget = document.getElementById('cmpTarget');
  let cmpTypes = document.getElementById('cmpTypes');
  let cmpAddr = document.getElementById('cmpAddr');
  let cmpContent = document.getElementById('cmpContent');
  let cmpCount = document.getElementById('cmpCount');
  let cmpName = document.getElementById('cmpName');
  let cmpContact = document.getElementById('cmpContact');
  let cmpAgree = document.getElementById('cmpAgree');
  let cmpError = document.getElementById('cmpError');
  let cmpSubmit = document.getElementById('cmpSubmit');
  let cmpDone = document.getElementById('cmpDone');
  let cmpReceipt = document.getElementById('cmpReceipt');
  let cmpDoneNote = document.getElementById('cmpDoneNote');
  let cmpDoneClose = document.getElementById('cmpDoneClose');
  let cmpOpen = false, cmpBusy = false, cmpSel = [], cmpSent = false, cmpLastFocus = null;
  let cmpClientId = '';   // 민원 1건당 하나 — 응답 유실 후 다시 눌러도 접수번호가 두 번 생기지 않게 한다

  // 설문(문항 1·4·6·7) 요약 — 민원 접수 창의 '함께 접수되는 정보'에 표시
  function cmpSurveyText(){
    let sv = state.sv || {};
    let q4 = Array.isArray(sv.q4) ? sv.q4 : [];
    let parts = [];
    if (sv.q1) parts.push('수질 만족: ' + sv.q1);
    parts.push('불편 경험: ' + (q4.length ? q4.join(', ') : '응답 없음'));
    if (sv.q6) parts.push('품질 만족도: ' + sv.q6);
    if (sv.q7) parts.push('안전 신뢰: ' + sv.q7);
    return parts.join(' · ');
  }
  function cmpTargetHtml(){
    let d = DISTRICTS[state.district];
    if (!d) return '';
    return '<div class="cmp-target-h">함께 접수되는 정보</div>' +
      '<div class="cmp-trow"><span>정수장</span><b>' + esc(d.name) + (d.plant.addr ? ' · ' + esc(d.plant.addr) : '') + '</b></div>' +
      '<div class="cmp-trow"><span>수질 판정</span><b>' + esc(d.verdict.text) + '</b></div>' +
      '<div class="cmp-trow"><span>설문 응답</span><b>' + esc(cmpSurveyText()) + '</b></div>' +
      '<div class="cmp-trow"><span>검사 시기</span><b>' + (d.hasData ? '2025년 12월 법정수질검사 (채수일 ' + esc(d.plant.date) + ')' : '자료 없음') + '</b></div>';
  }
  // 설문 문항 4(불편 경험) 응답으로 기본 선택할 민원 유형 (여러 개 해당되면 모두 선택)
  function cmpDefaultTypes(){
    let q4 = (state.sv && Array.isArray(state.sv.q4)) ? state.sv.q4 : [];
    let out = [];
    if (q4.indexOf('수돗물 맛의 이상') !== -1 || q4.indexOf('수돗물에서 이상한 냄새 발생') !== -1) out.push('맛·냄새');
    if (q4.indexOf('수돗물의 색깔 또는 탁도 이상') !== -1) out.push('색깔·탁도');
    if (q4.indexOf('녹물 또는 이물질 발생') !== -1) out.push('이물질');
    if (q4.indexOf('수압 저하 또는 단수') !== -1) out.push('수압·단수');
    if (q4.indexOf('기타 불편 사항') !== -1 || q4.indexOf('수도관 및 배관 관련 문제') !== -1) out.push('기타');
    return out;
  }
  // 칩 버튼 순서대로 유형을 정렬 (화면 순서 = 저장 순서)
  function cmpSortTypes(){
    let order = [].slice.call(cmpTypes.querySelectorAll('.cmp-type')).map(function(b){ return b.getAttribute('data-cmp-type'); });
    cmpSel.sort(function(a, b){ return order.indexOf(a) - order.indexOf(b); });
  }
  function renderCmpTypes(){
    [].slice.call(cmpTypes.querySelectorAll('.cmp-type')).forEach(function(b){
      b.setAttribute('aria-pressed', cmpSel.indexOf(b.getAttribute('data-cmp-type')) !== -1 ? 'true' : 'false');
    });
  }
  function cmpReset(){
    cmpSel = [];
    cmpAddr.value = '';
    cmpContent.value = '';
    cmpName.value = '';
    cmpContact.value = '';
    cmpAgree.checked = false;
    cmpCount.textContent = '0 / 500';
    cmpError.hidden = true;
    cmpError.textContent = '';
    cmpSent = false;
    cmpClientId = '';
  }
  function openComplaint(){
    if (cmpOpen) return;
    cmpLastFocus = document.activeElement;
    cmpOpen = true;
    cmpSent = false;
    cmpBusy = false;
    if (!cmpClientId) cmpClientId = newClientId();
    cmpError.hidden = true;
    cmpError.textContent = '';
    cmpForm.hidden = false;
    cmpDone.hidden = true;
    cmpSubmit.disabled = false;
    cmpSubmit.textContent = '민원 접수하기';
    cmpTarget.innerHTML = cmpTargetHtml();
    if (!cmpAddr.value) cmpAddr.value = (state.geo && state.geo.ok && state.geo.addr) ? state.geo.addr : (state.search || '');
    if (!cmpSel.length) cmpSel = cmpDefaultTypes();
    renderCmpTypes();
    cmpCount.textContent = (cmpContent.value || '').length + ' / 500';
    cmpPanel.hidden = false;
    bottleFriend.classList.add('off');
    let first = cmpTypes.querySelector('.cmp-type');
    if (first) first.focus({ preventScroll: true });
  }
  function closeComplaint(){
    cmpOpen = false;
    cmpPanel.hidden = true;
    if (cmpSent) cmpReset();
    render();
    let op = document.querySelector('[data-act="open-complaint"]');
    if (op) op.focus({ preventScroll: true });
    else if (cmpLastFocus && cmpLastFocus.focus) cmpLastFocus.focus({ preventScroll: true });
  }
  function cmpSetBusy(on){
    cmpBusy = on;
    cmpSubmit.disabled = on;
    cmpSubmit.textContent = on ? '접수 중…' : '민원 접수하기';
  }
  function cmpShowError(msg, focusEl){
    cmpError.textContent = msg;
    cmpError.hidden = false;
    if (focusEl && focusEl.focus) focusEl.focus();
  }
  function submitComplaint(){
    if (cmpBusy) return;
    let addr = cmpAddr.value.trim();
    let content = cmpContent.value.trim();
    if (!cmpSel.length){ cmpShowError('민원 유형을 하나 이상 골라 주세요.', cmpTypes.querySelector('.cmp-type')); return; }
    if (addr.length < 2){ cmpShowError('발생 주소를 입력해 주세요.', cmpAddr); return; }
    if (content.length < 10){ cmpShowError('민원 내용을 10자 이상 입력해 주세요.', cmpContent); return; }
    let name = cmpName.value.trim();
    if (!name){ cmpShowError('성명을 입력해 주세요.', cmpName); return; }
    let contact = cmpContact.value.trim();
    if (!contact){ cmpShowError('연락처를 입력해 주세요.', cmpContact); return; }
    let cdig = contact.replace(/[^0-9]/g, '');
    if (cdig.length < 9 || cdig.length > 11 || cdig.charAt(0) !== '0'){ cmpShowError('연락처는 전화번호를 정확히 입력해 주세요. (예: 010-1234-5678)', cmpContact); return; }
    if (!cmpAgree.checked){ cmpShowError('개인정보 수집·이용에 동의해 주세요.', cmpAgree); return; }
    cmpError.hidden = true;
    let d = DISTRICTS[state.district];
    let payload = {
      clientId: cmpClientId,
      types: cmpSel.slice(), type: cmpSel.join(', '), address: addr, content: content,
      name: name, contact: contact, agree: true,
      plantId: d ? d.id : '', plant: d ? d.name : '', plantAddr: d ? (d.plant.addr || '') : '',
      verdict: d ? d.verdict.text : '', bad: d ? d.bad : [], date: d ? (d.plant.date || '') : '',
      survey: svSnapshot()
    };
    cmpSetBusy(true);
    fetch('/api/complaints', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function(r){
        return r.text().then(function(t){
          let j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
          return { ok: r.ok, j: j };
        });
      })
      .then(function(res){
        cmpSetBusy(false);
        if (!res.ok || !res.j || res.j.ok !== true){
          cmpShowError((res.j && res.j.error) || '민원 접수 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
          return;
        }
        showComplaintDone(res.j);
      })
      .catch(function(){
        cmpSetBusy(false);
        cmpShowError('서버에 연결할 수 없어 접수하지 못했어요. 잠시 후 다시 시도해 주세요.');
      });
  }
  function showComplaintDone(j){
    cmpSent = true;
    cmpClientId = '';   // 다음 민원은 새 접수번호로
    cmpForm.hidden = true;
    cmpDone.hidden = false;
    let d = DISTRICTS[state.district];
    cmpReceipt.innerHTML =
      '<div class="cmp-rrow"><span>접수번호</span><b>' + esc(j.id || '') + '</b></div>' +
      '<div class="cmp-rrow"><span>접수일시</span><b>' + esc(j.receivedAtText || '') + '</b></div>' +
      '<div class="cmp-rrow"><span>민원 유형</span><b>' + esc(cmpSel.join(', ')) + '</b></div>' +
      '<div class="cmp-rrow"><span>정수장</span><b>' + esc(d ? d.name : '') + '</b></div>';
    cmpDoneNote.textContent = '접수된 민원은 담당 부서에서 확인한 뒤 연락처로 처리 결과를 안내해 드려요. (영업일 기준 3~7일)';
    announce('민원이 접수되었어요. 접수번호 ' + (j.id || '') + '.');
    cmpDoneClose.focus({ preventScroll: true });
  }
  cmpTypes.addEventListener('click', function(ev){
    let b = ev.target.closest ? ev.target.closest('.cmp-type') : null;
    if (!b) return;
    // 복수 선택: 누르면 선택/해제 토글
    let t = b.getAttribute('data-cmp-type') || '';
    let i = cmpSel.indexOf(t);
    if (i === -1) cmpSel.push(t); else cmpSel.splice(i, 1);
    cmpSortTypes();
    renderCmpTypes();
    cmpError.hidden = true;
  });
  cmpContent.addEventListener('input', function(){
    cmpCount.textContent = (cmpContent.value || '').length + ' / 500';
  });
  // 연락처: 숫자만 남기고 전화번호 형식에 맞춰 하이픈 자동 입력 (010-1234-5678, 02-123-4567 등)
  function fmtPhone(v){
    let d = String(v || '').replace(/[^0-9]/g, '').slice(0, 11);
    if (!d) return '';
    if (d.slice(0, 2) === '02'){                     // 서울: 02-XXX-XXXX / 02-XXXX-XXXX
      if (d.length <= 2) return d;
      if (d.length <= 5) return d.slice(0, 2) + '-' + d.slice(2);
      if (d.length <= 9) return d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5);
      return d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6);
    }
    if (d.slice(0, 2) === '01'){                     // 휴대전화: 010-XXXX-XXXX
      if (d.length <= 3) return d;
      if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
      return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    }
    if (d.charAt(0) !== '0'){                        // 대표번호 등: XXXX-XXXX
      if (d.length <= 4) return d;
      return d.slice(0, 4) + '-' + d.slice(4);
    }
    if (d.length <= 3) return d;                     // 지역번호: 0XX-XXX-XXXX / 0XX-XXXX-XXXX
    if (d.length <= 6) return d.slice(0, 3) + '-' + d.slice(3);
    if (d.length <= 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  }
  cmpContact.addEventListener('input', function(){
    let out = fmtPhone(cmpContact.value);
    if (cmpContact.value !== out) cmpContact.value = out;
  });
  cmpForm.addEventListener('submit', function(ev){
    ev.preventDefault();
    submitComplaint();
  });
  cmpClose.addEventListener('click', closeComplaint);
  cmpDoneClose.addEventListener('click', closeComplaint);
  // 민원 접수 창 안에서 Tab 포커스가 빠져나가지 않도록 가두기 (role="dialog" aria-modal)
  cmpPanel.addEventListener('keydown', function(ev){
    if (ev.key !== 'Tab') return;
    let focusables = [].slice.call(cmpPanel.querySelectorAll('button, input, a[href], textarea, [tabindex]:not([tabindex="-1"])')).filter(function(el){
      return !el.disabled && el.getClientRects().length > 0;
    });
    if (!focusables.length) return;
    let first = focusables[0], last = focusables[focusables.length - 1];
    if (ev.shiftKey && (document.activeElement === first || !cmpPanel.contains(document.activeElement))){
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last){
      ev.preventDefault();
      first.focus();
    }
  });

  /* ================= 하단 방울이 캐릭터 산책 (이미지 1 걷기 ↔ 이미지 2 멈춤) ================= */
  let bottleFriend = document.getElementById('bottleFriend');
  let bottleApp = document.querySelector('.app');
  let bottleX = null, bottleDir = 1, bottleLast = 0;
  let BOTTLE_SPEED = 32; // px/초 — 천천히
  let bottleReduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 한 마리만 돌아다니고, 걷는 동안에는 첫 번째 이미지(걷기), 멈추면 두 번째 이미지(폴짝)로 바뀐다
  let poseEls = {
    walk: document.getElementById('bfWalk'),
    stop: document.getElementById('bfStop')
  };
  let currentPose = 'walk';
  function setPose(name){
    if (!poseEls[name] || currentPose === name) return;
    poseEls[currentPose].classList.remove('on');
    poseEls[name].classList.add('on');
    currentPose = name;
  }
  let STOP_AT_WALL = 1.0;   // 벽에 닿아 멈추는 시간(초)
  let bottleStopLeft = 0;   // >0 이면 멈춘 상태(두 번째 이미지)
  let bottleWalkLeft = 0;   // 다음에 멈출 때까지 남은 걷기 시간(초)

  function stopRestart(){ bottleWalkLeft = 3.2 + Math.random() * 2.6; } // 3.2~5.8초 걷고 멈춤
  function startStop(sec){
    if (bottleStopLeft <= 0) setPose('stop');
    bottleStopLeft = Math.max(bottleStopLeft, sec);
  }
  function startWalk(){
    bottleStopLeft = 0;
    setPose('walk');
    stopRestart();
  }

  function bottleBounds(){
    let app = bottleApp.getBoundingClientRect();
    let w = bottleFriend.offsetWidth || 66;
    let left = app.left + 6;
    let right = app.right - w - 6;
    if (chatFab && !chatFab.hidden){
      // 호버로 버튼이 넓어져도 방울이의 활동 범위가 흔들리지 않도록 접힌 너비(56px) 기준 오른쪽 끝을 사용
      let fr = chatFab.getBoundingClientRect();
      right = Math.min(right, fr.right - 56 - w - 8);
    }
    if (right < left) right = left;
    return { left: left, right: right };
  }

  function bottleDraw(ts, y, rot){
    bottleFriend.style.transform =
      'translate(' + bottleX.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'deg) scaleX(' + bottleDir + ')';
  }

  function bottleTick(ts){
    if (!bottleLast){
      bottleLast = ts;
      stopRestart();
    }
    let dt = Math.min(0.05, (ts - bottleLast) / 1000);
    bottleLast = ts;

    if (chatOpen || bottleFriend.classList.contains('off')){
      // 숨겨진 동안에는 멈춤 해제 — 다시 보이면 첫 번째 이미지로 걷기 시작
      if (bottleStopLeft > 0){ bottleStopLeft = 0; setPose('walk'); }
      bottleWalkLeft = 1.2;
      requestAnimationFrame(bottleTick);
      return;
    }

    let b = bottleBounds();
    if (bottleX === null) bottleX = b.left;
    let y = 0, rot = 0;

    if (bottleStopLeft > 0){
      // 멈춘 상태: 두 번째 이미지 + 제자리에서 가볍게 폴짝
      bottleStopLeft -= dt;
      y = -Math.abs(Math.sin(ts / 210)) * 4;
      rot = Math.sin(ts / 260) * 1.5;
      if (bottleStopLeft <= 0) startWalk();
    } else {
      // 걷는 상태: 첫 번째 이미지
      bottleWalkLeft -= dt;
      bottleX += BOTTLE_SPEED * bottleDir * dt;
      if (bottleX >= b.right){
        bottleX = b.right; bottleDir = -1;
        startStop(STOP_AT_WALL);
      } else if (bottleX <= b.left){
        bottleX = b.left; bottleDir = 1;
        startStop(STOP_AT_WALL);
      } else if (bottleWalkLeft <= 0){
        startStop(0.9 + Math.random() * 0.9); // 가다가 잠깐 멈춰 폴짝
      } else {
        y = Math.sin(ts / 380) * 1.6;       // 걸을 때 통통
        rot = Math.sin(ts / 520) * 2.2;     // 좌우로 살짝 기울며 걷기
      }
    }

    bottleDraw(ts, y, rot);
    requestAnimationFrame(bottleTick);
  }

  if (bottleReduceMotion){
    // 움직임 최소화 설정: 움직이지 않고 좌측 하단에 정지(첫 번째 이미지)
    bottleX = bottleBounds().left;
    bottleDir = 1;
    setPose('walk');
    bottleDraw(0, 0, 0);
  } else {
    requestAnimationFrame(bottleTick);
  }

  render();
  /* 이전에 전송하지 못한 설문 응답이 있으면 다시 보낸다 (온라인으로 바뀔 때도) */
  flushSurveyQueue();
  window.addEventListener('online', function(){ flushSurveyQueue(); });
})();
