# 설정 가이드

이 앱은 구글 스프레드시트를 데이터베이스로 씁니다. 읽기는 시트를 CSV로 "웹에 게시"해서, 쓰기(체크·순서변경)는 Apps Script 웹앱으로 합니다.

시트/Apps Script를 아직 안 붙였어도 `index.html`을 그냥 열면 **데모 데이터**로 바로 동작합니다(체크·순서는 브라우저에만 저장). 아래 절차를 따라 진짜 시트에 연결해보세요.

## 1. 구글 스프레드시트 만들기

새 스프레드시트를 만들고, 아래 6개의 탭(시트)을 정확히 이 이름으로 만듭니다:

`Trips`, `Legs`, `Categories`, `Places`, `State`, `VisitLog`

각 탭의 1행에 헤더를 넣고, `sample-data/` 폴더의 CSV 내용을 그대로 붙여넣으면 충주 여행 예시 데이터로 시작할 수 있습니다. (`State`, `VisitLog` 탭은 헤더만 있으면 됩니다 — 앱을 쓰면서 자동으로 채워집니다. `VisitLog`는 Apps Script가 처음 쓸 때 탭이 없으면 자동으로 만들어주기도 합니다.)

| 탭 | 컬럼 | 설명 |
|---|---|---|
| **Trips** | trip_id, name, base_name, base_lat, base_lng, active, start_date, end_date | 여행 하나당 한 행. `trip_id`는 영문/숫자 고유값(예: `chungju`). `active`를 `0`으로 두면 여행 선택 화면에서 숨김. `start_date`/`end_date`는 선택 입력(형식 자유, 예: `2026-08-01`) — 여행 선택 화면 카드에만 표시됨 |
| **Legs** | leg_id, trip_id, name, order, base_name, base_lat, base_lng | 레그(1일차/2일차 등) 하나당 한 행. `base_*`를 비우면 Trip의 기준지를 그대로 씀 |
| **Categories** | trip_id, cat_id, label, icon, order | **여행 전체가 공용으로 쓰는 카테고리 라벨 목록**(trip_id 컬럼은 앱이 더 이상 안 씀, 남아있어도 무해). 여행마다 반복 등록할 필요 없이 한 번만 정의해두면 모든 여행에서 재사용됨. 실제로 어떤 카테고리 탭이 뜨는지는 그 여행/레그의 Places에 실제로 쓰인 `categories` 값에서 자동으로 뽑음 — **새 카테고리는 장소에 새 cat_id만 태그하면 바로 탭이 생김**(라벨을 예쁘게 하고 싶으면 이 탭에 `cat_id,label` 한 줄만 추가, 없으면 cat_id 원문이 그대로 라벨로 보임). `icon` 컬럼은 화면에 쓰이지 않음 |
| **Places** | place_id, trip_id, leg_id, name, categories, tags, lat, lng, hours_open, hours_close, hours_closed_days, desc, flag, google_place_id | 장소 하나당 한 행. `categories`/`tags`/`leg_id`는 콤마로 여러 개 가능(예: `food,cafe`, `day1,day2`) — 같은 장소가 여러 날짜에 걸쳐 있으면 `leg_id`에 `day1,day2`처럼 넣으면 중복 입력 없이 양쪽 날짜에 다 뜨고, 완료 체크는 날짜별로 독립적으로 기록됨. `hours_open`/`hours_close`를 비우면 "영업시간 정보 없음"으로 표시(24시간 장소는 `00:00`/`24:00`으로 입력), `hours_closed_days`는 휴무 요일(0=일~6=토, 콤마 구분). `google_place_id`는 구글지도 버튼을 없앤 뒤로 쓰지 않습니다(비워두세요) |
| **State** | trip_id, leg_id, place_id, order_index, done_at, updated_at | 타임라인 순서와 완료 체크. **앱이 자동으로 씁니다 — 직접 입력할 필요 없음** |
| **VisitLog** | trip_id, leg_id, place_id, visited_at, satisfaction, revisit, budget, memo, logged_at, user_name | 방문 후 남긴 만족도·재방문의사·예산·메모 기록. **"여행기록" 모달에서 "기록 저장"을 누르면 자동으로 저장됩니다.** (사용자·여행·레그·장소) 기준으로 이미 있으면 그 행을 갱신하므로 같은 장소를 다시 저장해도 행이 늘지 않고(`updated_at`이 갱신됨), 모달을 다시 열면 내가 저장한 값이 채워집니다. 다른 사람의 기록은 불러오지 않습니다. `user_name`은 로그인한 유저 이름(로그인 안 했으면 빈 값) |
| **Users** | user_name, token, allowed_trips, active | *(선택 기능)* 쓰기 권한을 가진 유저 목록. **자세한 내용은 아래 "Users 탭 — 쓰기 권한" 참고. 이 탭은 절대 웹에 게시하지 마세요.** |

새 여행/레그/장소를 추가하고 싶으면 언제든 해당 탭에 행을 추가하면 됩니다(코드 수정 불필요). 카테고리는 위 설명대로 장소에 태그만 하면 자동으로 반영됩니다.

## 2. 탭을 CSV로 웹에 게시

`Trips`, `Legs`, `Categories`, `Places`, `State` — **읽기가 필요한 5개 탭**을 아래 순서로 게시합니다. (`VisitLog`는 앱이 읽지 않고 쓰기만 하므로 게시하지 않아도 되지만, 나중에 직접 열어보기 편하도록 게시해둬도 무방합니다.)

1. 시트 메뉴에서 **파일 → 공유 → 웹에 게시**
2. "링크" 드롭다운에서 게시할 **개별 시트**(예: Trips)를 선택, 형식은 **CSV(쉼표로 구분)** 선택
3. "게시" 클릭 → 나오는 URL을 복사해둡니다
4. 나머지 4개 탭(Legs, Categories, Places, State)에 대해 동일하게 반복

> 탭 이름이 아니라 "전체 문서"를 게시하면 안 됩니다. 반드시 탭별로 따로 게시해서 URL 5개를 받아야 합니다.
>
> **`Users` 탭은 절대 웹에 게시하지 마세요.** 게시하면 로그인 코드(토큰)가 그대로 공개되어 아무나 다른 사람인 척 쓰기를 할 수 있게 됩니다. 앱은 Users를 CSV로 읽지 않고 Apps Script에서만 직접 확인합니다.

## 3. Apps Script 웹앱 배포 (쓰기 담당)

1. 스프레드시트 메뉴에서 **확장 프로그램 → Apps Script**
2. 기본 `Code.gs` 내용을 지우고, 이 저장소의 [`apps-script/Code.gs`](apps-script/Code.gs) 내용을 그대로 붙여넣기
3. 저장(Ctrl/Cmd+S)
4. 우측 상단 **배포 → 새 배포**
5. 유형: **웹 앱** 선택
   - 실행 계정: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**
6. **배포** 클릭 → 권한 승인(내 계정으로 실행되는 스크립트이므로 "고급 → 이동" 눌러서 승인 필요할 수 있음)
7. 발급된 **웹 앱 URL**(`https://script.google.com/macros/s/xxx/exec`)을 복사

`Code.gs` 코드 자체가 바뀌었을 때(예: 이번처럼 VisitLog 기능 추가)는 "새 배포"가 아니라 **배포 관리 → 연필 아이콘 → 새 버전**으로 업데이트하면 URL이 안 바뀝니다. 코드를 최신 [`apps-script/Code.gs`](apps-script/Code.gs)로 덮어쓴 뒤 저장 → 새 버전으로 배포하세요. (배포 목록에 여러 개가 보인다면, 실제로 `js/config.js`의 `APPS_SCRIPT_URL`과 일치하는 배포를 골라서 업데이트해야 합니다 — 헷갈리면 어떤 배포인지 저한테 물어보세요.)

### 관리자 기능(addTrip/addPlace) 켜기 — 선택

여행/장소를 시트에 직접 입력하지 않고 "이 여행에 이 장소 추가해줘"처럼 요청해서 자동으로 추가하고 싶다면, 이 스크립트에 **관리자 시크릿**을 하나 등록해야 합니다(익명 방문자가 함부로 여행/장소를 추가하지 못하게 막는 문지기 역할이지, 계정 시스템은 아닙니다).

1. Apps Script 편집기 왼쪽 톱니바퀴 아이콘 **프로젝트 설정**
2. 아래로 스크롤 → **스크립트 속성 → 스크립트 속성 추가**
3. 속성: `ADMIN_SECRET`, 값: 원하는 비밀 문자열 (예: 임의의 긴 문자열)
4. 저장 → 그 값을 저한테 한 번 알려주시면, 이후 장소/여행 추가 요청 시 사용합니다.

`ADMIN_SECRET`을 설정하지 않으면 `addTrip`/`addPlace`/`addUser`는 항상 실패하고(에러 메시지만 반환), 기존 기능(체크·순서변경·방문기록)에는 전혀 영향 없습니다.

### 관리자 비밀번호를 파일로 쓰기 (채팅에 안 적어도 됨)
프로젝트 폴더의 `.admin-secret` 파일에 비밀번호를 한 줄로 저장해 두면(`.gitignore`에 등록돼 있어 GitHub에는 올라가지 않음), 관리자 작업을 `python3 tools/admin.py`로 보낼 때 이 파일을 읽습니다. 값은 화면에 출력되지 않습니다.
```bash
printf '새_비밀번호' > .admin-secret   # 값 앞뒤 공백 없이. 한 번만 하면 됨
echo '{"action":"updatePlace","place_id":"samdasu","fields":{"hours_open":"09:30"}}' | python3 tools/admin.py
```
비밀번호를 바꾸면(스크립트 속성의 `ADMIN_SECRET`) 이 파일의 값도 같이 바꿔야 합니다.

### 관리자 기능 목록 (모두 ADMIN_SECRET 필요)
`addTrip` `addLeg` `addPlace` `addUser` 는 행을 추가하고, `updateTrip` `updatePlace` `updateUser` 는 키(trip_id / place_id / user_name)로 찾은 한 행의 일부 열만 수정합니다. 키는 바꾸지 않습니다. 시트를 직접 고쳐도 되지만, 채팅으로 요청하면 한 번에 여러 행을 안전하게(영업시간·토큰이 숫자로 변환되지 않게) 처리합니다.

### Users 탭 — 쓰기 권한(선택)

지금은 링크만 있으면 누구나 체크·순서변경·방문기록을 쓸 수 있습니다. 이걸 로그인한 사람만 가능하게 하고 싶으면 `Users` 탭을 씁니다.

- **읽기는 이 기능과 무관하게 항상 공개**입니다 — 구글 시트 "웹에 게시" 자체가 링크 아는 사람은 누구나 볼 수 있게 하는 기능이라, 로그인해도 CSV 원본 URL을 직접 열면 다 보입니다. 이건 구조적 한계라 막을 수 없습니다. Users는 **쓰기만** 막습니다.
- **`Users` 탭이 비어있으면 지금처럼 완전 오픈으로 동작**합니다(기존 사용자에게 영향 없음). 첫 행을 추가하는 순간부터 로그인 검증이 켜집니다.
- 컬럼: `user_name`(이름), `token`(개인 코드, ADMIN_SECRET처럼 임의 문자열), `allowed_trips`(콤마로 구분된 trip_id 목록, 모든 여행 허용은 `*`), `active`(0이면 비활성화)
- 유저 추가는 `addUser` 액션으로 합니다(관리자 시크릿 필요) — "OO 이름으로 유저 추가해줘, △△ 여행만 접근 가능하게"라고 요청하시면 코드를 생성해서 추가해드립니다. 생성된 이름+코드를 해당 유저에게 개인적으로 알려주세요(카톡 등) — 이 코드가 곧 로그인 비밀번호 역할입니다.
- 앱 헤더의 "로그인" 버튼을 누르면 이름/코드를 입력하는 간단한 창이 뜹니다. 입력하면 서버(`whoami`)에서 이름·코드가 맞는지 확인하고, 틀리면 로그인되지 않습니다. 성공하면 브라우저에 저장돼서 1주일간 로그인 상태가 유지되고, 이 계정의 `allowed_trips`에 없는 여행은 목록에 보이지 않으며 주소(`?trip=…`)로 직접 들어가도 "권한이 없어요" 화면이 뜹니다.
- **이 접근 제한은 화면 차원**입니다(`CONFIG.REQUIRE_LOGIN_TO_BROWSE`가 켜져 있을 때). 시트 CSV는 공개라서 URL을 아는 사람이 데이터를 직접 읽는 건 막지 못합니다.
- **토큰은 서로 달라야 합니다.** 같은 토큰을 쓰는 활성 유저가 둘 이상이면 누가 로그인한 건지 알 수 없어서 로그인·기록이 거부되고 "같은 토큰을 쓰는 유저가 여러 명" 오류가 뜹니다. `addUser`로 추가하는 토큰은 6자 이상이고 숫자만으로는 만들 수 없습니다(시트가 숫자로 바꾸며 앞자리 0을 지울 수 있음).

## 4. `js/config.js`에 URL 채워넣기

`js/config.js` 상단의 `CONFIG` 블록을 찾아서 2번, 3번에서 받은 URL들을 채웁니다.

```js
const CONFIG = {
  SHEET_CSV: {
    trips:      '여기에 Trips 게시 URL',
    legs:       '여기에 Legs 게시 URL',
    categories: '여기에 Categories 게시 URL',
    places:     '여기에 Places 게시 URL',
    state:      '여기에 State 게시 URL',
  },
  APPS_SCRIPT_URL: '여기에 Apps Script 웹앱 URL',
};
```

5개 CSV URL이 모두 채워지면 데모 모드가 자동으로 꺼지고 실제 시트 데이터로 동작합니다.

## 5. 호스팅 (GitHub Pages 또는 Netlify)

위치확인(내 위치 반경 필터) 기능은 브라우저가 **HTTPS**에서만 geolocation을 허용하므로, 둘 중 하나로 배포해야 합니다.

**GitHub Pages**
1. 이 폴더를 깃 저장소로 만들고 GitHub에 푸시
2. 저장소 설정 → Pages → Source를 `main` 브랜치 `/ (root)`로 지정
3. `https://<사용자명>.github.io/<저장소명>/`으로 접속

**Netlify**
1. [app.netlify.com](https://app.netlify.com)에서 "Add new site → Deploy manually"
2. 이 폴더(또는 `index.html`)를 드래그 앤 드롭
3. 발급된 `https://xxx.netlify.app` 주소로 접속

배포 후 실제 사용 링크는 `https://.../?trip=chungju&leg=day1` 형태가 됩니다. `?trip=`을 생략하면 여행 선택 화면부터 시작합니다.

## 6. 확인 체크리스트

- [ ] 5개 탭 CSV 게시 URL이 브라우저로 직접 열었을 때 CSV 텍스트가 보이는지 확인
- [ ] Apps Script 웹앱 URL을 브라우저로 열면 `{"ok":true,...}` JSON이 보이는지 확인 (GET 헬스체크)
- [ ] 모바일에서 접속해 헤더의 위치 아이콘("현재 위치로") 눌렀을 때 권한 팝업이 뜨는지 확인 (HTTP면 안 뜸 → HTTPS 배포 확인, 사파리는 특히 팝업이 늦게/안 뜨는 경우가 있어 10초 정도 기다려볼 것)
- [ ] 코스 화면에서 순서 변경/체크/삭제 후 다른 기기(또는 시크릿 창)에서 새로고침해 State 탭에 반영됐는지 확인
- [ ] "여행기록" 모달에서 만족도/예산/메모 입력 후 "기록 저장" → VisitLog 탭에 행이 추가됐는지 확인
- [ ] (Users 탭을 쓰기로 했다면) Users가 비어있을 때 기존처럼 체크/순서변경이 되는지 먼저 확인 → 유저 한 명 추가 후 그 코드로 로그인해서 체크 → VisitLog에 user_name이 찍히는지 → 권한 없는 여행에서 쓰려고 하면 거부되는지 확인

## 캐싱 동작

- Trips/Legs/Categories/Places는 게시 CSV에서 10분간 브라우저에 캐시됩니다.
- State(체크·순서)는 변경이 잦고 게시 CSV가 옛 버전을 섞어 돌려주는 일이 있어서, Apps Script `doGet?action=state`로 직접 읽고 1분간 캐시합니다. (실패하거나 옛 버전 스크립트면 CSV로 대체)
- 헤더의 새로고침 버튼을 누르면 캐시를 무시하고 강제로 다시 불러옵니다.
- 순서변경/체크를 하면 그 즉시 화면에 반영(낙관적 업데이트)되고 백그라운드로 Apps Script에 저장됩니다. 변경은 브라우저의 전송 대기열(outbox)에 먼저 저장되고 한 건씩 순서대로 전송됩니다. 연속으로 눌러도 순서가 뒤바뀌지 않고, 오프라인이면 헤더 아래에 "동기화 대기 N건"이 표시되며 연결이 돌아오거나 30초마다 자동으로 다시 보냅니다. 새로고침해도 아직 못 보낸 변경은 화면에 유지됩니다.
- 두 기기에서 같은 레그를 동시에 고치면 마지막에 도착한 변경이 이깁니다(가족용 규모에서는 감수).


## 코드 구조 (수정할 때 참고)

빌드 도구 없이 GitHub Pages에 그대로 올라가는 정적 파일입니다. 역할별로 나뉘어 있습니다.

| 파일 | 역할 |
|---|---|
| `index.html` | 화면 뼈대(마크업)와 스크립트 로드 순서만 |
| `css/app.css` | 모든 스타일 |
| `js/config.js` | 시트 CSV URL, Apps Script URL, 로그인 필수 여부 |
| `js/demo-data.js` | 시트 미연결 시 예시 데이터 |
| `js/util.js` | 순수 함수: HTML 이스케이프, 시간·거리 계산, 지도 링크 |
| `js/state.js` | 앱 전역 상태(`APP`) |
| `js/store.js` | 읽기: 캐시, CSV 파싱, State 읽기 |
| `js/api.js` | 쓰기: Apps Script 호출 |
| `js/auth.js` | 로그인(서버 검증), 허용 여행 판단 |
| `js/outbox.js` | 코스 변경 전송 대기열(순서 보장·오프라인 재시도) |
| `js/course.js` | 코스 추가·삭제·순서·완료 동작 |
| `js/views.js` | 화면 그리기(모든 시트 텍스트는 `esc()` 거침) |
| `js/report.js` | 여행기록 모달 |
| `js/app.js` | 진입점, 화면 이동, 클릭 이벤트 위임 |

- 버튼은 `onclick` 대신 `data-act="이름"`(+`data-id`)로 선언하고 `js/app.js`의 `ACTIONS`에서 한곳에서 처리합니다.
- **파일을 고쳐서 배포할 때 `index.html`의 `?v=` 값(css/js 태그 전부)을 새 값으로 바꾸세요.** 안 바꾸면 폰이 옛 파일을 캐시해서 새 HTML과 옛 JS가 섞일 수 있습니다. 로그인 창 아래쪽에 현재 불러온 버전이 표시되므로, 기기가 최신 코드를 받았는지 거기서 확인할 수 있습니다.
- `apps-script/Code.gs`를 고치면 Apps Script에서 **배포 → 배포 관리 → 연필 → 새 버전 → 배포**로 올리세요. 이 방법은 웹앱 URL이 그대로입니다. ("새 배포"는 URL이 바뀌어서 `js/config.js`의 `APPS_SCRIPT_URL`도 고쳐야 합니다.)
