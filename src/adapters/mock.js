// 목(mock) 어댑터: 실제 어댑터가 준비될 때까지 화면 확인용 샘플 데이터.
// 날짜로 시드를 만들어 같은 날에는 같은 결과가 나온다.
(function (root) {
  "use strict";
  const { workdaysInMonth, clock } = root.NWCalc;

  function rand(seed) {
    let x = 0;
    for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
    return () => { x = (x * 1103515245 + 12345) >>> 0; return x / 4294967296; };
  }

  root.NWAdapters.register({
    id: "mock",
    name: "샘플 데이터 (목)",
    isMock: true,
    matchesPage: () => true,
    async fetchMonthRecords(year, month, ctx) {
      const days = workdaysInMonth(year, month, ctx.holidays).filter((d) => d <= ctx.today);
      return days.map((date, i) => {
        const r = rand(date);
        const inMin = 8 * 60 + 30 + Math.floor(r() * 60); // 08:30~09:29
        const rec = { date, in: clock(inMin), out: clock(inMin + 9 * 60 + Math.floor(r() * 50) - 15) };
        if (i === 2) return { date, leave: "연차" };
        if (i === 4) return { date, in: "10:00", out: "17:10", leave: "오전반반차" };
        if (i === 6) return { date, in: "09:00", out: "14:20", leave: "오후반차" };
        if (i === 8) rec.out = clock(inMin + 11 * 60 + 20); // 10시간 넘은 날
        if (date === ctx.today) delete rec.out; // 오늘은 근무 중
        return rec;
      });
    },
  });
})(globalThis);
