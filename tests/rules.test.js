// 퇴근 16:00 부터 / 출근 10:00 까지 규칙 테스트
(function () {
  "use strict";
  const { test, eq, ok } = globalThis.T;
  const C = globalThis.NWCalc;
  const R = globalThis.NWRender;
  const H = ["2026-12-25"];
  const NO_EARLY = { earlyLeaveDays: [] };
  // 12/31 을 마지막 근무일로, 그 전날까지 extra 로 적립을 만든다
  const lastDay = (todayRec, extra = {}, opt = NO_EARLY) => C.computeMonth({
    year: 2026, month: 12, today: "2026-12-31", holidays: H, ...opt,
    records: [
      ...C.workdaysInMonth(2026, 12, H).filter((d) => d < "2026-12-31").map((date) => ({ date, in: "09:00", out: "18:00", ...(extra[date] || {}) })),
      { date: "2026-12-31", ...todayRec },
    ],
  });

  test("상수는 한 곳: EARLIEST_OUT 16:00, LATEST_IN 10:00", () => {
    eq([C.EARLIEST_OUT, C.LATEST_IN], ["16:00", "10:00"]);
  });

  test("퇴근 16:00: 계산 15:20 → 16:00 이후", () => {
    // 적립 2시간 40분 → 09:00 + 5시간 20분 + 점심 = 15:20
    const s = lastDay({ in: "09:00" }, { "2026-12-01": { out: "21:40" } });
    eq([s.need, s.leaveAtText, s.leaveAfter], [320, "16:00", true]);
    eq(R.leaveText(s), "🏃 오늘은 16:00 이후 퇴근하면 돼요");
    eq(R.headText({ summary: s }), "⏱ 🔥 지금까지 2시간 40분 초과했어요 · 🏃 16:00 이후 퇴근");
    ok(R.html(s).includes("<b>16:00</b> 이후 퇴근"), "표 오늘 줄");
  });

  test("퇴근 16:00: 계산 17:40 → 17:40 그대로", () => {
    const s = lastDay({ in: "09:00" }, { "2026-12-01": { out: "18:20" } });
    eq([s.leaveAtText, s.leaveAfter], ["17:40", false]);
    eq(R.leaveText(s), "🏃 오늘은 17:40에 퇴근하면 돼요");
  });

  test("퇴근 16:00: 이미 다 채움(need<=0) → 16:00 이후, 16:00 지났으면 지금 퇴근", () => {
    const extra = { "2026-12-01": { in: "07:00", out: "23:00" }, "2026-12-02": { in: "08:00", out: "21:00" } };
    const before = lastDay({ in: "09:00" }, extra, { ...NO_EARLY, nowMin: 14 * 60 });
    ok(before.need <= 0);
    eq([before.leaveAtText, before.leaveAfter, before.canLeaveNow], ["16:00", true, false]);
    eq(R.leaveText(before), "🏃 이미 다 채웠어요! 16:00 이후 퇴근하면 돼요");
    ok(R.headText({ summary: before }).endsWith("· 🏃 16:00 이후 퇴근"));
    ok(R.html(before).includes("<b>16:00</b> 이후 퇴근"));
    const after = lastDay({ in: "09:00" }, extra, { ...NO_EARLY, nowMin: 16 * 60 + 5 });
    eq(after.canLeaveNow, true);
    eq(R.leaveText(after), "🏃 이미 다 채웠어요! 지금 퇴근해도 돼요");
    ok(R.html(after).includes("지금 퇴근 OK") && !R.headText({ summary: after }).includes("퇴근"), "표 오늘 줄·제목줄");
  });

  test("퇴근 16:00 예외: 오후 반차·반반차 날은 휴가 시작이 곧 퇴근", () => {
    eq(lastDay({ in: "08:00", leave: "오후반차" }).leaveAtText, "12:00");
    eq(lastDay({ in: "09:00", leave: "오후반반차" }).leaveAtText, "16:00", "6시간 + 점심 = 16:00 (계산값)");
    eq(lastDay({ in: "08:00", leave: "오후반반차" }).leaveAfter, false);
    eq(lastDay({ in: "08:00", leave: "오후반반차" }).leaveAtText, "15:00", "16:00 제한 안 걸림");
  });

  test("퇴근 16:00 예외: 12/31 조기퇴근일은 그 날 규칙(12:00) 우선", () => {
    const s = lastDay({ in: "09:00" }, {}, {});
    eq([s.leaveAtText, s.leaveAfter], ["12:00", true]);
    eq(R.leaveText(s), "🏃 오늘은 12:00 이후 퇴근하면 돼요");
    const done = lastDay({ in: "09:00" }, { "2026-12-01": { in: "07:00", out: "23:00" }, "2026-12-02": { in: "08:00", out: "21:00" } }, { nowMin: 11 * 60 });
    eq([done.leaveAtText, R.leaveText(done)], ["12:00", "🏃 이미 다 채웠어요! 12:00 이후 퇴근하면 돼요"], "다 채워도 조기퇴근일 시각 기준");
  });

  test("퇴근 16:00: 과거 기록의 근무시간 계산은 그대로 (16시 전 퇴근도 실제대로)", () => {
    eq(C.dayCredit({ in: "08:00", out: "15:00" }).day, 360);
  });

  // 마지막 출근일: 그 달 근무일 중 종일 연차가 아닌 마지막 날
  const month = (today, recs, opt = NO_EARLY) => C.computeMonth({ year: 2026, month: 12, today, holidays: H, ...opt, records: recs });
  const filled = (until) => C.workdaysInMonth(2026, 12, H).filter((d) => d < until).map((date) => ({ date, in: "09:00", out: "18:00" }));

  test("마지막 출근일: 12/31 연차 예정이면 12/30 에 퇴근 안내, 12/31 연차 8시간은 채운 것으로", () => {
    const s = month("2026-12-30", [...filled("2026-12-30"), { date: "2026-12-30", in: "09:00" }, { date: "2026-12-31", leave: "연차" }]);
    eq([s.lastWorkday, s.lastAttendDay], ["2026-12-31", "2026-12-30"]);
    eq([s.need, s.leaveAtText, s.leaveAfter], [480, "18:00", false], "12/31 연차 8h 인정 → 오늘 8h");
    eq(R.leaveText(s), "🏃 오늘은 18:00에 퇴근하면 돼요");
  });

  test("마지막 출근일: 마지막 근무일(연차) 당일에는 안내 없음", () => {
    const s = month("2026-12-31", [...filled("2026-12-31"), { date: "2026-12-31", leave: "연차" }]);
    eq([s.lastAttendDay, s.leaveAtText, s.need], ["2026-12-30", null, null]);
    eq(R.leaveText(s), null);
  });

  test("마지막 출근일: 재택은 출근일 → 🏠 18:00, 반차 날도 출근일", () => {
    const r = month("2026-12-30", [...filled("2026-12-30"), { date: "2026-12-30", leave: "재택" }, { date: "2026-12-31", leave: "연차" }]);
    eq([r.lastAttendDay, r.remoteToday], ["2026-12-30", true]);
    eq(R.leaveText(r), "🏠 오늘은 재택이라 18:00 퇴근이에요");
    const h = month("2026-12-30", [...filled("2026-12-30"), { date: "2026-12-30", in: "09:00" }, { date: "2026-12-31", leave: "오전반차" }]);
    eq([h.lastAttendDay, h.leaveAtText], ["2026-12-31", null], "반차 날(12/31)이 마지막 출근일 → 12/30 은 안내 없음");
  });

  test("마지막 출근일 + 16:00 + 연차 여러 날: 12/29 출근, 12/30·31 연차 → 적립 있으면 16:00 이후", () => {
    const recs = [...filled("2026-12-29"), { date: "2026-12-29", in: "09:00" }, { date: "2026-12-30", leave: "연차" }, { date: "2026-12-31", leave: "연차" }];
    recs[0].out = "21:40"; // 12/1 12시간 40분 − 휴게 2시간 = +2시간 40분
    const s = month("2026-12-29", recs);
    eq([s.lastAttendDay, s.need, s.leaveAtText, s.leaveAfter], ["2026-12-29", 320, "16:00", true], "계산 15:20 → 16:00 이후");
  });


  // 회사 기준: 휴가는 "몇 시간 썼는지"로만 보고, 출퇴근은 찍은 시각 그대로 (휴가 시간대와 겹쳐도 각각 계산)
  const leaveDay = (rec) => C.computeMonth({ year: 2026, month: 12, today: "2026-12-02", holidays: H, ...NO_EARLY,
    records: [{ date: "2026-12-01", ...rec }] }).rows[0];

  test("오전 반반차 08:30~10:30 + 10:23 출근 → 10:23 그대로 (휴가 끝으로 올리지 않음)", () => {
    const r = leaveDay({ in: "10:23", out: "18:30", leave: "오전반반차", leaveStart: "08:30", leaveEnd: "10:30" });
    eq([r.in, r.worked, r.day], ["10:23", 427, 547], "8h07m − 휴게 1h + 2h");
    ok(!/class="adj"|title="실제 출근/.test(R.html(C.computeMonth({ year: 2026, month: 12, today: "2026-12-02", holidays: H, ...NO_EARLY,
      records: [{ date: "2026-12-01", in: "10:23", out: "18:30", leave: "오전반반차", leaveEnd: "10:30" }] }))), "점선 밑줄·툴팁 없음");
  });

  test("오전 반차 09:00~13:00 + 12:50 출근 → 12:50 그대로", () => {
    const r = leaveDay({ in: "12:50", out: "18:00", leave: "오전반차", leaveEnd: "13:00" });
    eq([r.in, r.worked, r.day], ["12:50", 250, 490], "5h10m − 휴게 1h + 4h");
  });

  test("마지막 출근일 퇴근 안내: 휴가 시간을 더하고 휴게 단계로 계산", () => {
    const base = C.workdaysInMonth(2026, 12, H).filter((d) => d < "2026-12-31").map((date) => ({ date, in: "09:00", out: "18:00" }));
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, ...NO_EARLY,
      records: [...base, { date: "2026-12-31", in: "10:23", leave: "오전반반차", leaveEnd: "10:30" }] });
    eq([s.need, s.leaveAtText], [360, "17:23"], "반반차 2h → 6h 필요 → 10:23 + 6h + 휴게 1h");
    const short = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, ...NO_EARLY,
      records: [...base.map((x, i) => (i < 2 ? { ...x, in: "08:00", out: "22:00" } : x)), { date: "2026-12-31", in: "09:00", leave: "오전반반차" }] });
    eq([short.need, short.leaveAtText, short.leaveAfter], [-120, "16:00", true], "다 채웠어도 16:00 이후 (12/1·12/2 각 14h − 휴게 2h = +4h)");
    const small = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, ...NO_EARLY,
      records: [...base.map((x, i) => (i === 0 ? { ...x, out: "19:40" } : x)), { date: "2026-12-31", in: "09:00", leave: "오후반반차" }] });
    eq([small.need, small.leaveAtText, small.leaveAfter], [260, "14:00", true], "4h20m 필요 → 휴게 없이 13:20 → 오후 반반차는 14:00 부터");
  });

  test("부재 일정 반영 시 오전 휴가 끝 시각(leaveEnd)을 기록에 남김", () => {
    const N = globalThis.NWNaverWorks;
    const [m] = N.applyAbsences([{ date: "2026-12-01", workday: true, in: "10:23", out: "18:30", leave: "오전반반차" }],
      [{ date: "2026-12-01", kind: "연차", minutes: 120, start: "08:30", end: "10:30" }]);
    eq([m.leave, m.leaveEnd], ["오전반반차", "10:30"]);
    const [p] = N.applyAbsences([{ date: "2026-12-01", workday: true, in: "08:30", out: "13:30" }],
      [{ date: "2026-12-01", kind: "연차", minutes: 240, start: "13:30", end: "17:30" }]);
    eq([p.leave, p.leaveStart, p.leaveEnd], ["오후반차", "13:30", "17:30"], "오후 휴가도 시간대를 남김 (휴가 뒤 다시 일한 경우 계산용)");
  });

  // 오후 휴가도 휴가 시간 + 실근무 (상한·시간대 차감 없음)
  test("14시 오후반차(4h) + 09:00~14:10 → 8시간 10분 (+10분)", () => {
    const r = leaveDay({ in: "09:00", out: "14:10", leave: "오후반차", leaveStart: "14:00", leaveEnd: "18:00" });
    eq([r.worked, r.day, r.over], [250, 490, 10]);
  });

  test("12~16 오후반차(4h) + 09:10~17:39 → 11시간 29분 (+3시간 29분)", () => {
    const r = leaveDay({ in: "09:10", out: "17:39", leave: "오후반차", leaveStart: "12:00", leaveEnd: "16:00" });
    eq([r.worked, r.day, r.over], [449, 689, 209], "8h29m − 휴게 1h + 4h");
    eq(R.dayText(r.over), "+3시간 29분");
  });

  test("휴가 시간대를 몰라도 같은 공식 (오후반차 + 08:00~18:30 → 9h30m + 4h)", () => {
    eq(leaveDay({ in: "08:00", out: "18:30", leave: "오후반차" }).day, 810);
  });

  test("마지막 출근일 + 오후반차: 퇴근 가능 시각 하한은 12:00 (16시 제한 예외)", () => {
    const base = C.workdaysInMonth(2026, 12, H).filter((d) => d < "2026-12-31").map((date) => ({ date, in: "09:00", out: "18:00" }));
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, ...NO_EARLY,
      records: [...base, { date: "2026-12-31", in: "09:00", leave: "오후반차", leaveStart: "14:00", leaveEnd: "18:00" }] });
    eq([s.need, s.leaveAtText, s.leaveAfter], [240, "13:00", false], "4h 필요 → 휴게 없이 13:00");
    const done = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, ...NO_EARLY,
      records: [...base.map((x, i) => (i === 0 ? { ...x, out: "21:00" } : x)), { date: "2026-12-31", in: "09:00", leave: "오후반차" }] });
    eq([done.leaveAtText, done.leaveAfter], ["12:00", true], "2h 만 더 일하면 되지만(11:00) 오후 반차는 12:00 부터");
  });

  test("출근 10:00: 10:00 정상, 10:01 표시, 오전 반반차 10:30 정상", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-04", holidays: H, ...NO_EARLY, records: [
      { date: "2026-12-01", in: "10:00", out: "19:00" },
      { date: "2026-12-02", in: "10:01", out: "19:01" },
      { date: "2026-12-03", in: "10:30", out: "17:30", leave: "오전반반차" },
    ] });
    eq(s.rows.slice(0, 3).map((x) => x.lateIn), [false, true, false]);
    eq(s.rows[1].day, 480, "근무시간 계산은 그대로");
    const html = R.html(s);
    ok(html.includes('<td><span class="late">10:01</span> ~ 19:01</td><td class="l"><span class="lt">10시 이후 출근</span></td>'), "출근 시각 주황 + 휴가 칸 작은 표시");
    ok(html.includes("<td>10:00 ~ 19:00</td>") && html.includes("<td>10:30 ~ 17:30</td>"), "정상인 날은 표시 없음");
    eq((html.match(/10시 이후 출근/g) || []).length, 1);
  });

  test("출근 10:00 대상 아님: 재택·연차·오전 반차, 오늘 출근 기록 없음 / 오늘 늦은 출근은 표시", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-07", holidays: H, ...NO_EARLY, records: [
      { date: "2026-12-01", in: "11:00", out: "20:00", leave: "재택" },
      { date: "2026-12-02", leave: "연차" },
      { date: "2026-12-03", in: "13:00", out: "18:30", leave: "오전반차" },
      { date: "2026-12-04", in: "10:20", out: "13:00", leave: "오후반차" },
      { date: "2026-12-07", in: "10:15" },
    ] });
    eq(s.rows.slice(0, 5).map((x) => !!x.lateIn), [false, false, false, true, true]);
    ok(R.html(s).includes('<td class="l">오후반차 · <span class="lt">10시 이후 출근</span></td>'), "휴가가 있으면 · 로 이어서");
    const none = C.computeMonth({ year: 2026, month: 12, today: "2026-12-01", holidays: H, records: [] });
    ok(!R.html(none).includes("10시 이후 출근"), "오늘 출근 기록 없으면 표시 안 함");
  });
})();
