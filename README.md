# 네이버 웍스 근무시간 계산기

네이버 웍스(`workplace.worksmobile.com`)에 로그인한 상태로 페이지를 열면, 화면 오른쪽 세로 패널에
**이번 달 표준 근무시간 대비 내 근무시간**, **"🔥 지금까지 1시간 50분 초과했어요"** 같은 요약, **"이번 달 26시간 10분 더 일하면 돼요 / 남은 4일 · 하루 평균 6시간 33분"**,
그리고 그 달 마지막 근무일에는 **🏃 오늘은 HH:MM에 퇴근하면 돼요**를 보여 줍니다. 툴바 아이콘 팝업에서도 같은 요약을 볼 수 있어요.

- 데이터는 **외부로 보내지 않습니다.** 로그인된 네이버 웍스 페이지에서 같은 출처 API를 읽어 브라우저 안에서만 계산하고,
  설정·마지막 결과·내 companyId/empId 는 `chrome.storage.local` 에만 저장합니다 (토큰은 저장하지 않음).
- 권한: `storage` 하나, content script 는 `https://workplace.worksmobile.com/*` 에서만 동작.
- 글꼴: 패널·팝업·설치 페이지는 웹폰트 [Pretendard](https://github.com/orioncactus/pretendard) (OFL) 를 jsDelivr CDN 에서 불러와 써요. 패널은 글꼴 정의만 문서에 넣고 패널 안에서만 사용하므로 웍스 화면 글꼴은 그대로이고, 불러오지 못하면 기존 글꼴(system-ui, 맑은 고딕)로 보여요. CDN 에는 글꼴 파일 요청만 가고 근태 데이터는 가지 않아요.

## 계산 규칙

| 항목 | 규칙 |
|---|---|
| 표준 | 그 달 근무일 수 × 8시간. 근무일은 네이버 웍스 출퇴근 API 의 `dayTpCd === "WORK"` (공휴일 반영). API 정보가 없으면 평일 − 공휴일 목록 |
| 실근무 | (퇴근 − 출근) − 휴게. 휴게는 웍스 자동 기준: 출퇴근 간격 5시간 미만 0, 5시간 이상 1시간, 11시간 이상 2시간 (가정: "실근로 10시간 이상 2시간"을 휴게 1시간 뺀 실근로 기준으로 보고 출퇴근 간격 11시간에서 2시간으로 둠). 출근은 08:00 부터 인정 (그 전에 찍어도 08:00 출근으로 계산·표시) |
| 조기퇴근일 | `src/early-leave.js` 목록 (현재 2026-12-31: 12:00 이후 퇴근 가능, 18:00 인정). 12:00~18:00 퇴근은 18:00 퇴근으로 인정, 18:00 이후는 실제 시각, 12:00 전은 인정 없음. 오전 반반차/반차 + 미출근은 휴가 + 5시간 (7h / 9h). 마지막 근무일이면 "🏃 오늘은 12:00 이후 퇴근하면 돼요" (18:00 인정으로도 모자라면 필요한 실제 시각). 남은 시간·하루 평균은 예상 인정 시간을 미리 빼고 그 날을 남은 일수에서 제외. 표에 "조기퇴근" |
| 연차 | 출퇴근 기록과 상관없이 8시간 고정, 초과 인정 없음 |
| 재택 | 09:00~18:00 고정 (점심 빼고 8시간, 초과 없음, 출퇴근 기록 무시). 표에 "09:00 ~ 18:00 (재택)". 오늘이 재택이고 마지막 근무일이면 "🏠 오늘은 재택이라 18:00 퇴근이에요" |
| 미래 날짜 | 미리 등록한 휴가·재택은 그 날이 오기 전에는 "지금까지"와 합계에 넣지 않음 (표에 "예정 · 연차"). 대신 "이번 달 더 일하면 되는 시간"에서는 그 인정 시간을 미리 빼고, 종일 휴가·재택인 날은 남은 일수에서 뺌. 부재 일정은 이번 달 날짜만 사용 |
| 반차 4h / 반반차 2h | 회사 기준: 휴가는 "몇 시간 썼는지"로만 봄. 하루 = 휴가 시간 + (퇴근 − 출근 − 휴게). 휴가 시간대와 출퇴근이 겹쳐도 각각 계산해서 더하고, 오전·오후 모두 초과 적립 (예: 14시 오후반차 + 09:00~14:10 → 8시간 10분, 12~16 오후반차 + 09:10~17:39 → 11시간 29분). 출근 시각은 찍은 그대로 |
| 12/31 조기퇴근일 | 회사 일괄 처리 예외: 12:00~18:00 퇴근은 18:00 인정, 오전 휴가 끝 전 출근은 휴가 끝부터, 점심 겹침만 뺌 (예: 09:00~12:30 → 8시간) |
| 초과 | 8시간 넘으면 1분 단위로 쌓임 (표에는 "+2시간 30분" 처럼 시간만) |
| 보상휴가 | 월 누적 초과분(지금까지 초과분, 지난 달이면 그 달 최종)이 10시간을 넘으면 넘은 만큼: 요약 바로 아래 "🌴 보상휴가 2시간 30분이 추가될 거에요!" (0이면 숨김) |
| 월 선택 | 패널 제목 옆 ◀ 목록 ▶ 로 최근 12개월 선택 (미래 달 없음, 저장 안 함: 열 때마다 이번 달). 지난 달은 "11월 최종 … 초과했어요/부족했어요" 로 보여 주고 남은 시간·퇴근 안내는 숨김 |
| 오늘 | 퇴근 기록이 없으면 근무 중 → 합계에서 빼고, 그 달 **마지막 출근일**(종일 연차가 아닌 마지막 근무일, 재택·반차 날 포함)이면 출근 시각 + 남은 시간 + 점심 겹침으로 퇴근 시각 안내. 마지막 출근일 뒤 연차 시간은 채운 것으로 계산 |
| 퇴근 16:00 부터 | 안내 시각은 max(계산 시각, 16:00). 16시 전이면 "🏃 오늘은 16:00 이후 퇴근하면 돼요", 다 채웠으면 "이미 다 채웠어요! 16:00 이후 퇴근하면 돼요" (16시 지나면 "지금 퇴근해도 돼요"). 오후 반차 날은 12:00, 오후 반반차 날은 14:00 부터 퇴근 가능(회사 기준), 조기퇴근일은 그 날 규칙, 재택은 18:00. 과거 기록 계산은 그대로 |
| 출근 10:00 까지 | 오전 휴가 없이 10:01 이후 출근한 날은 표의 출근 시각을 주황색으로, 휴가 칸에 "10시 이후 출근" 표시 (계산에는 영향 없음, 재택·연차 제외) |
| 지금까지 | (오늘 전 근무일 인정시간 합) − (오늘 전 근무일 수 × 8h) → "🔥 … 초과했어요 / 😢 … 부족해요 / ✅ 딱 맞아요" |
| 하루 평균 | (표준 − 합계 − 미래 등록 휴가 인정 시간) ÷ 남은 근무일(오늘 포함, 종일 휴가·재택 날 제외) |

이모지는 요약 줄에만 씁니다. 일별 표의 결과 칸은 시간만: 넘친 날 "+20분"(빨강), 모자란 날 "-30분"(파랑), 딱 맞으면 "0분"(회색). 시간은 0시간·0분을 생략해 "20분", "2시간", "1시간 50분" 처럼 씁니다. 패널은 화면 오른쪽 520px 세로 패널.

## 북마크 버전 (설치 없이, 추천)

👉 **설치 페이지: <https://oliviacho8400-debug.github.io/naverworks-attendance/install.html>**

웹스토어 등록이나 개발자 모드 없이 북마크 버튼 하나로 씁니다. 확장과 같은 계산·어댑터·화면 코드를 씁니다.
두 가지 방식이 있어요.

| 방식 | 북마크 내용 | 업데이트 |
|---|---|---|
| **자동 업데이트 (로더)** — 추천 | 짧은 로더. 누를 때마다 호스팅된 `nwatt.js` 를 새로 불러옴 (`?v=시각` 으로 캐시 무시) | 서버의 `nwatt.js` 만 바꾸면 모두에게 바로 적용 |
| 자체 완결 (호스팅 전 테스트용) | 코드 전체(약 29KB)가 북마크 안에 들어 있음 | 새 install.html 로 다시 설치해야 함 |

- **사용**: 네이버 웍스 출퇴근 현황 화면에서 북마크를 누르면 화면 오른쪽에 세로 패널이 열리고, 다시 누르면 닫힙니다.
  다른 사이트에서 누르면 "네이버 웍스 출퇴근 현황 화면에서 눌러 주세요" 안내 후 이동할지 묻습니다.
- 설정(패널 접힘 상태, 내 ID)은 네이버 웍스 페이지의 localStorage `nwatt.bm` 키에만 저장. 페이지 전역 변수는 만들지 않습니다.
  로더 방식이어도 근태 데이터는 호스팅 서버로 가지 않습니다 (서버에서는 코드 파일만 받아 옴).
- **팀 배포**: `install.html` 을 열어 "⏱ 근무시간" 버튼을 북마크바로 끌어다 놓으면 끝 (북마크바는 `Ctrl+Shift+B`).
  끌기가 안 되면 페이지의 "주소 복사" 로 직접 추가. 로더 방식은 install.html 도 같이 호스팅되니 주소만 공유하면 됩니다.

### 빌드 (node 불필요)

```powershell
# 자동 업데이트 로더 (호스팅 주소 확정 후). GitHub Pages 용으로 docs 폴더에 출력
powershell -ExecutionPolicy Bypass -File bookmarklet\build.ps1 -BaseUrl https://<github-user>.github.io/<repo> -OutDir docs

# 자체 완결 (호스팅 전 테스트). 기본 출력 dist
powershell -ExecutionPolicy Bypass -File bookmarklet\build.ps1 -Inline
```

출력: `nwatt.js`(앱 전체), `install.html`(배포 페이지), `bookmarklet.txt`(북마크 URL 원문). 테스트용 `tests/generated/bm-test.js` 도 생성 (커밋 안 함).
포함 모듈: `bookmarklet/shim.js`(chrome.storage 대용) + `src/holidays·calc·settings·adapters/index·adapters/naverworks·render` + `bookmarklet/main.js`.

### GitHub Pages 로 호스팅 (무료)

1. GitHub 에 **public** 저장소를 만들고 이 코드를 push (예: `naverworks-attendance`).
2. 로더로 빌드: `build.ps1 -BaseUrl https://<github-user>.github.io/naverworks-attendance -OutDir docs` → `docs/` 커밋·push.
   (Pages 는 브랜치의 루트 `/` 또는 `/docs` 폴더만 배포할 수 있어서 `dist` 대신 `docs` 로 출력합니다.)
3. 저장소 **Settings > Pages** → Source: **Deploy from a branch**, Branch: **main**, 폴더: **/docs** → Save.
4. 1~2분 뒤 `https://<github-user>.github.io/naverworks-attendance/install.html` 이 열리면 그 주소를 팀에 공유.
5. 이후 수정: 코드 고치고 같은 명령으로 빌드 → `docs/` push. 팀원은 아무것도 다시 설치하지 않아도 됩니다.
   (`-BaseUrl` 을 바꾸면 북마크 주소가 바뀌므로 그때만 다시 설치.)

참고: workplace.worksmobile.com 은 현재 Content-Security-Policy 가 없어 외부 script 로드가 됩니다. 나중에 CSP 가 생기면
로더 방식이 막힐 수 있으니 그때는 자체 완결 방식(`-Inline`)으로 배포하세요.

### 테스트

빌드 후 `tests/bookmarklet.html` 을 크롬으로 열기. 자체 완결 북마크와 로더 북마크(이 PC 의 `dist/nwatt.js`)를 실제로 실행해
가짜 fetch(fixture)로 문구·합계·하루 평균, 재택 표시, JWT 헤더, 사이드 패널 크기, 열기/닫기, 전역 오염 여부를 확인합니다.

## 크롬 확장 설치 (각자)

1. 이 저장소 폴더를 받거나 배포된 zip 을 풀어 둡니다 (폴더를 지우면 확장도 사라지니 고정된 위치에).
2. Chrome 주소창에 `chrome://extensions` → 오른쪽 위 **개발자 모드** 켜기.
3. **압축해제된 확장 프로그램을 로드합니다** → `manifest.json` 이 있는 폴더 선택.
4. 네이버 웍스에 로그인하고 **근태 관리 > 출퇴근 현황**(<https://workplace.worksmobile.com/my-space/commute-status>)을 엽니다.
   화면 오른쪽에 ⏱ 세로 패널이 뜨면 성공. ▸ 로 접을 수 있고 접힌 상태는 기억됩니다.
5. 업데이트: 새 버전 폴더로 교체한 뒤 `chrome://extensions` 에서 ↻(새로고침).

설정(⚙ 또는 확장 아이콘 우클릭 → 옵션): 데이터 소스(네이버 웍스 / 샘플), 공휴일 목록 편집.

## 팀 배포

- **간단 배포 (zip)**: 저장소 루트에서
  ```powershell
  Compress-Archive -Path manifest.json, src, popup, options -DestinationPath naverworks-attendance-ext.zip -Force
  ```
  zip 을 팀 드라이브/메신저로 공유 → 각자 압축 풀고 위 "설치" 3단계. 버전을 올릴 땐 `manifest.json` 의 `version` 을 올리세요.
  (개발자 모드 확장은 Chrome 시작 시 경고 배너가 뜰 수 있습니다.)
- **정식 배포**: 회사가 Google Workspace 를 쓰면 Chrome 웹 스토어에 **비공개(도메인 한정)** 로 올리거나,
  관리 콘솔에서 강제 설치 정책으로 배포할 수 있습니다. 이 경우 자동 업데이트가 됩니다.

## 구조

```
manifest.json
src/
  calc.js              계산 규칙 (DOM 없는 순수 함수, NWCalc) ← reference/calc.mjs 를 옮김
  holidays.js          내장 한국 공휴일 2025~2027 + 텍스트 파싱 (NWHolidays)
  settings.js          chrome.storage.local 설정 (NWSettings)
  adapters/index.js    어댑터 레지스트리 + 인터페이스 설명
  adapters/naverworks.js  네이버 웍스 API 어댑터 (+ 순수 변환 함수 NWNaverWorks)
  adapters/mock.js     샘플 데이터 어댑터
  render.js            결과 → HTML, 말하듯이 쓰는 문구, 사이드 패널 CSS (확장·팝업·북마크 공용)
  content.js           오른쪽 세로 사이드 패널 (shadow DOM, 접기 가능), 팝업 요청 응답
  background.js        설정 페이지 열기
popup/                 툴바 팝업
options/               설정 페이지
bookmarklet/           북마크 버전 (shim, 진입점, build.ps1, install 템플릿)
dist/                  북마크 빌드 결과 (nwatt.js, install.html)
tests/                 단위 테스트 + 북마크 테스트 + 패널 미리보기
reference/calc.mjs     원래 계산 스크립트 (참고용)
```

### 어댑터 인터페이스

```js
NWAdapters.register({
  id, name, isMock,
  matchesPage(location) → boolean,
  async fetchMonthRecords(year, month /* 1~12 */, { today, holidays }) →
    [{ date: "YYYY-MM-DD", in?: "HH:MM", out?: "HH:MM",
       leave?: "연차"|"재택"|"오전반차"|"오후반차"|"오전반반차"|"오후반반차",
       workday?: boolean /* 주면 공휴일 목록 대신 근무일 판단에 사용 */ }]
});
```

### 네이버 웍스 어댑터가 쓰는 API (모두 같은 출처, 로그인 쿠키)

1. `GET /apigw/auth-jwt/access-token` → JWT 원문. payload 의 `sub`(empId), `companyId` 로 내 ID 를 얻음
   (실패하면 페이지 Resource Timing 의 출퇴근 목록 URL → 저장된 값 순으로 대체).
2. `GET /my-space/commute-status/list?companyId&fromDate&toDate&empId&_` → `data.addDummyList[]`
   (`checkYmd`, `dayTpCd`, `realInHm`, `realOutHm`, `absenceTime`). `absenceTime` 0800 → 연차, 0400 → 반차, 0200 → 반반차.
   오전/오후는 퇴근 15:00 전이면 오후로 **추정**.
3. `GET /apigw/hrs/-/r2/user/my-absence/history?year&isAnnualOnly=false&absenceCode=ALL&locale=ko_KR`
   (헤더 `Authorization: <JWT>`, `jwt-value-path: URL||/{t}/{c}/{e}/||-5`) → `content[]`
   (`leaveName`, `leaveDay`, `leavePeriodMessage` "2026.12.10(4시간 / 13:30~17:30)").
   재택근무 → 재택(8h 고정), 시간대 시작이 12:00 이후면 오후 휴가. 이 호출이 실패하면 2 의 추정만 사용.

## 테스트

계산 규칙과 네이버 웍스 응답 변환을 실제 응답 형식을 따른 합성 2026년 12월 데이터(fixture, 실제 사람의 기록 아님)로 검증합니다.
**node 가 없어도** 브라우저로 돌릴 수 있어요.

- 브라우저: `tests/test.html` 을 Chrome 으로 열기 (파일 더블클릭). 맨 위에 "✅ N개 모두 통과" 가 나오면 OK.
  확장을 로드한 뒤 `chrome-extension://<확장 ID>/tests/test.html` 로 열어도 됩니다.
- 명령줄(headless Chrome, PowerShell):
  ```powershell
  & "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu --dump-dom "file:///$((Resolve-Path tests/test.html) -replace '\\','/')" | Select-String 'id="summary"'
  ```
- node 가 있으면: `node tests/run-node.js`
- 패널 모양 확인: `tests/preview.html` (가짜 chrome API + fixture). `?today=2026-12-31` 로 마지막 날 퇴근 안내,
  `&collapsed=1` 로 접힌 상태 확인.
