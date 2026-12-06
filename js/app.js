/* 진입점: 화면 라우팅(여행 선택 → 레그 선택 → 여행 화면), 클릭/입력 이벤트 위임, 쓰기 오류 처리. */

/* ===================== 이동 ===================== */
function goHome(){ location.href = location.pathname; }
function goLeg(legId){ location.href = `?trip=${encodeURIComponent(APP.trip)}&leg=${encodeURIComponent(legId)}`; }
function goTrip(tripId){ location.href = `?trip=${encodeURIComponent(tripId)}`; }
function refreshAll(){ cacheClear(); enterApp(true); }

// 로그인/로그아웃 직후 어느 화면으로 갈지 (auth.js가 호출)
function routeAfterLogin(){ if(APP.trip) enterApp(true); else init(); }
function routeAfterLogout(){ goHome(); }

// 서버가 거부한 쓰기(로그인 필요 등)를 사용자에게 알린다. (outbox.js·report.js가 호출)
function handleWriteError(e){
  const msg = String((e && e.message) || e);
  if(e && (e.kind === 'network' || e.kind === 'http')){
    toast('저장하지 못했어요. 연결을 확인하고 다시 시도해주세요.');
  }else if(msg.includes('로그인') || msg.includes('권한')){
    toast('로그인이 필요하거나 권한이 없어요.');
    openLogin();
    // 낙관적으로 반영했던 변경은 실제로 저장 안 됐으니, 서버 상태를 다시 불러와 화면을 되돌림
    if(APP.trip && APP.leg) enterApp(true);
  }else{
    toast(msg);
  }
}

/* ===================== 불러오기 ===================== */
function deriveOrderAndDone(stateRows){
  const rows = stateRows
    .filter(r => r.order_index !== '' && r.order_index != null)
    .sort((a,b) => Number(a.order_index) - Number(b.order_index));
  APP.order = rows.map(r => r.place_id).filter(id => byId(id));
  APP.done = {};
  stateRows.forEach(r => { if(r.done_at) APP.done[r.place_id] = r.done_at; });
}

// 직접 주소로 들어온 경우의 화면 차원 접근 제한. 통과하면 true.
async function passGate(trip){
  if(DEMO_MODE || !CONFIG.REQUIRE_LOGIN_TO_BROWSE) return true;
  if(CURRENT_USER && CURRENT_USER.allowed_trips == null) await refreshWhoami(); // 예전 방식으로 저장된 로그인
  if(!CURRENT_USER){
    showLoginGate('로그인이 필요해요', '로그인하면 이 여행을 볼 수 있어요.');
    return false;
  }
  if(!canAccessTrip(trip)){
    showNoticeScreen('권한이 없어요', '이 여행을 볼 수 있는 권한이 없어요.', 'home', '여행 목록으로');
    return false;
  }
  return true;
}

async function showTripPicker(){
  showPickerChrome('여행을 선택하세요');
  if(CONFIG.REQUIRE_LOGIN_TO_BROWSE && !DEMO_MODE && !CURRENT_USER){
    showLoginGate('여행을 선택하세요', '로그인하면 내가 접근 가능한 여행을 볼 수 있어요.');
    return;
  }
  showLoading();
  // 허용 여행 목록은 로그인 때 저장해 둔 값으로 바로 거르고(깜빡임 없음), 서버 확인은 뒤에서 갱신한다.
  const staleLogin = CURRENT_USER && CURRENT_USER.allowed_trips == null;
  const allTrips = await loadTab('trips').then(rows => rows.filter(t => !['0','false','FALSE'].includes(t.active)));
  if(staleLogin) await refreshWhoami();
  const draw = () => {
    if(APP.trip) return;
    if(CONFIG.REQUIRE_LOGIN_TO_BROWSE && !DEMO_MODE && !CURRENT_USER){ showTripPicker(); return; }
    renderTripCards(allTrips.filter(t => canAccessTrip(t.trip_id)));
  };
  draw();
  if(!staleLogin) refreshWhoami().then(changed => { if(changed) draw(); });
}

async function init(){
  loadUser();
  updateLoginBtn();
  setHidden('demoBanner', !DEMO_MODE);
  const {trip, leg} = getParams();
  try{
    if(!trip){ await showTripPicker(); return; }
    if(!(await passGate(trip))) return;
    const [trips, legs] = await Promise.all([loadTab('trips'), loadTab('legs')]);
    const tripInfo = trips.find(t => t.trip_id === trip);
    if(!tripInfo){ showNoticeScreen('찾을 수 없어요', '존재하지 않는 여행이에요.', 'home', '여행 목록으로'); return; }
    const tripLegs = legs.filter(l => l.trip_id === trip);
    if(!tripLegs.length){ showNoticeScreen(tripInfo.name, '이 여행에 등록된 일정(레그)이 없어요.', 'home', '여행 목록으로'); return; }
    APP.trip = trip;
    if(leg){
      if(!tripLegs.some(l => l.leg_id === leg)){
        APP.trip = null;
        showNoticeScreen(tripInfo.name, '존재하지 않는 일정이에요.', 'openTripBare', '이 여행의 일정 목록으로');
        return;
      }
      APP.leg = leg;
    }else if(tripLegs.length === 1){
      APP.leg = tripLegs[0].leg_id;
      history.replaceState(null, '', `?trip=${encodeURIComponent(trip)}&leg=${encodeURIComponent(APP.leg)}`);
    }else{
      showPickerChrome(`${tripInfo.name} · 일정 선택`);
      renderLegCards(tripLegs);
      return;
    }
    await enterApp();
  }catch(err){ showErrorScreen(err); }
}

async function enterApp(force){
  showLoading();
  showAppChrome();
  try{
    const [trips, legs, categories, places, stateRows] = await Promise.all([
      loadTab('trips', force), loadTab('legs', force), loadTab('categories', force),
      loadTab('places', force), loadState(force),
    ]);
    APP.trips = trips; APP.legs = legs;
    APP.tripInfo = trips.find(t => t.trip_id === APP.trip);
    APP.legInfo = legs.find(l => l.leg_id === APP.leg && l.trip_id === APP.trip);
    APP.categories = categories;
    CATEGORY_LABELS = buildCategoryLabels(categories);
    // 여행의 모든 장소를 담아 둔다. 한 장소는 여러 일정에 걸칠 수 있다(places.leg_id는 콤마 구분).
    // 장소 탭은 기본으로 이 일정에 배정된 곳만, "여행 전체"를 고르면 전부 보여 준다(visiblePlaces).
    APP.places = places.filter(p => p.trip_id === APP.trip).map(normalizePlace);
    deriveOrderAndDone(stateRows.filter(s => s.trip_id === APP.trip && s.leg_id === APP.leg));
    if(DEMO_MODE) loadDemoLocal(); else applyOutbox();

    const title = `${APP.tripInfo ? APP.tripInfo.name : APP.trip} · ${APP.legInfo ? APP.legInfo.name : APP.leg}`;
    $('pageTitle').textContent = title;
    document.title = title;
    $('baseLabel').textContent = `${getBase().name} 기준`;
    renderLegTabs();
    renderScopeTabs();
    renderCatTabs();
    render();
  }catch(err){ showErrorScreen(err); }
}

/* ===================== 화면 동작 ===================== */
function setView(v){
  APP.view = v;
  document.querySelectorAll('.viewtab').forEach(b => {
    const on = b.dataset.id === v;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  });
  setHidden('controls', v !== 'category');
  render();
}
function setCategory(c){
  APP.category = c;
  document.querySelectorAll('#catTabs .cattab').forEach(b => b.classList.toggle('active', b.dataset.id === c));
  render();
}
function setScope(scope){
  APP.scope = scope;
  APP.category = 'all';
  renderScopeTabs();
  renderCatTabs();
  render();
}
function setRadius(key, valueId, v){
  APP[key] = v >= 50 ? 0 : v;
  $(valueId).textContent = v >= 50 ? '전체' : `${v}km`;
  render();
}
function requestLocation(){
  if(!navigator.geolocation){ toast('이 브라우저는 위치 확인을 지원하지 않아요.'); return; }
  const btn = $('locBtn');
  btn.classList.add('loading');
  navigator.geolocation.getCurrentPosition(
    pos => {
      APP.userLoc = {lat: pos.coords.latitude, lng: pos.coords.longitude};
      btn.classList.remove('loading');
      render();
    },
    () => {
      btn.classList.remove('loading');
      toast('위치 권한을 허용하면 근처 필터와 거리 확인을 쓸 수 있어요.');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
  );
}

/* ===================== 이벤트 위임 =====================
   모든 클릭은 data-act="이름" (+ data-id) 로 선언하고 여기서 한곳에서 처리한다. */
const ACTIONS = {
  // 헤더
  home: goHome, reload: () => location.reload(), refresh: refreshAll, locate: requestLocation,
  report: openReport, login: onLoginBtnClick, setView,
  // 선택 화면·탭
  setScope, openTrip: goTrip, openTripBare: () => goTrip(getParams().trip), openLeg: goLeg, goLeg, setCategory,
  // 코스
  toggleTimeline, removeFromTimeline, toggleDone, toggleMap,
  moveUp: id => moveItem(id, -1), moveDown: id => moveItem(id, 1),
  // 모달
  closeLogin, closeReport, copyReport, saveVisitLog,
};

function openLeg(legId){
  location.href = `?trip=${encodeURIComponent(getParams().trip)}&leg=${encodeURIComponent(legId)}`;
}

function bindEvents(){
  $('appVersion').textContent = `버전 ${APP_VERSION}`;
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if(el && ACTIONS[el.dataset.act]){ ACTIONS[el.dataset.act](el.dataset.id, el); return; }
    // 모달 바깥(어두운 배경)을 누르면 닫기
    if(e.target.classList && e.target.classList.contains('overlay')) e.target.classList.remove('show');
  });
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape') document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
  });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); submitLogin(); });
  $('showCode').addEventListener('change', e => setCodeVisible(e.target.checked));
  $('radiusSlider').addEventListener('input', e => setRadius('baseRadius', 'radiusValue', Number(e.target.value)));
  $('locRadiusSlider').addEventListener('input', e => setRadius('locRadius', 'locRadiusValue', Number(e.target.value)));
}

bindEvents();
startOutboxWorker();
init();
