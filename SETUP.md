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
| **Categories** | trip_id, cat_id, label, icon, order | 여행마다 카테고리를 자유롭게 추가/삭제. `icon` 컬럼은 남겨둬도 되지만 화면에는 쓰이지 않음(라벨 텍스트만 표시) |
| **Places** | place_id, trip_id, leg_id, name, categories, tags, lat, lng, hours_open, hours_close, hours_closed_days, desc, flag, google_place_id | 장소 하나당 한 행. `categories`/`tags`는 콤마로 여러 개 가능(예: `food,cafe`), `hours_open`/`hours_close`를 비우면 "24시간·제한없음"으로 표시, `hours_closed_days`는 휴무 요일(0=일~6=토, 콤마 구분). `google_place_id`는 선택 입력 — 채워두면 구글지도 길찾기 링크가 더 정확한 장소를 가리킴(구글맵에서 장소 열고 "공유 → 링크 복사"한 URL 안의 `place_id` 파라미터 값, 또는 [Place ID Finder](https://developers.google.com/maps/documentation/places/web-service/place-id) 도구로 조회) |
| **State** | trip_id, leg_id, place_id, order_index, done_at, updated_at | 타임라인 순서와 완료 체크. **앱이 자동으로 씁니다 — 직접 입력할 필요 없음** |
| **VisitLog** | trip_id, leg_id, place_id, visited_at, satisfaction, revisit, budget, memo, logged_at | 방문 후 남긴 만족도·재방문의사·예산·메모 기록. **"코스" 모달에서 "기록 저장"을 누르면 자동으로 추가됩니다 — 쓰기 전용(앱에서 다시 불러와 보여주진 않음)** |

새 여행/레그/카테고리/장소를 추가하고 싶으면 언제든 해당 탭에 행을 추가하면 됩니다(코드 수정 불필요).

## 2. 탭을 CSV로 웹에 게시

`Trips`, `Legs`, `Categories`, `Places`, `State` — **읽기가 필요한 5개 탭**을 아래 순서로 게시합니다. (`VisitLog`는 앱이 읽지 않고 쓰기만 하므로 게시하지 않아도 되지만, 나중에 직접 열어보기 편하도록 게시해둬도 무방합니다.)

1. 시트 메뉴에서 **파일 → 공유 → 웹에 게시**
2. "링크" 드롭다운에서 게시할 **개별 시트**(예: Trips)를 선택, 형식은 **CSV(쉼표로 구분)** 선택
3. "게시" 클릭 → 나오는 URL을 복사해둡니다
4. 나머지 4개 탭(Legs, Categories, Places, State)에 대해 동일하게 반복

> 탭 이름이 아니라 "전체 문서"를 게시하면 안 됩니다. 반드시 탭별로 따로 게시해서 URL 5개를 받아야 합니다.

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

`Code.gs` 코드 자체가 바뀌었을 때(예: 이번처럼 VisitLog 기능 추가)는 "새 배포"가 아니라 **배포 관리 → 연필 아이콘 → 새 버전**으로 업데이트하면 URL이 안 바뀝니다. 코드를 최신 [`apps-script/Code.gs`](apps-script/Code.gs)로 덮어쓴 뒤 저장 → 새 버전으로 배포하세요. (배포 목록에 여러 개가 보인다면, 실제로 `index.html`의 `APPS_SCRIPT_URL`과 일치하는 배포를 골라서 업데이트해야 합니다 — 헷갈리면 어떤 배포인지 저한테 물어보세요.)

### 관리자 기능(addTrip/addPlace) 켜기 — 선택

여행/장소를 시트에 직접 입력하지 않고 "이 여행에 이 장소 추가해줘"처럼 요청해서 자동으로 추가하고 싶다면, 이 스크립트에 **관리자 시크릿**을 하나 등록해야 합니다(익명 방문자가 함부로 여행/장소를 추가하지 못하게 막는 문지기 역할이지, 계정 시스템은 아닙니다).

1. Apps Script 편집기 왼쪽 톱니바퀴 아이콘 **프로젝트 설정**
2. 아래로 스크롤 → **스크립트 속성 → 스크립트 속성 추가**
3. 속성: `ADMIN_SECRET`, 값: 원하는 비밀 문자열 (예: 임의의 긴 문자열)
4. 저장 → 그 값을 저한테 한 번 알려주시면, 이후 장소/여행 추가 요청 시 사용합니다.

`ADMIN_SECRET`을 설정하지 않으면 `addTrip`/`addPlace`는 항상 실패하고(에러 메시지만 반환), 기존 기능(체크·순서변경·방문기록)에는 전혀 영향 없습니다.

## 4. `index.html`에 URL 채워넣기

`index.html` 상단의 `CONFIG` 블록을 찾아서 2번, 3번에서 받은 URL들을 채웁니다.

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

## 캐싱 동작

- Trips/Legs/Categories/Places는 10분, State(체크·순서)는 1분간 브라우저에 캐시됩니다.
- 헤더의 새로고침 버튼을 누르면 캐시를 무시하고 강제로 다시 불러옵니다.
- 순서변경/체크를 하면 그 즉시 화면에 반영(낙관적 업데이트)되고 백그라운드로 Apps Script에 저장됩니다. 저장이 실패하면 화면 하단에 안내 토스트가 뜨고, 다음 새로고침 때 다시 시도됩니다.
