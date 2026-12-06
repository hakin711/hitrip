/* 앱 전역 상태. 값을 바꾸는 코드는 app.js·auth.js·outbox.js에만 있고, views.js는 읽기만 한다. */
const APP = {
  trip: null, leg: null, tripInfo: null, legInfo: null,
  trips: [], legs: [], categories: [], places: [],
  view: 'timeline', category: 'all', baseRadius: 0, locRadius: 0, userLoc: null,
  order: [],   // 코스에 담긴 place_id 배열(순서대로)
  done: {},    // place_id → 완료 시각 "HH:MM"
};
let CATEGORY_LABELS = {};
let CURRENT_USER = null; // {name, token, allowed_trips, loggedInAt}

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
