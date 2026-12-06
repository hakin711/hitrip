/* 앱 전역 상태. 값을 바꾸는 코드는 app.js·auth.js·outbox.js에만 있고, views.js는 읽기만 한다. */
const APP = {
  trip: null, leg: null, tripInfo: null, legInfo: null,
  trips: [], legs: [], categories: [], places: [],
  view: 'timeline', category: 'all', baseRadius: 0, locRadius: 0, userLoc: null,
  scope: 'leg', // 장소 탭 범위: 'leg'=이 일차에 배정된 장소, 'all'=이 여행의 모든 장소
  order: [],   // 코스에 담긴 place_id 배열(순서대로)
  done: {},    // place_id → 완료 시각 "HH:MM"
};
let CATEGORY_LABELS = {};
let CURRENT_USER = null; // {name, token, allowed_trips, loggedInAt}

// 장소 탭에 보여 줄 장소들. APP.places는 여행 전체이고, 코스에는 그중 어느 것이든 담을 수 있다.
function legPlaces(){ return APP.places.filter(p => p.legs.includes(APP.leg)); }
function visiblePlaces(){ return APP.scope === 'all' ? APP.places : legPlaces(); }
// 이 장소가 배정된 다른 일정 이름들(후보 목록 'list'는 제외)
function otherLegNames(p){
  return p.legs.filter(id => id !== APP.leg && id !== 'list')
    .map(id => { const l = APP.legs.find(x => x.leg_id === id && x.trip_id === APP.trip); return l ? l.name : id; });
}
function byId(id){ return APP.places.find(p => p.id === id); }
function catLabel(id){ return CATEGORY_LABELS[id] ? CATEGORY_LABELS[id].label : id; }
function getBase(){
  const li = APP.legInfo, ti = APP.tripInfo;
  if(li && li.base_lat && li.base_lng) return {lat:Number(li.base_lat), lng:Number(li.base_lng), name: li.base_name || (ti && ti.base_name) || '기준지'};
  if(ti && ti.base_lat && ti.base_lng) return {lat:Number(ti.base_lat), lng:Number(ti.base_lng), name: ti.base_name || '기준지'};
  return {lat:0, lng:0, name:'기준지'};
}
function getParams(){
  const p = new URLSearchParams(location.search);
  return {trip: p.get('trip'), leg: p.get('leg')};
}
