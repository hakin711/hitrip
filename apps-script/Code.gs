/**
 * hitrip 여행 가이드 앱 — 쓰기 전용 웹앱.
 * 이 스크립트는 구글 시트에 "컨테이너 바인딩"으로 연결해서 사용합니다.
 * (시트 메뉴 확장 프로그램 > Apps Script 로 열어서 이 코드를 붙여넣으세요.)
 *
 * 읽기는 각 탭을 "웹에 게시(CSV)"해서 index.html이 직접 fetch합니다.
 * 이 스크립트는 타임라인 순서(order_index)·완료 체크(done_at)를 State 탭에,
 * 방문 기록(만족도·재방문·예산·메모)을 VisitLog 탭에 기록합니다.
 */

const STATE_SHEET_NAME = 'State';
const HEADERS = ['trip_id', 'leg_id', 'place_id', 'order_index', 'done_at', 'updated_at'];

const VISITLOG_SHEET_NAME = 'VisitLog';
const VISITLOG_HEADERS = ['trip_id', 'leg_id', 'place_id', 'visited_at', 'satisfaction', 'revisit', 'budget', 'memo', 'logged_at'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const payload = JSON.parse(e.postData.contents);
    let result;
    if (payload.action === 'setOrder') result = handleSetOrder(payload);
    else if (payload.action === 'toggleDone') result = handleToggleDone(payload);
    else if (payload.action === 'logVisits') result = handleLogVisits(payload);
    else throw new Error('알 수 없는 action: ' + payload.action);
    return respond({ ok: true, result: result });
  } catch (err) {
    return respond({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  return respond({ ok: true, message: 'hitrip apps script is running' });
}

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getStateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(STATE_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(STATE_SHEET_NAME);
    sheet.appendRow(HEADERS);
  }
  return sheet;
}

function readStateRows(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const header = values[0];
  return values.slice(1).map(function (row, i) {
    const obj = { __row: i + 2 };
    header.forEach(function (h, idx) { obj[h] = row[idx]; });
    return obj;
  });
}

// 타임라인 추가/삭제/순서변경을 모두 이 하나의 액션으로 처리합니다.
// 클라이언트가 현재 화면의 order 배열 전체를 보내면, 기존 행을 지우고 그대로 다시 씁니다.
// (기존에 체크되어 있던 done_at은 유지됩니다.)
function handleSetOrder(payload) {
  const trip_id = payload.trip_id, leg_id = payload.leg_id, order = payload.order;
  if (!trip_id || !leg_id || !Array.isArray(order)) {
    throw new Error('setOrder requires trip_id, leg_id, order[]');
  }
  const sheet = getStateSheet();
  const rows = readStateRows(sheet);

  const doneMap = {};
  rows.forEach(function (r) {
    if (r.trip_id === trip_id && r.leg_id === leg_id && r.done_at) doneMap[r.place_id] = r.done_at;
  });

  // 기존 trip/leg 행 삭제 (뒤에서부터 지워야 인덱스가 안 밀림)
  const toDelete = rows
    .filter(function (r) { return r.trip_id === trip_id && r.leg_id === leg_id; })
    .map(function (r) { return r.__row; })
    .sort(function (a, b) { return b - a; });
  toDelete.forEach(function (rowIdx) { sheet.deleteRow(rowIdx); });

  const now = new Date().toISOString();
  const newRows = order.map(function (placeId, idx) {
    return [trip_id, leg_id, placeId, idx, doneMap[placeId] || '', now];
  });
  if (newRows.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, HEADERS.length).setValues(newRows);
  }
  return { count: newRows.length };
}

function handleToggleDone(payload) {
  const trip_id = payload.trip_id, leg_id = payload.leg_id, place_id = payload.place_id, done_at = payload.done_at;
  if (!trip_id || !leg_id || !place_id) {
    throw new Error('toggleDone requires trip_id, leg_id, place_id');
  }
  const sheet = getStateSheet();
  const rows = readStateRows(sheet);
  const now = new Date().toISOString();
  const existing = rows.find(function (r) {
    return r.trip_id === trip_id && r.leg_id === leg_id && r.place_id === place_id;
  });
  if (existing) {
    sheet.getRange(existing.__row, HEADERS.indexOf('done_at') + 1).setValue(done_at || '');
    sheet.getRange(existing.__row, HEADERS.indexOf('updated_at') + 1).setValue(now);
  } else {
    // 방어 코드: 타임라인에 없던 장소의 완료 토글이 온 경우 맨 뒤에 추가
    const sameLeg = rows.filter(function (r) { return r.trip_id === trip_id && r.leg_id === leg_id; });
    sheet.appendRow([trip_id, leg_id, place_id, sameLeg.length, done_at || '', now]);
  }
  return { ok: true };
}

function getVisitLogSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(VISITLOG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(VISITLOG_SHEET_NAME);
    sheet.appendRow(VISITLOG_HEADERS);
  }
  return sheet;
}

// 코스(완료 항목) 모달에서 입력한 만족도/재방문/예산/메모를 방문당 한 행씩 VisitLog에 추가합니다.
// 쓰기 전용 — 기존 기록을 수정하거나 다시 불러오는 기능은 없습니다.
function handleLogVisits(payload) {
  const trip_id = payload.trip_id, leg_id = payload.leg_id, entries = payload.entries;
  if (!trip_id || !leg_id || !Array.isArray(entries) || !entries.length) {
    throw new Error('logVisits requires trip_id, leg_id, entries[]');
  }
  const sheet = getVisitLogSheet();
  const now = new Date().toISOString();
  const rows = entries.map(function (en) {
    return [trip_id, leg_id, en.place_id, en.visited_at || '', en.satisfaction || '', en.revisit || '', en.budget || '', en.memo || '', now];
  });
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, VISITLOG_HEADERS.length).setValues(rows);
  return { count: rows.length };
}
