// 데이터 소스 어댑터 레지스트리
//
// 어댑터 인터페이스:
//   {
//     id: string, name: string, isMock: boolean,
//     matchesPage(location): boolean          // 이 페이지에서 패널을 띄울지
//     fetchMonthRecords(year, month, ctx): Promise<Record[]>
//   }
//   month 는 1~12. ctx = { today: "YYYY-MM-DD", holidays: string[] }
//   Record = { date: "YYYY-MM-DD", in?: "HH:MM", out?: "HH:MM", leave?: "연차"|"오전반차"|"오후반차"|"오전반반차"|"오후반반차" }
//   - 오늘 아직 퇴근 전이면 out 을 비워 둔다 (근무 중으로 처리됨)
//   - 연차 날은 in/out 없이 { date, leave: "연차" } 면 충분
(function (root) {
  "use strict";
  const registry = {};
  root.NWAdapters = {
    register(a) { registry[a.id] = a; },
    get(id) { return registry[id] || registry.mock; },
    list() { return Object.values(registry); },
  };
})(globalThis);
