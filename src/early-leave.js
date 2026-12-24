// 조기퇴근일 목록 (회사 공지로 일찍 퇴근해도 정해진 시각까지 근무한 것으로 인정되는 날)
//   date: 그 날, earliestOut: 이 시각 이후 퇴근 가능, creditedOut: 그 사이에 퇴근하면 이 시각에 퇴근한 것으로 인정
// 규칙 (calc.js):
//   - earliestOut ~ creditedOut 사이 퇴근 → creditedOut 퇴근으로 인정 (점심 1시간 제외). creditedOut 이후 퇴근은 실제 시각 그대로.
//   - earliestOut 전 퇴근은 인정 없음 (실제대로).
//   - 오전 반차/반반차 쓰고 미출근 → 휴가 + (13:00 ~ creditedOut). 예: 반반차 2h + 5h = 7h, 반차 4h + 5h = 9h. 종일 연차·재택은 8h 그대로.
//   - 근태 시스템 정정이 나중에 일괄로 되므로 API 의 실제 퇴근 시각을 계산기에서 위 규칙으로 보정한다.
// 비슷한 날이 생기면 여기에 한 줄 추가.
(function (root) {
  "use strict";
  const DEFAULT = [
    { date: "2026-12-31", earliestOut: "12:00", creditedOut: "18:00", name: "조기퇴근" }, // 전사 조기퇴근 공지
  ];
  const api = { DEFAULT };
  root.NWEarlyLeave = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
