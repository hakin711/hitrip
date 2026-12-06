/* 코스 변경(setOrder/toggleDone) 전송 대기열.
   변경을 localStorage에 먼저 저장하고 한 건씩 순서대로 보낸다 → 연타해도 도착 순서가 뒤바뀌지 않고,
   오프라인이어도 변경이 사라지지 않는다. 같은 대상의 변경은 최신 것 하나로 합친다. */
const OUTBOX_KEY = 'htrip_outbox';
const OUTBOX_RETRY_MS = 30*1000;
let outboxFlushing = false;

function outboxLoad(){
  try{ return JSON.parse(localStorage.getItem(OUTBOX_KEY)) || []; }catch(e){ return []; }
}
function outboxSave(list){
  try{ localStorage.setItem(OUTBOX_KEY, JSON.stringify(list)); }catch(e){}
  updateSyncBanner();
}
function outboxKey(p){
  return p.action === 'setOrder' ? `o|${p.trip_id}|${p.leg_id}` : `d|${p.trip_id}|${p.leg_id}|${p.place_id}`;
}
function outboxDrop(key){ outboxSave(outboxLoad().filter(op => op.key !== key)); }
function updateSyncBanner(){
  const el = document.getElementById('syncBanner');
  if(!el) return;
  const n = outboxLoad().length;
  el.hidden = !n;
  el.textContent = n ? `동기화 대기 ${n}건 — 연결되면 자동으로 다시 보내요` : '';
}

function enqueue(payload){
  const list = outboxLoad();
  const op = {key: outboxKey(payload), payload};
  // 같은 대상의 이전 변경은 최신 것으로 교체(자리 유지: 다른 변경과의 전송 순서를 보존)
  const i = list.findIndex(o => o.key === op.key);
  if(i >= 0) list[i] = op; else list.push(op);
  outboxSave(list);
  flushOutbox().then(ok => {
    if(ok === false) toast('연결이 불안정해요. 연결되면 자동으로 다시 보낼게요.');
  });
}

// 반환: true=큐 비움, false=재시도 필요(네트워크 문제), undefined=이미 전송 중
async function flushOutbox(){
  if(outboxFlushing || DEMO_MODE) return undefined;
  outboxFlushing = true;
  try{
    for(;;){
      const op = outboxLoad()[0];
      if(!op) return true;
      try{
        await postAction(op.payload);
      }catch(e){
        if(e.kind === 'server'){ outboxDrop(op.key); handleWriteError(e); continue; } // 서버가 거부: 재시도 무의미
        return false;
      }
      // 전송 중에 같은 대상이 더 최신으로 교체됐으면 그건 남겨 둔다
      const cur = outboxLoad();
      if(cur[0] && cur[0].key === op.key && JSON.stringify(cur[0].payload) === JSON.stringify(op.payload)){
        outboxSave(cur.slice(1));
      }
    }
  }finally{
    outboxFlushing = false;
  }
}

// 서버에서 읽은 상태 위에 아직 못 보낸 변경을 덧입힌다 (새로고침해도 내 변경이 사라지지 않게)
function applyOutbox(){
  outboxLoad().forEach(({payload: p}) => {
    if(p.trip_id !== APP.trip || p.leg_id !== APP.leg) return;
    if(p.action === 'setOrder'){
      APP.order = p.order.filter(id => byId(id));
      Object.keys(APP.done).forEach(id => { if(!APP.order.includes(id)) delete APP.done[id]; });
    }else if(p.action === 'toggleDone' && byId(p.place_id)){
      if(p.done_at){
        APP.done[p.place_id] = p.done_at;
        if(!APP.order.includes(p.place_id)) APP.order.push(p.place_id); // 서버도 타임라인에 없으면 맨 뒤에 추가
      }else delete APP.done[p.place_id];
    }
  });
}

function startOutboxWorker(){
  updateSyncBanner();
  flushOutbox();
  window.addEventListener('online', () => flushOutbox());
  setInterval(() => { if(outboxLoad().length) flushOutbox(); }, OUTBOX_RETRY_MS);
}
