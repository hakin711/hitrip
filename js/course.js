/* 코스 편집 동작: 추가·삭제·순서 변경·완료 체크.
   화면에는 즉시 반영(낙관적 업데이트)하고, 서버 전송은 outbox에 맡긴다. */

function syncOrder(){
  if(DEMO_MODE){ saveDemoLocal(); return; }
  enqueue({action:'setOrder', trip_id:APP.trip, leg_id:APP.leg, order:APP.order.slice()});
}
function syncDone(id){
  if(DEMO_MODE){ saveDemoLocal(); return; }
  enqueue({action:'toggleDone', trip_id:APP.trip, leg_id:APP.leg, place_id:id, done_at: APP.done[id] || ''});
}

function removeFromTimeline(id){
  const i = APP.order.indexOf(id);
  if(i < 0) return;
  // 이미 완료 체크한 곳을 지우면 완료 기록까지 사라지므로 한 번 확인한다
  if(APP.done[id] && !confirm('완료 표시한 장소예요. 코스에서 삭제하면 완료 기록도 사라져요. 삭제할까요?')) return;
  APP.order.splice(i, 1);
  delete APP.done[id];
  // 이 장소의 대기 중인 완료 토글이 남아 있으면, 순서 변경 뒤에 실행돼 삭제한 장소가 되살아나므로 버린다
  if(!DEMO_MODE) outboxDrop(outboxKey({action:'toggleDone', trip_id:APP.trip, leg_id:APP.leg, place_id:id}));
  render();
  syncOrder();
}
function addToTimeline(id){
  if(APP.order.includes(id)) return;
  APP.order.push(id);
  render();
  syncOrder();
}
function toggleTimeline(id){
  if(APP.order.includes(id)) removeFromTimeline(id);
  else addToTimeline(id);
}
function moveItem(id, dir){
  const i = APP.order.indexOf(id), j = i + dir;
  if(i < 0 || j < 0 || j >= APP.order.length) return;
  [APP.order[i], APP.order[j]] = [APP.order[j], APP.order[i]];
  render();
  syncOrder();
}
function toggleDone(id){
  if(APP.done[id]) delete APP.done[id];
  else APP.done[id] = nowHHMM();
  render();
  syncDone(id);
}
