/* 코스 동선 지도: 오늘 코스에 담긴 장소를 순서대로 점·선으로 그린 간이 지도.
   지도 타일 없이 좌표만 쓰므로 외부 서비스·API 키가 필요 없고 오프라인에서도 보인다.
   구간마다 카카오맵 자동차 길찾기 링크를 붙인다(카카오 링크는 경유지를 지원하지 않아 구간 단위). */
const MAP_W = 340;        // 폰 화면 폭(약 340px)에서 글자가 1:1로 보이게 하는 기준 폭
const MAP_PAD = 28;
const MAP_MIN_H = 150, MAP_MAX_H = 320;
const MAP_OPEN_KEY = 'htrip_map_open';

function isMapOpen(){
  try{ return localStorage.getItem(MAP_OPEN_KEY) !== '0'; }catch(e){ return true; }
}
function toggleMap(){
  try{ localStorage.setItem(MAP_OPEN_KEY, isMapOpen() ? '0' : '1'); }catch(e){}
  render();
}

// 기준지(있으면) + 코스 순서대로 좌표가 있는 장소들
function routePoints(){
  const pts = [];
  const base = getBase();
  if(base.lat && base.lng) pts.push({kind:'base', name: base.name, lat: base.lat, lng: base.lng});
  APP.order.map(byId).filter(p => p && isFinite(p.lat) && isFinite(p.lng) && (p.lat || p.lng)).forEach((p, i) => {
    pts.push({kind:'stop', n: i+1, id: p.id, name: p.name, lat: p.lat, lng: p.lng, done: !!APP.done[p.id]});
  });
  return pts;
}

// 위경도 → 화면 좌표. 위도에 따른 경도 길이 보정(cos)을 하고 점들이 들어가게 맞춘다.
function projectPoints(pts){
  const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const k = Math.cos((minLat + maxLat) / 2 * Math.PI / 180);
  const dx = Math.max((maxLng - minLng) * k, 0.004), dy = Math.max(maxLat - minLat, 0.004);
  const scale = Math.min((MAP_W - 2*MAP_PAD) / dx, (MAP_MAX_H - 2*MAP_PAD) / dy);
  const h = Math.max(MAP_MIN_H, Math.round(dy*scale + 2*MAP_PAD));
  const offX = (MAP_W - dx*scale) / 2, offY = (h - dy*scale) / 2;
  pts.forEach(p => {
    p.x = offX + (p.lng - minLng) * k * scale;
    p.y = offY + (maxLat - p.lat) * scale;
  });
  // 거의 같은 위치(약 10m)의 점들은 겹치지 않게 작은 원 둘레에 펼친다
  const groups = {};
  pts.forEach(p => { (groups[p.lat.toFixed(4) + ',' + p.lng.toFixed(4)] = groups[p.lat.toFixed(4) + ',' + p.lng.toFixed(4)] || []).push(p); });
  Object.values(groups).forEach(g => {
    if(g.length < 2) return;
    g.forEach((p, i) => {
      const a = 2*Math.PI*i/g.length - Math.PI/2;
      p.x += Math.cos(a) * 13; p.y += Math.sin(a) * 13;
    });
  });
  return h;
}

function shortName(name){ return name.length > 9 ? name.slice(0, 8) + '…' : name; }

function routeSvg(pts, h){
  const line = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  let s = `<svg class="rmap" viewBox="0 0 ${MAP_W} ${h}" role="img" aria-label="오늘 코스 동선 지도">`;
  if(pts.length > 1) s += `<polyline points="${line}" fill="none" stroke="var(--blue)" stroke-width="2" stroke-dasharray="6 4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const used = [];
  pts.forEach(p => {
    if(p.kind === 'base') s += `<rect x="${(p.x-6).toFixed(1)}" y="${(p.y-6).toFixed(1)}" width="12" height="12" rx="2" fill="var(--muted)"/>`;
    else s += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="11" fill="${p.done ? 'var(--green)' : 'var(--blue)'}"/>` +
      `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="rmap-n">${p.n}</text>`;
  });
  // 이름표: 오른쪽이 모자라면 왼쪽에, 다른 이름표와 겹치면 아래로 민다
  pts.forEach(p => {
    const label = esc(shortName(p.kind === 'base' ? p.name : p.name));
    const w = shortName(p.name).length * 11.5 + 4, right = p.x < MAP_W - w - 24;
    const lx = right ? p.x + 16 : p.x - 16;
    let ly = p.y;
    const box = y => ({x1: right ? lx : lx - w, x2: right ? lx + w : lx, y1: y - 8, y2: y + 8});
    for(let t = 0; t < 8; t++){
      const b = box(ly);
      if(!used.some(u => !(b.x2 < u.x1 || b.x1 > u.x2 || b.y2 < u.y1 || b.y1 > u.y2))) break;
      ly += 14;
    }
    used.push(box(ly));
    s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${right ? 'start' : 'end'}" dominant-baseline="central" class="rmap-t">${label}</text>`;
  });
  return s + '</svg>';
}

// 카카오맵 자동차 길찾기 (출발 → 도착). 경유지는 지원되지 않아 구간별로 만든다.
function kakaoRouteUrl(a, b){
  const f = p => `${encodeURIComponent(p.name)},${p.lat},${p.lng}`;
  return `https://map.kakao.com/link/by/car/${f(a)}/${f(b)}`;
}

function routeHopsHtml(pts){
  let html = '', totalKm = 0, totalMin = 0;
  for(let i = 1; i < pts.length; i++){
    const a = pts[i-1], b = pts[i], km = haversine(a, b), t = estimateTravel(km);
    totalKm += km; totalMin += t.carMin;
    const from = a.kind === 'base' ? esc(a.name) : `${a.n} ${esc(a.name)}`;
    html += `<li class="rhop"><div class="rhop-t"><b>${from} → ${b.n} ${esc(b.name)}</b><span>${km < SAME_PLACE_KM ? '같은 위치' : `${esc(fmtKm(km))} · 차량 약 ${t.carMin}분`}</span></div>` +
      `<a class="abtn kakao" href="${esc(kakaoRouteUrl(a, b))}" target="_blank" rel="noopener">카카오 길찾기</a></li>`;
  }
  return {html, totalKm, totalMin};
}

// 코스 탭 맨 위에 들어가는 동선 지도 영역. 점이 2개 미만이면 그리지 않는다.
function routeMapHtml(){
  const pts = routePoints();
  const stops = pts.filter(p => p.kind === 'stop').length;
  if(!stops || pts.length < 2) return '';
  const open = isMapOpen();
  let head = `<button class="rmap-toggle" data-act="toggleMap" aria-expanded="${open}"><span>동선 지도</span><span class="rmap-chev">${open ? '접기' : '펼치기'}</span></button>`;
  if(!open) return `<div class="rmap-card">${head}</div>`;
  const h = projectPoints(pts);
  const hops = routeHopsHtml(pts);
  const base = pts[0].kind === 'base' ? '' : '<p class="rmap-note">기준지(숙소) 좌표가 없어 첫 장소부터 이어요.</p>';
  return `<div class="rmap-card">${head}
    ${routeSvg(pts, h)}
    <div class="rmap-sum">직선 합계 ${esc(fmtKm(hops.totalKm))} · 차량 약 ${hops.totalMin}분 (추정)</div>
    ${base}<ol class="rhops">${hops.html}</ol>
    <p class="rmap-note">점선은 순서대로 이은 직선이고 실제 도로가 아니에요. 길찾기 버튼은 카카오맵에서 실제 경로와 시간을 보여줘요.</p></div>`;
}
