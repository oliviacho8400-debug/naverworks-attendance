// 설정 (chrome.storage.local 에만 저장. 외부 전송 없음)
(function (root) {
  "use strict";
  const DEFAULTS = {
    adapter: "naverworks", // "naverworks" | "mock"
    holidays: null, // null 이면 내장 목록(NWHolidays.DEFAULT) 사용, 아니면 [{date, name}]
    // 네이버 웍스 어댑터는 API 가 알려 주는 근무일(dayTpCd=WORK)을 쓰고, 공휴일 목록은 API 정보가 없을 때만 쓴다
    collapsed: false, // 패널 접힘 상태
  };

  async function get() {
    const saved = await chrome.storage.local.get(Object.keys(DEFAULTS));
    return { ...DEFAULTS, ...saved };
  }
  const set = (patch) => chrome.storage.local.set(patch);
  const holidayList = (s) => (Array.isArray(s.holidays) ? s.holidays : root.NWHolidays.DEFAULT);
  const holidayDates = (s) => holidayList(s).map((h) => h.date);

  // 로컬 기준 오늘 날짜 "YYYY-MM-DD"
  const todayISO = (d = new Date()) => d.toLocaleDateString("sv-SE");

  root.NWSettings = { DEFAULTS, get, set, holidayList, holidayDates, todayISO };
})(globalThis);
