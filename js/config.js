/* ===================== CONFIG =====================
   구글 시트를 "웹에 게시(CSV)"한 URL과 Apps Script 웹앱 URL을 채워주세요.
   자세한 절차는 SETUP.md 참고. 비워두면 데모 데이터로 동작합니다. */
const CONFIG = {
  SHEET_CSV: {
    trips:      'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2YImfw1WZ-Xqp9z8Mb6FcxuAsBR48xn5uSpllgytWSNhJRnZAqAGlWkshfhNlUi6Obs6UnD4lqrX2/pub?gid=0&single=true&output=csv',
    legs:       'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2YImfw1WZ-Xqp9z8Mb6FcxuAsBR48xn5uSpllgytWSNhJRnZAqAGlWkshfhNlUi6Obs6UnD4lqrX2/pub?gid=151902214&single=true&output=csv',
    categories: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2YImfw1WZ-Xqp9z8Mb6FcxuAsBR48xn5uSpllgytWSNhJRnZAqAGlWkshfhNlUi6Obs6UnD4lqrX2/pub?gid=1681444893&single=true&output=csv',
    places:     'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2YImfw1WZ-Xqp9z8Mb6FcxuAsBR48xn5uSpllgytWSNhJRnZAqAGlWkshfhNlUi6Obs6UnD4lqrX2/pub?gid=1481995639&single=true&output=csv',
    state:      'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2YImfw1WZ-Xqp9z8Mb6FcxuAsBR48xn5uSpllgytWSNhJRnZAqAGlWkshfhNlUi6Obs6UnD4lqrX2/pub?gid=211784067&single=true&output=csv',
  },
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbyvh7JQBaCXVUYGoPDGd1GcSXplMik31UTlzK0UI2lxTSXL-NdWMAw-3m98ZScqxGcB/exec',
  // true로 두면 여행 선택 화면에서 로그인하기 전엔 여행 목록을 아예 안 보여줌(로그인 카드만 표시).
  // 데모 모드에서는 이 값과 무관하게 항상 여행 목록을 보여줍니다.
  REQUIRE_LOGIN_TO_BROWSE: true,
};
const DEMO_MODE = !CONFIG.SHEET_CSV.trips || !CONFIG.SHEET_CSV.places;

// 정적 파일 캐시로 index.html과 js가 서로 다른 버전으로 섞이는 걸 막기 위해, index.html의 <script ...?v=버전>을 읽어 표시한다.
// 로그인 창 하단에 보이는 이 값으로 "내 폰이 최신 코드를 받았는지" 확인할 수 있다.
const APP_VERSION = (()=>{
  try{ return new URL(document.currentScript.src).searchParams.get('v') || 'dev'; }
  catch(e){ return 'dev'; }
})();
