/**
 * hitrip 여행 가이드 앱 — 쓰기 전용 웹앱.
 * 이 스크립트는 구글 시트에 "컨테이너 바인딩"으로 연결해서 사용합니다.
 * (시트 메뉴 확장 프로그램 > Apps Script 로 열어서 이 코드를 붙여넣으세요.)
 *
 * 읽기는 각 탭을 "웹에 게시(CSV)"해서 index.html이 직접 fetch합니다.
 * 이 스크립트는 타임라인 순서(order_index)·완료 체크(done_at)를 State 탭에,
 * 방문 기록(만족도·재방문·예산·메모)을 VisitLog 탭에 기록합니다.
 * addTrip/addLeg/addPlace/addUser와 updateTrip/updatePlace/updateUser는 관리자 전용 — 스크립트 속성의 ADMIN_SECRET과 일치해야 동작합니다.
 * (프로젝트 설정 → 스크립트 속성에서 직접 등록, 소스코드에는 절대 하드코딩하지 않습니다.)
 *
 * 코스 추가/순서변경/완료체크(setOrder/toggleDone)는 로그인 여부와 무관하게 항상 열려있습니다.
 * 방문 기록 저장·조회(logVisits/getMyVisits)만 로그인을 확인합니다 — Users 탭이 비어있으면 이것도 오픈(하위호환),
 * 채워지면 그 즉시 로그인해야 저장되고 VisitLog에 user_name이 함께 기록됩니다.
 * Users 탭은 토큰이 그대로 노출되므로 "웹에 게시" 절대 금지 — Apps Script에서만 읽습니다.
 */

const STATE_SHEET_NAME = 'State';
const HEADERS = ['trip_id', 'leg_id', 'place_id', 'order_index', 'done_at', 'updated_at'];

const VISITLOG_SHEET_NAME = 'VisitLog';
const VISITLOG_HEADERS = ['trip_id', 'leg_id', 'place_id', 'visited_at', 'satisfaction', 'revisit', 'budget', 'memo', 'logged_at', 'user_name', 'updated_at'];

// 시트가 값을 시간/숫자로 자동 변환하지 않도록 텍스트 서식으로 고정할 컬럼
// (영업시간 "09:30"의 앞자리 0, 토큰 "007123" 등이 지워지는 것을 막음)
const TEXT_COLUMNS = ['hours_open', 'hours_close', 'hours_closed_days', 'token'];

const USERS_SHEET_NAME = 'Users';
const USERS_HEADERS = ['user_name', 'token', 'allowed_trips', 'active'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const payload = JSON.parse(e.postData.contents);
    let result;
    if (payload.action === 'setOrder') result = handleSetOrder(payload);
    else if (payload.action === 'toggleDone') result = handleToggleDone(payload);
    else if (payload.action === 'logVisits') result = handleLogVisits(payload);
    else if (payload.action === 'getMyVisits') result = handleGetMyVisits(payload);
    else if (payload.action === 'addTrip') result = handleAddTrip(payload);
    else if (payload.action === 'addPlace') result = handleAddPlace(payload);
    else if (payload.action === 'addUser') result = handleAddUser(payload);
    else if (payload.action === 'updateUser') result = handleUpdateUser(payload);
    else if (payload.action === 'addLeg') result = handleAddLeg(payload);
    else if (payload.action === 'updateTrip') result = handleUpdateTrip(payload);
    else if (payload.action === 'updatePlace') result = handleUpdatePlace(payload);
    else if (payload.action === 'whoami') result = handleWhoami(payload);
    else throw new Error('알 수 없는 action: ' + payload.action);
    return respond({ ok: true, result: result });
  } catch (err) {
    return respond({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// GET ?action=state&trip_id=..&leg_id=.. → 해당 레그의 State 행(순서·완료 체크)을 JSON으로 반환.
// "웹에 게시" CSV는 구버전/신버전이 섞여 내려올 수 있어서, 변경이 잦은 State만 이 경로로 직접 읽습니다.
// (State는 이미 CSV로 공개된 데이터라 노출 범위는 달라지지 않습니다.)
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'state') {
    try {
      return respond({ ok: true, rows: readStateRows(p.trip_id || '', p.leg_id || '') });
    } catch (err) {
      return respond({ ok: false, error: String(err) });
    }
  }
  return respond({ ok: true, message: 'hitrip apps script is running' });
}

function readStateRows(tripId, legId) {
  const rows = readSheetRows(getStateSheet());
  return rows
    .filter(function (r) {
      return String(r.trip_id) === tripId && (!legId || String(r.leg_id) === legId);
    })
    .map(function (r) {
      return {
        trip_id: String(r.trip_id),
        leg_id: String(r.leg_id),
        place_id: String(r.place_id),
        order_index: r.order_index,
        done_at: r.done_at instanceof Date ? Utilities.formatDate(r.done_at, Session.getScriptTimeZone(), 'HH:mm') : String(r.done_at || ''),
        updated_at: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || '')
      };
    });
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

function readSheetRows(sheet) {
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
  const rows = readSheetRows(sheet);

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
    const startRow = sheet.getLastRow() + 1;
    // done_at은 "14:23" 같은 문자열인데, 시트가 이걸 시간으로 자동 인식해서
    // 날짜 서식을 씌워버리는 걸 막기 위해 값을 쓰기 전에 셀 서식을 텍스트로 고정합니다.
    sheet.getRange(startRow, HEADERS.indexOf('done_at') + 1, newRows.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 1, newRows.length, HEADERS.length).setValues(newRows);
  }
  return { count: newRows.length };
}

function handleToggleDone(payload) {
  const trip_id = payload.trip_id, leg_id = payload.leg_id, place_id = payload.place_id, done_at = payload.done_at;
  if (!trip_id || !leg_id || !place_id) {
    throw new Error('toggleDone requires trip_id, leg_id, place_id');
  }
  const sheet = getStateSheet();
  const rows = readSheetRows(sheet);
  const now = new Date().toISOString();
  const existing = rows.find(function (r) {
    return r.trip_id === trip_id && r.leg_id === leg_id && r.place_id === place_id;
  });
  if (existing) {
    sheet.getRange(existing.__row, HEADERS.indexOf('done_at') + 1).setNumberFormat('@').setValue(done_at || '');
    sheet.getRange(existing.__row, HEADERS.indexOf('updated_at') + 1).setValue(now);
  } else {
    // 방어 코드: 타임라인에 없던 장소의 완료 토글이 온 경우 맨 뒤에 추가
    const sameLeg = rows.filter(function (r) { return r.trip_id === trip_id && r.leg_id === leg_id; });
    sheet.appendRow([trip_id, leg_id, place_id, sameLeg.length, done_at || '', now]);
    const newRow = sheet.getLastRow();
    sheet.getRange(newRow, HEADERS.indexOf('done_at') + 1).setNumberFormat('@').setValue(done_at || '');
  }
  return { ok: true };
}

function getVisitLogSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(VISITLOG_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(VISITLOG_SHEET_NAME);
    sheet.appendRow(VISITLOG_HEADERS);
    return sheet;
  }
  // 기존에 만들어둔 VisitLog 탭에 빠진 컬럼(user_name, updated_at 등)은 자동으로 끝에 추가(수동 수정 불필요)
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  VISITLOG_HEADERS.forEach(function (h) {
    if (header.indexOf(h) < 0) {
      header.push(h);
      sheet.getRange(1, header.length).setValue(h);
    }
  });
  return sheet;
}

// 시트의 실제 헤더 순서대로 행 배열을 만든다 (컬럼 순서가 코드 상수와 달라도 안전).
function rowByHeader(header, obj) {
  return header.map(function (h) { return obj[h] != null ? obj[h] : ''; });
}

// 이 사용자의 이 여행·레그 방문 기록 (사용자별로 격리: 다른 사람 기록은 반환하지 않음)
function ownVisitRows(sheet, userName, tripId, legId) {
  return readSheetRows(sheet).filter(function (r) {
    return String(r.user_name || '') === userName && String(r.trip_id) === tripId && String(r.leg_id) === legId;
  });
}

// 코스(완료 항목) 모달에서 입력한 만족도/재방문/예산/메모를 VisitLog에 저장합니다.
// (사용자, trip, leg, place) 기준으로 이미 있으면 그 행을 갱신하고, 없으면 새 행을 추가합니다.
// 같은 장소를 다시 저장해도 행이 늘어나지 않습니다.
function handleLogVisits(payload) {
  const trip_id = payload.trip_id, leg_id = payload.leg_id, entries = payload.entries;
  if (!trip_id || !leg_id || !Array.isArray(entries) || !entries.length) {
    throw new Error('logVisits requires trip_id, leg_id, entries[]');
  }
  const userName = checkUserToken(payload, trip_id);
  const sheet = getVisitLogSheet();
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const timeCol = header.indexOf('visited_at') + 1; // "12:00"을 시간으로 자동 변환하지 못하게 이 열만 텍스트 고정
  const existing = {};
  ownVisitRows(sheet, userName, trip_id, leg_id).forEach(function (r) { existing[r.place_id] = r; });

  const now = new Date().toISOString();
  const fresh = [];
  let updated = 0;
  entries.forEach(function (en) {
    const rec = {
      trip_id: trip_id, leg_id: leg_id, place_id: en.place_id,
      visited_at: en.visited_at || '', satisfaction: en.satisfaction || '', revisit: en.revisit || '',
      budget: en.budget || '', memo: en.memo || '', user_name: userName, updated_at: now,
    };
    const old = existing[en.place_id];
    if (old) {
      rec.logged_at = old.logged_at; // 최초 기록 시각은 유지
      sheet.getRange(old.__row, timeCol).setNumberFormat('@');
      sheet.getRange(old.__row, 1, 1, header.length).setValues([rowByHeader(header, rec)]);
      updated++;
    } else {
      rec.logged_at = now;
      fresh.push(rowByHeader(header, rec));
    }
  });
  if (fresh.length) {
    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, timeCol, fresh.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 1, fresh.length, header.length).setValues(fresh);
  }
  return { count: entries.length, added: fresh.length, updated: updated };
}

// 로그인한 본인이 이 여행·레그에 남긴 방문 기록을 돌려준다 (여행기록 모달 미리 채우기용).
function handleGetMyVisits(payload) {
  const trip_id = payload.trip_id, leg_id = payload.leg_id;
  if (!trip_id || !leg_id) throw new Error('getMyVisits requires trip_id, leg_id');
  const userName = checkUserToken(payload, trip_id);
  const sheet = getVisitLogSheet();
  const entries = ownVisitRows(sheet, userName, trip_id, leg_id).map(function (r) {
    return {
      place_id: String(r.place_id), visited_at: String(r.visited_at || ''),
      satisfaction: String(r.satisfaction || ''), revisit: String(r.revisit || ''),
      budget: String(r.budget || ''), memo: String(r.memo || ''),
    };
  });
  return { entries: entries };
}

// ===================== 로그인 확인 (Users 탭) — 방문 기록(logVisits) 전용 =====================
// Users 탭이 없거나 비어있으면 통과(오픈 모드, 하위호환).
// Users 탭에 행이 있으면 payload.user_token이 유효하고 해당 trip_id에 접근 권한이
// 있는지 검사합니다. 통과 시 user_name을 반환(로그 기록용), 오픈 모드일 땐 빈 문자열.
function checkUserToken(payload, tripId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return '';
  const match = findActiveUser(readSheetRows(sheet), payload.user_token);
  if (!match) throw new Error('로그인이 필요하거나 유효하지 않은 로그인 정보입니다.');
  const allowed = String(match.allowed_trips || '').split(',').map(function (s) { return s.trim(); });
  if (allowed.indexOf('*') < 0 && allowed.indexOf(tripId) < 0) {
    throw new Error('이 여행에 대한 권한이 없습니다.');
  }
  return match.user_name || '';
}

// 로그인한 본인의 토큰으로 본인 정보(이름, 접근 가능 여행)만 조회. 다른 유저 정보는 노출 안 함.
// 관리자 시크릿 불필요 — 이미 유효한 토큰을 갖고 있는 사람 자신의 조회이기 때문.
function handleWhoami(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) throw new Error('등록된 유저가 없습니다.');
  const match = findActiveUser(readSheetRows(sheet), payload.user_token);
  if (!match) throw new Error('유효하지 않은 로그인 정보입니다.');
  return { user_name: match.user_name || '', allowed_trips: match.allowed_trips || '' };
}

// 활성 유저 중 토큰이 일치하는 행을 찾는다. 없으면 null.
// 같은 토큰이 활성 행 2개 이상이면 누가 로그인한 건지 알 수 없으므로 에러로 막는다.
function normToken(v) {
  // 시트에 붙여넣다 딸려온 앞뒤 공백, 한글 조합 방식(NFC/NFD) 차이로 로그인이 막히지 않게 정규화
  return String(v == null ? '' : v).trim().normalize('NFC');
}
function findActiveUser(rows, token) {
  token = normToken(token);
  if (!token) return null;
  const matches = rows.filter(function (r) {
    return r.token && normToken(r.token) === token && String(r.active).trim() !== '0' && String(r.active).trim().toUpperCase() !== 'FALSE';
  });
  if (matches.length > 1) {
    throw new Error('같은 토큰을 쓰는 유저가 여러 명이에요 (' + matches.map(function (r) { return r.user_name; }).join(', ') + '). Users 탭에서 토큰을 서로 다르게 바꿔주세요.');
  }
  return matches[0] || null;
}

function getUsersSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(USERS_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(USERS_SHEET_NAME);
    sheet.appendRow(USERS_HEADERS);
  }
  return sheet;
}

// 관리자 전용: 유저(이름+토큰+접근가능 여행목록) 등록
function handleAddUser(payload) {
  checkSecret(payload);
  const user = payload.user;
  if (!user || !user.user_name || !user.token) {
    throw new Error('addUser requires user.user_name, user.token');
  }
  // 시트가 숫자만 있는 값을 숫자로 바꾸며 앞자리 0을 지울 수 있고, 짧은 토큰은 추측이 쉬워서 막는다.
  const tokenStr = String(user.token);
  if (tokenStr.length < 6 || /^\d+$/.test(tokenStr)) {
    throw new Error('token은 6자 이상이고 숫자만으로 구성될 수 없습니다.');
  }
  const sheet = getUsersSheet();
  if (columnValues(sheet, 'token').map(normToken).indexOf(normToken(tokenStr)) >= 0) {
    throw new Error('이미 존재하는 token입니다.');
  }
  if (user.active == null) user.active = '1';
  appendRowByHeader(sheet, user);
  return { ok: true };
}

// ===================== 관리자 전용: 여행/장소 추가 =====================
// Trips/Places는 사용자가 직접 만든 시트라 컬럼 순서가 코드 상수와 다를 수 있어서,
// 실제 시트의 1행 헤더 이름을 기준으로 값을 매핑해서 씁니다.
function checkSecret(payload) {
  const secret = PropertiesService.getScriptProperties().getProperty('ADMIN_SECRET');
  if (!secret) throw new Error('ADMIN_SECRET이 스크립트 속성에 설정되어 있지 않습니다.');
  if (payload.secret !== secret) throw new Error('관리자 인증 실패');
}

function getSheetOrThrow(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error(name + ' 탭을 찾을 수 없습니다.');
  return sheet;
}

function appendRowByHeader(sheet, dataObj) {
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const row = rowByHeader(header, dataObj);
  const rowIdx = sheet.getLastRow() + 1;
  header.forEach(function (h, i) {
    if (TEXT_COLUMNS.indexOf(h) >= 0) sheet.getRange(rowIdx, i + 1).setNumberFormat('@');
  });
  sheet.getRange(rowIdx, 1, 1, row.length).setValues([row]);
}

function columnValues(sheet, headerName) {
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const colIdx = header.indexOf(headerName);
  if (colIdx < 0) return [];
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, colIdx + 1, sheet.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; });
}

function handleAddTrip(payload) {
  checkSecret(payload);
  const trip = payload.trip;
  if (!trip || !trip.trip_id || !trip.name) throw new Error('addTrip requires trip.trip_id, trip.name');
  const sheet = getSheetOrThrow('Trips');
  if (columnValues(sheet, 'trip_id').indexOf(trip.trip_id) >= 0) {
    throw new Error('이미 존재하는 trip_id: ' + trip.trip_id);
  }
  appendRowByHeader(sheet, trip);
  return { ok: true };
}

function handleAddPlace(payload) {
  checkSecret(payload);
  const place = payload.place;
  if (!place || !place.place_id || !place.trip_id || !place.leg_id || !place.name) {
    throw new Error('addPlace requires place.place_id, trip_id, leg_id, name');
  }
  const sheet = getSheetOrThrow('Places');
  if (columnValues(sheet, 'place_id').indexOf(place.place_id) >= 0) {
    throw new Error('이미 존재하는 place_id: ' + place.place_id);
  }
  appendRowByHeader(sheet, place);
  return { ok: true };
}

// ===================== 관리자 전용: 일정 추가 · 수정 =====================
function handleAddLeg(payload) {
  checkSecret(payload);
  const leg = payload.leg;
  if (!leg || !leg.leg_id || !leg.trip_id || !leg.name) {
    throw new Error('addLeg requires leg.leg_id, trip_id, name');
  }
  const sheet = getSheetOrThrow('Legs');
  const dup = readSheetRows(sheet).some(function (r) {
    return String(r.leg_id) === String(leg.leg_id) && String(r.trip_id) === String(leg.trip_id);
  });
  if (dup) throw new Error('이미 존재하는 일정: ' + leg.trip_id + '/' + leg.leg_id);
  appendRowByHeader(sheet, leg);
  return { ok: true };
}

// 키 열(keyHeader)이 keyValue인 한 행에서 fields에 있는 열만 갱신한다. 키 열 자체는 바꾸지 않는다.
// 컬럼 순서가 달라도 헤더 이름으로 찾고, 텍스트 서식 열(영업시간·토큰 등)은 값이 변환되지 않게 고정한다.
function updateRowByKey(sheet, keyHeader, keyValue, fields) {
  if (!fields || typeof fields !== 'object' || !Object.keys(fields).length) {
    throw new Error('fields가 비어 있습니다.');
  }
  const header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const matches = readSheetRows(sheet).filter(function (r) { return String(r[keyHeader]) === String(keyValue); });
  if (!matches.length) throw new Error('찾을 수 없음: ' + keyHeader + '=' + keyValue);
  if (matches.length > 1) throw new Error('같은 ' + keyHeader + '가 여러 행입니다: ' + keyValue);
  const row = matches[0].__row;
  const changed = [];
  Object.keys(fields).forEach(function (k) {
    if (k === keyHeader) return;
    const idx = header.indexOf(k);
    if (idx < 0) throw new Error('알 수 없는 열: ' + k);
    const cell = sheet.getRange(row, idx + 1);
    if (TEXT_COLUMNS.indexOf(k) >= 0) cell.setNumberFormat('@');
    cell.setValue(fields[k]);
    changed.push(k);
  });
  return { row: row, updated: changed };
}

function handleUpdateTrip(payload) {
  checkSecret(payload);
  if (!payload.trip_id) throw new Error('updateTrip requires trip_id, fields');
  return updateRowByKey(getSheetOrThrow('Trips'), 'trip_id', payload.trip_id, payload.fields);
}

function handleUpdatePlace(payload) {
  checkSecret(payload);
  if (!payload.place_id) throw new Error('updatePlace requires place_id, fields');
  return updateRowByKey(getSheetOrThrow('Places'), 'place_id', payload.place_id, payload.fields);
}

// 유저의 허용 여행(allowed_trips)·활성(active)·코드(token)를 바꾼다. 이름(user_name)은 키라서 바꾸지 않는다.
function handleUpdateUser(payload) {
  checkSecret(payload);
  if (!payload.user_name) throw new Error('updateUser requires user_name, fields');
  const fields = payload.fields || {};
  if (fields.token != null) {
    const t = String(fields.token);
    if (t.length < 6 || /^\d+$/.test(t)) throw new Error('token은 6자 이상이고 숫자만으로 구성될 수 없습니다.');
    const sheet = getUsersSheet();
    const others = readSheetRows(sheet).filter(function (r) { return String(r.user_name) !== String(payload.user_name); });
    if (others.some(function (r) { return normToken(r.token) === normToken(t); })) {
      throw new Error('이미 다른 유저가 쓰는 token입니다.');
    }
  }
  return updateRowByKey(getUsersSheet(), 'user_name', payload.user_name, fields);
}
