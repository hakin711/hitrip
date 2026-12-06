/* 순수 헬퍼 — 앱 상태(APP)에 의존하지 않는다: 이스케이프, 시간/거리, 지도 링크, 토스트. */

// 시트에서 온 모든 텍스트는 HTML에 넣기 전에 반드시 esc()를 거친다 (XSS·깨진 속성 방지).
function esc(v){
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

/* ---------- 시간 ---------- */
// "9:30" → "09:30". 형식이 아니면 ''.
function normTime(s){
  const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '').trim());
  return m ? `${m[1].padStart(2,'0')}:${m[2]}` : '';
}
function timeToMin(hhmm){
  const [h, m] = hhmm.split(':').map(Number);
  return h*60 + m;
}
function pad2(n){ return String(n).padStart(2,'0'); }
function nowHHMM(){
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// 영업 중이면 true, 아니면 false, 시간 정보가 없으면 null.
// 종료가 24:00이면 자정까지, 종료가 시작보다 이르면(예: 18:00–02:00) 밤샘 영업으로 본다.
function isOpenNow(p, now){
  if(!p.hours) return null;
  if(p.hours.closed.includes(now.getDay())) return false;
  const cur = now.getHours()*60 + now.getMinutes();
  const open = timeToMin(p.hours.open), close = timeToMin(p.hours.close);
  return close > open ? (cur >= open && cur <= close) : (cur >= open || cur <= close);
}
const DAY_NAMES = ['일','월','화','수','목','금','토'];
function hoursLabel(p){
  if(!p.hours) return '영업시간 정보 없음';
  const closed = p.hours.closed.length ? ` · ${p.hours.closed.map(d => DAY_NAMES[d]).join(',')}휴무` : '';
  return `${p.hours.open}–${p.hours.close}${closed}`;
}

/* ---------- 거리 ---------- */
function toRad(v){ return v*Math.PI/180; }
function haversine(a, b){
  const R = 6371, dLat = toRad(b.lat-a.lat), dLng = toRad(b.lng-a.lng);
  const s = Math.sin(dLat/2)**2 + Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLng/2)**2;
  return R*2*Math.asin(Math.sqrt(s));
}
function fmtKm(km){ return km < 1 ? `${Math.round(km*1000)}m` : `${km.toFixed(1)}km`; }
function estimateTravel(km){
  const carMin = Math.round(km/30*60);
  const walkMin = Math.round(km/4*60);
  return { carMin, walkMin, showWalk: walkMin <= 60 };
}
const SAME_PLACE_KM = 0.1; // 100m 미만이면 이동시간 대신 "같은 위치"
function fmtTravel(km){
  if(km < SAME_PLACE_KM) return '같은 위치 (100m 이내)';
  const t = estimateTravel(km);
  let s = `${fmtKm(km)} · 차량 약 ${t.carMin}분`;
  if(t.showWalk) s += ` · 도보 약 ${t.walkMin}분`;
  return s;
}

/* ---------- 지도 링크 ---------- */
function mapLinks(p){
  const q = encodeURIComponent(p.name);
  let google = `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
  if(p.googlePlaceId) google += `&destination_place_id=${encodeURIComponent(p.googlePlaceId)}`;
  return {
    naver: `https://map.naver.com/p/search/${q}`,
    kakao: `https://map.kakao.com/link/to/${q},${p.lat},${p.lng}`,
    google,
  };
}

/* ---------- 시트 행 → 앱 객체 ---------- */
function normalizePlace(p){
  const open = normTime(p.hours_open), close = normTime(p.hours_close);
  return {
    id: p.place_id, name: p.name,
    categories: (p.categories||'').split(',').map(s => s.trim()).filter(Boolean),
    tags: (p.tags||'').split(',').map(s => s.trim()).filter(Boolean),
    lat: Number(p.lat), lng: Number(p.lng),
    hours: (open && close) ? {
      open, close,
      closed: (p.hours_closed_days||'').split(',').map(s => s.trim()).filter(Boolean).map(Number),
    } : null,
    desc: p.desc || '', flag: p.flag || '',
    googlePlaceId: p.google_place_id || '',
  };
}

/* ---------- 토스트 ---------- */
function toast(msg){
  let t = document.getElementById('toast');
  if(!t){
    t = document.createElement('div');
    t.id = 'toast'; t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove('show'), 2800);
}
