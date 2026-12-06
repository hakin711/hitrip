/* 로그인: 이름 + 코드(토큰)를 서버(whoami)로 검증하고, 결과(이름·허용 여행)를 localStorage에 저장한다.
   주의: 접근 제한은 "화면 차원"이다. 시트 CSV는 공개이므로 데이터 자체를 숨기지는 못한다(SETUP.md 참고). */
const USER_KEY = 'htrip_user';
const LOGIN_TTL_MS = 7*24*60*60*1000; // 로그인 유지 기간: 1주일

function loadUser(){
  try{
    const u = JSON.parse(localStorage.getItem(USER_KEY));
    if(u && u.loggedInAt && Date.now() - u.loggedInAt > LOGIN_TTL_MS){
      localStorage.removeItem(USER_KEY);
      CURRENT_USER = null;
    }else{
      CURRENT_USER = u;
    }
  }catch(e){ CURRENT_USER = null; }
}
function saveUser(u){
  CURRENT_USER = Object.assign({loggedInAt: Date.now()}, u);
  try{ localStorage.setItem(USER_KEY, JSON.stringify(CURRENT_USER)); }catch(e){}
}
function clearUser(){
  CURRENT_USER = null;
  try{ localStorage.removeItem(USER_KEY); }catch(e){}
  updateLoginBtn();
}

// 서버(whoami)로 토큰을 확인하고 {user_name, allowed_trips}를 돌려준다. 거부되면 kind='server' 오류.
async function callWhoami(token){
  const data = await postAction({action:'whoami'}, token);
  // 올바른 whoami 응답이면 user_name이 있다. 없으면 서버 스크립트가 다른/깨진 버전이라는 뜻.
  if(!data.result || data.result.user_name === undefined) throw writeError('http', '서버(Apps Script) 응답이 올바르지 않아요.');
  return data.result;
}

// 저장된 로그인의 이름/허용 여행을 서버 값으로 갱신. 값이 바뀌었으면 true.
// 서버가 토큰을 거부하면(비활성화·교체) 로그아웃 처리. 네트워크 문제는 무시(저장된 값 유지).
async function refreshWhoami(){
  if(!CURRENT_USER || DEMO_MODE) return false;
  try{
    const who = await callWhoami(CURRENT_USER.token);
    const name = who.user_name || CURRENT_USER.name;
    if(name === CURRENT_USER.name && who.allowed_trips === CURRENT_USER.allowed_trips) return false;
    saveUser(Object.assign({}, CURRENT_USER, {name, allowed_trips: who.allowed_trips}));
    updateLoginBtn();
    return true;
  }catch(e){
    if(e.kind === 'server'){
      clearUser();
      toast('로그인이 만료됐거나 해제됐어요. 다시 로그인해주세요.');
      return true;
    }
    return false;
  }
}

// 이 사용자가 이 여행을 볼 수 있는가 (allowed_trips에 '*'가 있으면 전부)
function canAccessTrip(tripId){
  if(DEMO_MODE) return true;
  if(!CURRENT_USER) return !CONFIG.REQUIRE_LOGIN_TO_BROWSE;
  const allowed = String(CURRENT_USER.allowed_trips || '').split(',').map(s => s.trim());
  return allowed.includes('*') || allowed.includes(tripId);
}

/* ---------- 로그인 창 ---------- */
function sameName(a, b){
  const n = s => String(s || '').trim().normalize('NFC').toLowerCase();
  return n(a) === n(b);
}
function showLoginError(msg){
  const el = document.getElementById('loginError');
  el.textContent = msg;
  el.hidden = !msg;
}
function setCodeVisible(visible){
  document.getElementById('loginToken').classList.toggle('secret-input', !visible);
  document.getElementById('showCode').checked = visible;
}
function openLogin(){
  document.getElementById('loginName').value = '';
  document.getElementById('loginToken').value = '';
  setCodeVisible(false);
  showLoginError('');
  document.getElementById('loginModal').classList.add('show');
  document.getElementById('loginName').focus();
}
function closeLogin(){ document.getElementById('loginModal').classList.remove('show'); }

async function submitLogin(){
  const name = document.getElementById('loginName').value.trim();
  const token = document.getElementById('loginToken').value.trim();
  if(!name || !token){ showLoginError('이름과 코드를 모두 입력해주세요.'); return; }
  const btn = document.getElementById('loginSubmitBtn');
  btn.disabled = true;
  btn.textContent = '확인 중…';
  showLoginError('');
  try{
    let who = {user_name: name, allowed_trips: '*'}; // 데모 모드는 서버가 없어 확인 생략
    if(!DEMO_MODE){
      who = await callWhoami(token);
      if(!sameName(who.user_name, name)){
        showLoginError('이름이 코드와 맞지 않아요. 시트의 이름과 똑같이 입력했는지 확인해주세요.');
        return;
      }
    }
    saveUser({name: who.user_name || name, token, allowed_trips: who.allowed_trips});
    updateLoginBtn();
    closeLogin();
    toast(`${CURRENT_USER.name}님으로 로그인했어요.`);
    routeAfterLogin();
  }catch(e){
    if(e.kind !== 'server') showLoginError(`${e.message} 잠시 후 다시 시도해주세요.`);
    else showLoginError(String(e.message).includes('같은 토큰') ? e.message : '이름 또는 코드가 올바르지 않아요.');
  }finally{
    btn.disabled = false;
    btn.textContent = '확인';
  }
}

function onLoginBtnClick(){
  if(CURRENT_USER){
    if(confirm(`${CURRENT_USER.name}님으로 로그인되어 있어요. 로그아웃할까요?`)){
      clearUser();
      routeAfterLogout();
    }
    return;
  }
  openLogin();
}
