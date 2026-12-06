/* 읽기 계층: localStorage 캐시 + 게시 CSV + Apps Script(State). */
const CACHE_PREFIX = 'htrip_cache_v1_';
const TTL_STATIC = 10*60*1000; // Trips/Legs/Categories/Places: 거의 안 바뀜
const TTL_STATE = 60*1000;     // State: 자주 바뀜

function cacheGet(key, ttl){
  try{
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if(!raw) return null;
    const {data, ts} = JSON.parse(raw);
    return Date.now() - ts > ttl ? null : data;
  }catch(e){ return null; }
}
function cacheSet(key, data){
  try{ localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({data, ts: Date.now()})); }catch(e){}
}
function cacheClear(){
  try{ Object.keys(localStorage).filter(k => k.startsWith(CACHE_PREFIX)).forEach(k => localStorage.removeItem(k)); }catch(e){}
}
function clearStateCache(){
  try{ Object.keys(localStorage).filter(k => k.startsWith(CACHE_PREFIX + 'state')).forEach(k => localStorage.removeItem(k)); }catch(e){}
}

/* ---------- CSV ---------- */
function parseCSV(text){
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for(let i=0; i<text.length; i++){
    const c = text[i];
    if(inQuotes){
      if(c === '"'){
        if(text[i+1] === '"'){ field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if(c === '"') inQuotes = true;
    else if(c === ','){ row.push(field); field = ''; }
    else if(c === '\n'){ row.push(field); rows.push(row); row = []; field = ''; }
    else if(c !== '\r') field += c;
  }
  if(field.length || row.length){ row.push(field); rows.push(row); }
  if(!rows.length) return [];
  const header = rows[0].map(h => h.trim());
  return rows.slice(1).filter(r => r.some(v => v !== '')).map(r => {
    const obj = {};
    header.forEach((h, idx) => obj[h] = (r[idx] ?? '').trim());
    return obj;
  });
}

async function fetchCSV(name, url, ttl, force){
  if(!force){
    const cached = cacheGet(name, ttl);
    if(cached) return cached;
  }
  const res = await fetch(url + (url.includes('?') ? '&' : '?') + '_=' + Date.now());
  if(!res.ok) throw new Error(`${name} 시트를 불러오지 못했어요 (${res.status})`);
  const data = parseCSV(await res.text());
  cacheSet(name, data);
  return data;
}

async function loadTab(tab, force){
  if(DEMO_MODE) return DEMO_DATA[tab];
  return fetchCSV(tab, CONFIG.SHEET_CSV[tab], tab === 'state' ? TTL_STATE : TTL_STATIC, force);
}

// State(순서·완료 체크)는 변경이 잦아서, 게시 CSV(구버전이 섞여 내려옴) 대신
// Apps Script doGet으로 직접 읽는다. 실패하거나 구버전 스크립트면 CSV로 폴백.
async function loadState(force){
  if(DEMO_MODE) return DEMO_DATA.state;
  const key = `state_${APP.trip}_${APP.leg}`;
  if(!force){
    const cached = cacheGet(key, TTL_STATE);
    if(cached) return cached;
  }
  try{
    const q = new URLSearchParams({action:'state', trip_id:APP.trip, leg_id:APP.leg, _:Date.now()});
    const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?${q}`);
    const data = await res.json();
    if(!data.ok || !Array.isArray(data.rows)) throw new Error('state endpoint unavailable');
    cacheSet(key, data.rows);
    return data.rows;
  }catch(e){
    return loadTab('state', force);
  }
}

/* ---------- 데모 모드 전용: 순서/완료를 이 브라우저에만 저장 ---------- */
function demoKey(){ return `htrip_demo_${APP.trip}_${APP.leg}`; }
function saveDemoLocal(){
  try{ localStorage.setItem(demoKey(), JSON.stringify({order:APP.order, done:APP.done})); }catch(e){}
}
function loadDemoLocal(){
  try{
    const s = JSON.parse(localStorage.getItem(demoKey()));
    if(s){ APP.order = s.order || []; APP.done = s.done || {}; }
  }catch(e){}
}
