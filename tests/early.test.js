// 조기퇴근일(2026-12-31) 규칙 + 08:00 출근 인정 테스트
(function () {
  "use strict";
  const { test, eq, ok } = globalThis.T;
  const C = globalThis.NWCalc;
  const R = globalThis.NWRender;
  const H = ["2026-12-25"];
  const E = { date: "2026-12-31", earliestOut: "12:00", creditedOut: "18:00", name: "조기퇴근" };
  const day = (r) => C.dayCredit(r, E);
  const before = (until, extra = {}) =>
    C.workdaysInMonth(2026, 12, H).filter((d) => d < until).map((date) => ({ date, in: "09:00", out: "18:00", ...(extra[date] || {}) }));

  test("기본 조기퇴근일 목록에 2026-12-31 (12:00 이후 퇴근, 18:00 인정)", () => {
    eq(globalThis.NWEarlyLeave.DEFAULT[0], E);
  });

  test("조기퇴근일: 12:00~18:00 퇴근은 18:00 퇴근으로 인정 (출근 시각에 따라 9h / 8h / 7h)", () => {
    eq(day({ in: "08:00", out: "12:30" }).day, 540, "08시 출근 = 9시간");
    eq(day({ in: "09:00", out: "13:00" }).day, 480, "09시 출근 = 8시간");
    eq(day({ in: "10:00", out: "15:00" }).day, 420, "10시 출근 = 7시간");
    eq(day({ in: "09:00", out: "12:00" }).day, 480, "12:00 정각 퇴근도 인정");
    ok(day({ in: "09:00", out: "13:00" }).earlyApplied);
  });

  test("조기퇴근일: 18:00 이후 퇴근은 실제 시각 그대로, 12:00 전 퇴근은 인정 없음", () => {
    eq(day({ in: "09:00", out: "19:00" }).day, 540, "추가 인정 없음");
    eq(day({ in: "09:00", out: "11:30" }).day, 150, "12:00 전 퇴근은 실제대로");
    eq(day({ in: "09:00", out: "11:30" }).earlyApplied, false);
  });

  test("조기퇴근일: 오전 반반차·반차 쓰고 미출근 → 휴가 + 5시간, 종일 연차는 8시간", () => {
    eq(day({ leave: "오전반반차" }).day, 420, "2h + 5h = 7h");
    eq(day({ leave: "오전반차" }).day, 540, "4h + 5h = 9h");
    eq(day({ leave: "연차" }).day, 480);
    eq(C.dayCredit({ leave: "오전반차" }).day, 240, "조기퇴근일이 아니면 휴가 시간만");
  });

  test("월 계산: 12/31 행에 조기퇴근 표시, 실제 퇴근 13:00 이어도 18:00 인정", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2027-01-04", holidays: H,
      records: [...before("2026-12-31"), { date: "2026-12-31", in: "09:00", out: "13:00" }] });
    const r = s.rows.find((x) => x.date === "2026-12-31");
    eq([r.earlyDay, r.day, r.earlyApplied], ["조기퇴근", 480, true]);
    eq(s.total, s.standard, "딱 맞음");
    const html = R.html(s);
    ok(html.includes("<td>09:00 ~ 13:00</td><td class=\"l\">조기퇴근</td><td class=\"w\">8시간</td>"), "표: 09:00 ~ 13:00 | 조기퇴근 | 8시간");
  });

  test("마지막 근무일(조기퇴근일): 18:00 인정으로 채워지면 12:00 이후 퇴근 안내", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H,
      records: [...before("2026-12-31"), { date: "2026-12-31", in: "09:00" }] });
    eq([s.need, s.leaveAtText, s.leaveAfter], [480, "12:00", true]);
    eq(R.leaveText(s), "🏃 오늘은 12:00 이후 퇴근하면 돼요");
    eq(R.headText({ summary: s }), "⏱ ✅ 지금까지 딱 맞아요 · 🏃 12:00 이후 퇴근");
    ok(R.html(s).includes("<b>12:00</b> 이후 퇴근"), "오늘 행");
  });

  test("마지막 근무일(조기퇴근일): 18:00 인정으로도 모자라면 필요한 실제 퇴근 시각", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H,
      records: [...before("2026-12-31", { "2026-12-01": { out: "16:00" } }), { date: "2026-12-31", in: "09:00" }] });
    eq([s.need, s.leaveAtText, s.leaveAfter], [600, "20:00", false], "10시간 필요 → 09:00 + 10h + 점심");
    eq(R.leaveText(s), "🏃 오늘은 20:00에 퇴근하면 돼요");
  });

  test("마지막 근무일(조기퇴근일): 오후 반차면 반차 시간 빼고 12:00 이후", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H,
      records: [...before("2026-12-31"), { date: "2026-12-31", in: "09:00", leave: "오후반차" }] });
    eq([s.need, s.leaveAtText, s.leaveAfter], [240, "12:00", true]);
  });

  test("남은 시간·하루 평균: 미래 조기퇴근일은 예상 인정 시간(09:00 출근 가정 8h, 오전반차 9h)을 반영하고 남은 일수에서 제외", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-29", holidays: H, records: before("2026-12-29") });
    const f = s.rows.find((x) => x.date === "2026-12-31");
    eq([f.status, f.earlyDay, f.plannedCredit, f.plannedFull], ["future", "조기퇴근", 480, true]);
    eq([s.plannedCredit, s.remaining, s.left, s.perDay, s.earlySkipped], [480, 960, 2, 480, 1]);
    eq(R.restDetail(s), "남은 2일 · 하루 평균 8시간 (조기퇴근일 제외)");
    ok(R.html(s).includes("<td>예정</td><td>조기퇴근</td>"), "표: 예정 | 조기퇴근");
    const s2 = C.computeMonth({ year: 2026, month: 12, today: "2026-12-29", holidays: H,
      records: [...before("2026-12-29"), { date: "2026-12-31", leave: "오전반차" }] });
    eq([s2.plannedCredit, s2.remaining], [540, 900], "오전반차 + 미출근 예상 9h");
    ok(R.html(s2).includes("<td>예정</td><td>오전반차 · 조기퇴근</td>"));
  });

  test("08:00 이전 출근은 08:00 출근으로 계산·표시", () => {
    eq(C.workedMinutes({ in: "07:30", out: "17:00" }), 480);
    eq(C.workedMinutes({ in: "07:59", out: "17:00" }), 480);
    eq(C.workedMinutes({ in: "08:10", out: "17:10" }), 480, "08:00 이후는 그대로");
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-03", holidays: H, earlyLeaveDays: [],
      records: [{ date: "2026-12-01", in: "07:30", out: "17:00" }, { date: "2026-12-02", in: "07:59", out: "19:00" }] });
    const r1 = s.rows[0], r2 = s.rows[1];
    eq([r1.in, r1.day, r1.over], ["08:00", 480, 0]);
    eq([r2.in, r2.day, r2.over], ["08:00", 540, 60], "08:00~19:00 = 11시간 − 휴게 2시간");
    ok(R.html(s).includes("<td>08:00 ~ 17:00</td>"), "표에 08:00 으로 표시");
  });

  test("08:00 보정은 마지막 날 퇴근 시각·조기퇴근 인정에도 적용", () => {
    const last = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, earlyLeaveDays: [],
      records: [...before("2026-12-31"), { date: "2026-12-31", in: "07:30" }] });
    eq(last.leaveAtText, "17:00", "08:00 + 8h + 점심 (07:30 기준이면 16:30)");
    eq(C.dayCredit({ in: "07:00", out: "12:30" }, E).day, 540, "조기퇴근: 08:00 출근 기준 9시간 (07:00 기준이면 10시간)");
  });
})();
