// 말하듯이 쓰는 문구 + 재택 고정 규칙 테스트
(function () {
  "use strict";
  const { test, eq, ok } = globalThis.T;
  const C = globalThis.NWCalc;
  const R = globalThis.NWRender;
  const DEC_HOL = ["2026-12-25"];
  const fullMonth = (until) =>
    C.workdaysInMonth(2026, 12, DEC_HOL).filter((d) => d < until).map((date) => ({ date, in: "09:00", out: "18:00" }));

  test("시간 표기: 0시간·0분 생략, 부호 없음", () => {
    eq([C.dur(20), C.dur(120), C.dur(110), C.dur(-60), C.dur(0), C.dur(10560)], ["20분", "2시간", "1시간 50분", "1시간", "0분", "176시간"]);
  });

  test("하루 줄 문구", () => {
    eq(R.dayText(20, false), "🔥 20분 넘쳤어요");
    eq(R.dayText(-30, false), "😢 30분 모자라요");
    eq(R.dayText(0, false), "✅ 딱 맞아요");
    eq(R.dayText(150, true), "🔥 2시간 30분 넘쳤어요 🎁 휴가 생겼어요");
  });

  test("요약 문구", () => {
    eq(R.bankText(110), "🔥 지금까지 1시간 50분 넘쳤어요");
    eq(R.bankText(-120), "😢 지금까지 2시간 모자라요");
    eq(R.bankText(0), "✅ 지금까지 딱 맞아요");
    eq(R.restText({ diff: -2290, remaining: 2290, left: 5, perDay: 458 }), "이번 달 38시간 10분 더 일하면 돼요 (남은 5일, 하루 평균 7시간 38분)");
    eq(R.restText({ diff: -60, remaining: 60, left: 0, perDay: 0 }), "이번 달 1시간 더 일하면 돼요");
    eq(R.restText({ diff: 30, remaining: 0, left: 0, perDay: 0 }), "🎉 이번 달 다 채웠어요 (30분 넘쳤어요)");
  });

  test("제목줄 요약", () => {
    eq(R.headText(null), "⏱ 근무시간 계산 중…");
    eq(R.headText({ error: "x" }), "⏱ 근무시간 (오류)");
    eq(R.headText({ summary: { bank: 110, leaveAtText: null } }), "⏱ 🔥 지금까지 1시간 50분 넘쳤어요");
    eq(R.headText({ summary: { bank: -40, leaveAtText: "17:40", need: 100 } }), "⏱ 😢 지금까지 40분 모자라요 · 🏃 17:40 퇴근");
  });

  test("마지막 근무일 퇴근 문구 유지", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: DEC_HOL,
      records: [...fullMonth("2026-12-31"), { date: "2026-12-31", in: "09:40" }] });
    eq(R.leaveText(s), "🏃 오늘은 18:40에 퇴근하면 돼요");
  });

  test("재택: 09:00~18:00 고정, 출퇴근 기록 무시, 초과 없음", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-10", holidays: DEC_HOL,
      records: [{ date: "2026-12-04", in: "07:00", out: "21:00", leave: "재택" }, { date: "2026-12-11", leave: "재택" }] });
    const r = s.rows.find((x) => x.date === "2026-12-04");
    eq([r.in, r.out, r.remote, r.day, r.over, r.bonus], ["09:00", "18:00", true, 480, 0, false]);
    const html = R.html(s);
    ok(html.includes("09:00 ~ 18:00 (재택)"), "표에 09:00 ~ 18:00 (재택)");
    const f = s.rows.find((x) => x.date === "2026-12-11");
    eq([f.status, f.planned, s.total], ["future", "재택", 480], "미래 재택은 아직 합계에 안 들어감");
    ok(html.includes("예정 · 재택"));
  });

  test("오늘이 재택 + 마지막 근무일이면 퇴근 시각 계산 없이 18:00 안내", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: DEC_HOL,
      records: [...fullMonth("2026-12-31"), { date: "2026-12-31", in: "08:00", leave: "재택" }] });
    eq([s.remoteToday, s.leaveAtText], [true, null]);
    eq(R.leaveText(s), "🏠 오늘은 재택이라 18:00 퇴근이에요");
    eq(s.total, s.standard, "재택 8시간 포함해서 딱 맞음");
    ok(R.headText({ summary: s }).includes("🏠 18:00 퇴근"));
  });

  test("재택이 아닌 마지막 날은 재택 안내 없음", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-30", holidays: DEC_HOL,
      records: [{ date: "2026-12-30", leave: "재택" }] });
    eq(s.remoteToday, false);
  });

  test("표 HTML 에 옛 표현이 없음", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-24", holidays: DEC_HOL,
      records: [{ date: "2026-12-01", in: "09:00", out: "18:20" }, { date: "2026-12-02", in: "09:00", out: "17:00" }, { date: "2026-12-03", in: "08:00", out: "19:30" }] });
    const html = R.html(s);
    ok(!/\+0시간|-1시간|적립|부족|휴가 발생/.test(html), "옛 표현");
    ok(html.includes("🔥 20분 넘쳤어요") && html.includes("😢 1시간 모자라요") && html.includes("🎁 휴가 생겼어요"));
  });
})();
