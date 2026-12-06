/* 쓰기 계층(서버 호출): Apps Script 웹앱에 POST. */

// 오류 종류(kind): network(연결 실패) · http(서버 응답 이상) · server(스크립트가 거부 — 재시도 무의미)
function writeError(kind, msg){
  const e = new Error(msg);
  e.kind = kind;
  return e;
}

// token을 생략하면 로그인한 사용자의 토큰을 붙인다. (로그인 확인 때는 입력한 토큰을 직접 넘김)
async function postAction(payload, token){
  const withUser = Object.assign({}, payload, {
    user_token: token != null ? token : (CURRENT_USER ? CURRENT_USER.token : ''),
  });
  let res;
  try{
    res = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: {'Content-Type': 'text/plain;charset=utf-8'}, // preflight를 피하려고 text/plain
      body: JSON.stringify(withUser),
    });
  }catch(e){ throw writeError('network', '서버에 연결하지 못했어요.'); }
  if(!res.ok) throw writeError('http', `서버 오류 (${res.status})`);
  let data;
  try{ data = await res.json(); }
  catch(e){ throw writeError('http', '서버 응답을 읽지 못했어요.'); }
  if(!data.ok) throw writeError('server', data.error || '요청이 거부됐어요.');
  clearStateCache();
  return data;
}
