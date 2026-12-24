// 합성 데이터: 네이버 웍스 GET /apigw/hrs/-/r2/user/my-absence/history?year=2026&isAnnualOnly=false 응답 형식.
// 실제 사람의 부재 이력이 아니다. commute-dec.js 합성 데이터와 짝을 맞춤.
(function () {
  // [leaveName, leaveDay, leavePeriodMessage, startDate]
  const ROWS = [
    ["연차", "4시간", "2026.12.30(4시간 / 13:30~17:30)", "20261230"], // 미래에 미리 등록 (오후반차)
    ["연차", "8시간", "2026.12.28(8시간 / 09:00~18:00)", "20261228"], // 미래에 미리 등록 (종일)
    ["연차", "8시간", "2026.12.18(8시간 / 09:00~18:00)", "20261218"],
    ["연차", "2시간", "2026.12.17(2시간 / 08:00~10:00)", "20261217"],
    ["재택근무(금요일)", "1일", "2026.12.11(8시간 / 00:00~23:59)", "20261211"],
    ["연차", "4시간", "2026.12.10(4시간 / 13:30~17:30)", "20261210"],
    ["재택근무(금요일)", "1일", "2026.12.04(8시간 / 00:00~23:59)", "20261204"],
    ["연차", "4시간", "2026.12.03(4시간 / 13:30~17:30)", "20261203"],
    ["연차", "2시간", "2026.11.25(2시간 / 09:00~11:00)", "20261125"],
    ["재택근무(금요일)", "1일", "2026.11.20(8시간 / 00:00~23:59)", "20261120"],
  ];
  globalThis.FIXTURE_ABSENCE_2026 = {
    content: ROWS.map(([leaveName, leaveDay, leavePeriodMessage, startDate], i) => ({
      applSeq: 900001 + i, aprvDocId: 910001 + i, leaveName, leaveDay, leavePeriodMessage, startDate,
      isCalendar: true, hasMessage: false, isNotUpload: true, editable: false,
    })),
    totalAbsnDaysText: "5.5일",
  };
  if (typeof module !== "undefined" && module.exports) module.exports = globalThis.FIXTURE_ABSENCE_2026;
})();
