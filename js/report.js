/* 여행기록 모달: 완료한 장소별 만족도·재방문·예산·메모 입력, VisitLog 저장/불러오기, 카톡용 텍스트 복사. */

function doneSorted(){
  return Object.keys(APP.done)
    .map(id => ({id, place: byId(id), time: APP.done[id]}))
    .filter(x => x.place)
    .sort((a,b) => a.time.localeCompare(b.time));
}
function reportItemHtml(x){
  return `
    <div class="r-item" data-place="${esc(x.id)}" data-time="${esc(x.time)}">
      <span class="r-time">${esc(x.time)}</span><span class="r-name">${esc(x.place.name)}</span><span class="r-saved" hidden>저장됨</span>
      <div class="r-form">
        <div><label>만족도</label>
          <select class="rf-satisfaction">
            <option value="">-</option>
            ${[1,2,3,4,5].map(n => `<option value="${n}">${n}</option>`).join('')}
          </select>
        </div>
        <div><label>예산(원)</label><input class="rf-budget" type="number" min="0" inputmode="numeric" placeholder="0"></div>
        <div class="r-memo"><label>메모</label><input class="rf-memo" type="text" placeholder="메모"></div>
        <label class="r-revisit"><input class="rf-revisit" type="checkbox"> 재방문 의사 있음</label>
      </div>
    </div>`;
}

function openReport(){
  $('reportTitle').textContent = `${APP.legInfo ? APP.legInfo.name : ''} 여행기록`;
  const items = doneSorted();
  if(!items.length){
    $('reportBody').innerHTML = `<p style="text-align:center;color:var(--muted);padding:16px 0;">아직 완료 표시한 곳이 없어요.<br>코스에서 ✓ 버튼을 눌러보세요.</p>`;
    setHidden('saveVisitLogBtn', true);
  }else{
    $('reportBody').innerHTML = `<p><b>총 ${items.length}곳</b> 다녀왔어요.</p>` + items.map(reportItemHtml).join('');
    setHidden('saveVisitLogBtn', false);
    prefillMyVisits();
  }
  $('reportModal').classList.add('show');
}
function closeReport(){ $('reportModal').classList.remove('show'); }

function reportItemEl(placeId){
  return Array.from(document.querySelectorAll('#reportBody .r-item')).find(el => el.dataset.place === placeId);
}
function markSaved(el){ el.querySelector('.r-saved').hidden = false; }

// 이전에 저장한 내 기록을 불러와 비어 있는 칸에 채운다. 로그인 전·오프라인·구버전 서버면 조용히 건너뜀.
async function prefillMyVisits(){
  if(DEMO_MODE) return;
  try{
    const data = await postAction({action:'getMyVisits', trip_id:APP.trip, leg_id:APP.leg});
    ((data.result && data.result.entries) || []).forEach(en => {
      const el = reportItemEl(en.place_id);
      if(!el) return;
      const sat = el.querySelector('.rf-satisfaction'), bud = el.querySelector('.rf-budget'),
            memo = el.querySelector('.rf-memo'), rev = el.querySelector('.rf-revisit');
      if(!sat.value) sat.value = en.satisfaction;
      if(!bud.value) bud.value = en.budget;
      if(!memo.value) memo.value = en.memo;
      if(!rev.checked) rev.checked = en.revisit === 'Y';
      markSaved(el);
    });
  }catch(e){ /* 불러오기는 부가 기능 */ }
}

async function saveVisitLog(){
  const items = Array.from(document.querySelectorAll('#reportBody .r-item'));
  if(!items.length) return;
  if(DEMO_MODE){ toast('데모 모드에서는 방문 기록이 저장되지 않아요. 시트 연결 후 이용해주세요.'); return; }
  const entries = items.map(el => ({
    place_id: el.dataset.place,
    visited_at: el.dataset.time,
    satisfaction: el.querySelector('.rf-satisfaction').value,
    revisit: el.querySelector('.rf-revisit').checked ? 'Y' : '',
    budget: el.querySelector('.rf-budget').value,
    memo: el.querySelector('.rf-memo').value,
  }));
  const btn = $('saveVisitLogBtn');
  btn.disabled = true;
  try{
    const data = await postAction({action:'logVisits', trip_id:APP.trip, leg_id:APP.leg, entries});
    items.forEach(markSaved);
    const r = data.result || {};
    toast(r.updated ? `방문 기록을 저장했어요 (새로 ${r.added}곳, 수정 ${r.updated}곳).` : '방문 기록이 저장됐어요.');
  }catch(e){ handleWriteError(e); }
  finally{ btn.disabled = false; }
}

function reportText(){
  const items = doneSorted();
  const title = `${APP.tripInfo ? APP.tripInfo.name : ''} ${APP.legInfo ? APP.legInfo.name : ''}`.trim();
  let text = `[${title} 여행기록]\n총 ${items.length}곳 방문 완료\n\n`;
  let total = 0;
  items.forEach(x => {
    const el = reportItemEl(x.id);
    const budget = el ? Number(el.querySelector('.rf-budget').value) || 0 : 0;
    total += budget;
    text += `• ${x.time} - ${x.place.name}${budget ? ` (${budget.toLocaleString()}원)` : ''}\n`;
  });
  if(total > 0) text += `\n총 예산: ${total.toLocaleString()}원\n`;
  return text;
}
function copyReport(){
  if(!doneSorted().length){ toast('완료 표시한 곳이 없어 복사할 내용이 없어요.'); return; }
  navigator.clipboard.writeText(reportText()).then(
    () => toast('복사됐어요! 카카오톡에 붙여넣어 공유해보세요.'),
    () => toast('복사에 실패했어요. 직접 선택해서 복사해주세요.')
  );
}
