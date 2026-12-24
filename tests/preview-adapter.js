// tests/preview.html 용: fixture 응답을 네이버 웍스 매핑으로 변환해 돌려주는 어댑터
globalThis.NWAdapters.register({
  id: "fixture",
  name: "fixture (2026년 12월, 실제 응답 형식의 합성 데이터)",
  isMock: false,
  matchesPage: () => true,
  async fetchMonthRecords() {
    const N = globalThis.NWNaverWorks;
    return N.applyAbsences(N.parseResponse(globalThis.FIXTURE_COMMUTE_DEC), N.parseAbsenceResponse(globalThis.FIXTURE_ABSENCE_2026));
  },
});

