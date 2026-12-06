/* 화면 그리기 — APP 상태를 읽어 HTML을 만든다. 클릭은 inline onclick 대신 data-act/data-id를 쓰고,
   실제 처리는 app.js의 위임 핸들러(ACTIONS)가 한다. 시트에서 온 텍스트는 모두 esc()로 감싼다. */

const $ = id => document.getElementById(id);
function setHidden(id, hidden){ $(id).hidden = !!hidden; }

/* ---------- 헤더/레이아웃 ---------- */
function updateLoginBtn(){
  const btn = $('loginBtn');
  if(btn) btn.textContent = CURRENT_USER ? CURRENT_USER.name : '로그인';
}

// 여행 선택·레그 선택·로그인 게이트 화면: 앱 도구(홈·탭·필터·푸터)를 모두 숨긴다.
function showPickerChrome(title){
  $('pageTitle').textContent = title;
  ['homeBtn','toolsRow','legTabs','controls','footer'].forEach(id => setHidden(id, true));
}
// 여행 화면: 도구를 보이고 필터는 "장소" 탭일 때만 보인다.
function showAppChrome(){
  ['homeBtn','toolsRow','footer'].forEach(id => setHidden(id, false));
  setHidden('controls', APP.view !== 'category');
}
function showLoading(){
  $('main').innerHTML = `<div class="empty">불러오는 중…</div>`;
}
function emptyStateHtml(message, buttonAct, buttonLabel){
  return `<div class="empty">${message}${buttonAct ? `<button class="mbtn primary" data-act="${buttonAct}">${esc(buttonLabel)}</button>` : ''}</div>`;
}
function showErrorScreen(err){
  $('main').innerHTML = emptyStateHtml(`데이터를 불러오지 못했어요.<br>${esc(err.message || err)}`, 'reload', '다시 시도');
}
function showNoticeScreen(title, message, buttonAct, buttonLabel){
  showPickerChrome(title);
  $('main').innerHTML = emptyStateHtml(message, buttonAct, buttonLabel);
}

/* ---------- 레그/카테고리 탭 ---------- */
function renderLegTabs(){
  const el = $('legTabs');
  const tripLegs = APP.legs.filter(l => l.trip_id === APP.trip).sort((a,b) => Number(a.order) - Number(b.order));
  el.hidden = tripLegs.length <= 1;
  el.innerHTML = tripLegs.length > 1 ? tripLegs.map(l =>
    `<button class="legtab ${l.leg_id === APP.leg ? 'active' : ''}" data-act="goLeg" data-id="${esc(l.leg_id)}">${esc(l.name)}</button>`
  ).join('') : '';
}
function buildCategoryLabels(rows){
  const map = {};
  rows.forEach(r => {
    if(r.cat_id) map[r.cat_id] = { label: r.label || r.cat_id, order: Number(r.order) || 999 };
  });
  return map;
}
// 장소 탭 범위 선택 (일정이 2개 이상인 여행에서만): 이 일정에 배정된 곳 / 여행 전체
function renderScopeTabs(){
  const el = $('scopeTabs');
  const multi = APP.legs.filter(l => l.trip_id === APP.trip).length > 1;
  el.hidden = !multi;
  if(!multi) return;
  const legName = APP.legInfo ? APP.legInfo.name : '이 일정';
  const tabs = [{id:'leg', label:`${legName} ${legPlaces().length}곳`}, {id:'all', label:`여행 전체 ${APP.places.length}곳`}];
  el.innerHTML = tabs.map(t => `<button class="cattab scope ${APP.scope === t.id ? 'active' : ''}" data-act="setScope" data-id="${t.id}">${esc(t.label)}</button>`).join('');
}
function renderCatTabs(){
  const used = [...new Set(visiblePlaces().flatMap(p => p.categories))];
  const order = id => CATEGORY_LABELS[id] ? CATEGORY_LABELS[id].order : 999;
  used.sort((a,b) => order(a) - order(b));
  const cats = [{id:'all', label:'전체'}, ...used.map(id => ({id, label: catLabel(id)}))];
  $('catTabs').innerHTML = cats.map(c =>
    `<button class="cattab ${APP.category === c.id ? 'active' : ''}" data-act="setCategory" data-id="${esc(c.id)}">${esc(c.label)}</button>`
  ).join('');
}

/* ---------- 선택 화면 ---------- */
function loginCardHtml(desc){
  return `<button class="card picker-card login-card" data-act="login">
      <h3>로그인하기</h3><span class="desc">${esc(desc)}</span></button>`;
}
function showLoginGate(title, desc){
  showPickerChrome(title);
  $('main').innerHTML = loginCardHtml(desc);
}
function renderTripCards(trips){
  const banner = CURRENT_USER ? '' : loginCardHtml('로그인하면 내가 접근 가능한 여행만 모아보고, 체크·순서변경도 할 수 있어요.');
  if(!trips.length){
    $('main').innerHTML = banner + emptyStateHtml('볼 수 있는 여행이 없어요.<br>로그인한 계정에 허용된 여행이 있는지, 구글 시트의 Trips 탭을 확인해주세요.');
    return;
  }
  $('main').innerHTML = banner + trips.map(t => {
    const dateRange = t.start_date && t.end_date ? `${t.start_date} ~ ${t.end_date}` : (t.start_date || '');
    return `<button class="card picker-card" data-act="openTrip" data-id="${esc(t.trip_id)}">
      <h3>${esc(t.name)}</h3>
      ${dateRange ? `<span class="desc">${esc(dateRange)}</span>` : ''}
      ${t.base_name ? `<span class="desc">기준지: ${esc(t.base_name)}</span>` : ''}
    </button>`;
  }).join('');
}
function renderLegCards(legs){
  const sorted = legs.slice().sort((a,b) => Number(a.order) - Number(b.order));
  $('main').innerHTML = sorted.map(l =>
    `<button class="card picker-card" data-act="openLeg" data-id="${esc(l.leg_id)}"><h3>${esc(l.name)}</h3></button>`
  ).join('');
}

/* ---------- 장소 탭 ---------- */
function openBadgeHtml(open){
  if(open === null) return `<span class="badge unknown">시간 정보 없음</span>`;
  return open ? `<span class="badge open">영업중</span>` : `<span class="badge closed">영업종료</span>`;
}
function placeCardHtml(p, base, now){
  const inTimeline = APP.order.includes(p.id);
  const links = mapLinks(p);
  const catPills = p.categories.map(c => `<span class="cat-pill">${esc(catLabel(c))}</span>`).join('');
  const others = APP.scope === 'all' && !p.legs.includes(APP.leg) ? otherLegNames(p) : [];
  const legBadge = APP.scope === 'all' && !p.legs.includes(APP.leg) ? `<span class="cat-pill">${others.length ? '배정: ' + esc(others.join(', ')) : '미배정'}</span>` : '';
  const tagHtml = p.tags.map(t => `<span class="tag ${t.includes('주의') || t.includes('확인필요') ? 'flag' : ''}">${esc(t)}</span>`).join('');
  return `
    <div class="card ${inTimeline ? 'added' : ''}">
      <div class="card-top"><h3>${esc(p.name)}</h3>${catPills}${legBadge}${openBadgeHtml(isOpenNow(p, now))}</div>
      <div class="tags">${tagHtml}</div>
      <div class="desc">${esc(p.desc)}</div>
      <div class="info">
        <span><b>영업시간</b> ${esc(hoursLabel(p))}</span>
        <span><b>${esc(base.name)}에서</b> ${esc(fmtTravel(haversine(base, p)))}</span>
        <span><b>내 위치에서</b> ${APP.userLoc ? esc(fmtTravel(haversine(APP.userLoc, p))) : '위치확인 필요'}</span>
      </div>
      <div class="actions">
        <a class="abtn naver" href="${esc(links.naver)}" target="_blank" rel="noopener">네이버지도</a>
        <a class="abtn kakao" href="${esc(links.kakao)}" target="_blank" rel="noopener">카카오맵</a>
      </div>
      <div class="addRow">
        <span>${inTimeline ? '코스에 포함됨' : '아직 미포함'}</span>
        <button class="addbtn ${inTimeline ? 'on' : ''}" data-act="toggleTimeline" data-id="${esc(p.id)}">${inTimeline ? '✓ 추가됨' : '+ 코스 추가'}</button>
      </div>
    </div>`;
}
function renderCategory(){
  const now = new Date(), base = getBase();
  setHidden('locRadiusGroup', !APP.userLoc);
  let list = visiblePlaces().filter(p => APP.category === 'all' || p.categories.includes(APP.category));
  list = list.filter(p => APP.baseRadius === 0 || haversine(base, p) <= APP.baseRadius);
  if(APP.userLoc) list = list.filter(p => APP.locRadius === 0 || haversine(APP.userLoc, p) <= APP.locRadius);
  $('filterCount').textContent = `표시 중 ${list.length}곳`;
  if(!APP.places.length){
    $('main').innerHTML = emptyStateHtml('아직 등록된 장소가 없어요.');
  }else if(!visiblePlaces().length){
    $('main').innerHTML = emptyStateHtml('이 일정에 배정된 장소가 없어요.<br>위의 "여행 전체"에서 골라 코스에 추가해보세요.');
  }else if(!list.length){
    $('main').innerHTML = emptyStateHtml('조건에 맞는 장소가 없어요.<br>반경이나 카테고리를 바꿔보세요.');
  }else{
    $('main').innerHTML = list.map(p => placeCardHtml(p, base, now)).join('');
  }
}

/* ---------- 코스 탭 ---------- */
const ICON_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
function timelineCardHtml(id, idx, base){
  const p = byId(id);
  if(!p) return '';
  const done = APP.done[id];
  const eid = esc(id), name = esc(p.name);
  return `
    <div class="tcard ${done ? 'done' : ''}">
      <div class="tcol">
        <button class="tbtn" data-act="moveUp" data-id="${eid}" aria-label="${name} 위로" ${idx === 0 ? 'disabled' : ''}>▲</button>
        <button class="tbtn" data-act="moveDown" data-id="${eid}" aria-label="${name} 아래로" ${idx === APP.order.length-1 ? 'disabled' : ''}>▼</button>
      </div>
      <div class="tbody">
        <div class="tname"><span class="tcat">${esc(catLabel(p.categories[0]))}</span> ${name}</div>
        <div class="tsub">${done ? `${esc(done)} 완료` : `${esc(base.name)} 기준 ${esc(fmtTravel(haversine(base, p)))}`}</div>
      </div>
      <div class="tcol">
        <button class="tbtn done ${done ? 'on' : ''}" data-act="toggleDone" data-id="${eid}" role="checkbox" aria-checked="${done ? 'true' : 'false'}" aria-label="${name} 완료 체크">✓</button>
        <button class="tbtn" data-act="removeFromTimeline" data-id="${eid}" aria-label="${name} 코스에서 삭제">${ICON_TRASH}</button>
      </div>
    </div>`;
}
function renderTimeline(){
  const base = getBase();
  let html = '';
  if(APP.userLoc){
    const remaining = APP.order.filter(id => !APP.done[id]).map(byId).filter(Boolean);
    if(remaining.length){
      html += `<div class="loc-summary"><div class="loc-summary-title">현재 위치 기준</div>
        ${remaining.map(p => `<div class="loc-summary-item">${esc(p.name)} · ${esc(fmtLocEta(haversine(APP.userLoc, p)))}</div>`).join('')}</div>`;
    }
  }
  if(!APP.places.length){
    $('main').innerHTML = emptyStateHtml('아직 등록된 장소가 없어요.');
  }else if(!APP.order.length){
    $('main').innerHTML = html + emptyStateHtml('아직 코스에 추가된 장소가 없어요.<br>"장소" 탭에서 원하는 곳을 추가해보세요.');
  }else{
    $('main').innerHTML = html + routeMapHtml() + APP.order.map((id, idx) => timelineCardHtml(id, idx, base)).join('');
  }
}
function fmtLocEta(km){
  return km < SAME_PLACE_KM ? '바로 근처' : `차량 약 ${estimateTravel(km).carMin}분`;
}

function render(){ APP.view === 'category' ? renderCategory() : renderTimeline(); }
