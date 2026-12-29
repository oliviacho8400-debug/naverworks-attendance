// 계산 규칙 테스트
(function () {
  "use strict";
  const { test, eq } = globalThis.T;
  const C = globalThis.NWCalc;
  const day = (r) => C.dayCredit(r);
  const DEC_HOL = ["2026-12-25"];

  // 2026년 12월 평일(12/25 제외) 중 until 전날까지 전부 09:00~18:00 (딱 8시간)
  const fullMonth = (until, extra = {}) =>
    C.workdaysInMonth(2026, 12, DEC_HOL).filter((d) => d < until).map((date) => ({ date, in: "09:00", out: "18:00", ...(extra[date] || {}) }));

  test("실근무 = (퇴근 − 출근) − 휴게 (웍스 기준: 5시간 미만 0, 5시간 이상 1시간, 11시간 이상 2시간)", () => {
    eq(C.workedMinutes({ in: "09:00", out: "18:00" }), 480);
    eq(C.workedMinutes({ in: "12:30", out: "18:00" }), 270, "5시간 30분 → 휴게 1시간 (점심 겹침과 무관)");
    eq(C.workedMinutes({ in: "13:00", out: "18:00" }), 240, "딱 5시간 → 휴게 1시간");
    eq(C.workedMinutes({ in: "08:00", out: "12:00" }), 240, "4시간 → 휴게 없음");
    eq(C.workedMinutes({ in: "09:00" }), 0, "퇴근 없음");
  });

  test("휴게 단계 경계: 4h59m → 0, 5h → 1h, 10h59m → 1h, 11h → 2h", () => {
    eq([C.restFor(299), C.restFor(300), C.restFor(659), C.restFor(660)], [0, 60, 60, 120]);
    eq(C.workedMinutes({ in: "09:00", out: "13:59" }), 299, "4시간 59분 그대로");
    eq(C.workedMinutes({ in: "09:00", out: "14:00" }), 240, "5시간 − 1시간");
    eq(C.workedMinutes({ in: "08:00", out: "19:00" }), 540, "11시간 − 2시간");
    eq(C.workedMinutes({ in: "08:00", out: "18:59" }), 599, "10시간 59분 − 1시간");
  });

  test("오전 반반차 10:00 출근 17:10 퇴근 → +10분 적립", () => {
    const r = day({ in: "10:00", out: "17:10", leave: "오전반반차" });
    eq([r.worked, r.credit, r.day, r.over], [370, 120, 490, 10]);
  });

  test("반반차 2h + 09:00~16:00 → 2h + 6h = 8h (FAQ: 출퇴근 간격 7시간이면 근로 6시간)", () => {
    eq(day({ in: "09:00", out: "16:00", leave: "오전반반차" }).day, 480);
    eq(day({ in: "09:00", out: "16:00", leave: "오후반반차" }).day, 480);
  });

  test("오전 반차도 늦게 퇴근하면 초과 적립", () => {
    eq(day({ in: "13:00", out: "18:30", leave: "오전반차" }).over, 30, "5시간 30분 − 1시간 + 4시간 = 8시간 30분");
  });

  test("오후 반차/반반차도 휴가 시간 + 실근무 (상한 없음, 초과 적립)", () => {
    eq(day({ in: "09:00", out: "14:10", leave: "오후반차" }).day, 490, "14시 오후반차 + 09:00~14:10 → 5h10m − 1h + 4h = 8h10m (+10분)");
    eq(day({ in: "09:10", out: "17:39", leave: "오후반차", leaveStart: "12:00", leaveEnd: "16:00" }).day, 689, "12~16 오후반차 + 09:10~17:39 → 8h29m − 1h + 4h = 11h29m (휴가 시간대를 빼지 않음)");
    eq(day({ in: "08:00", out: "16:30", leave: "오후반반차" }).over, 90, "8h30m − 1h + 2h = 9h30m");
    eq(day({ in: "09:00", out: "12:30", leave: "오후반차" }).over, -30, "3h30m (휴게 없음) + 4h = 7h30m");
  });

  test("연차·재택은 출퇴근 기록과 상관없이 8시간 고정", () => {
    eq(day({ leave: "연차" }).day, 480);
    eq(day({ in: "09:00", out: "20:00", leave: "연차" }).day, 480);
    eq(day({ leave: "재택" }).day, 480);
    eq(day({ in: "08:00", out: "20:00", leave: "재택" }).over, 0, "재택은 초과 인정 안 함");
  });

  test("leaveMinutes 가 있으면 그 시간을 휴가로 인정", () => {
    eq(day({ in: "09:00", out: "15:00", leave: "오후부재", leaveMinutes: 180 }).day, 480);
  });


  test("표준 = 그 달 평일(주말·공휴일 제외) × 8시간", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-01", holidays: DEC_HOL, records: [] });
    eq([s.workdayCount, s.standard, s.lastWorkday], [22, 176 * 60, "2026-12-31"]);
    eq(C.workdaysInMonth(2026, 2, ["2026-02-16", "2026-02-17", "2026-02-18"]).length, 17);
  });

  test("workdays 를 주면 공휴일 계산 대신 사용", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-01", holidays: [], workdays: ["2026-12-02", "2026-12-01"], records: [] });
    eq([s.workdayCount, s.standard, s.lastWorkday], [2, 960, "2026-12-02"]);
  });

  test("오늘 퇴근 기록이 없으면 근무 중: 합계에서 제외", () => {
    const records = [{ date: "2026-12-01", in: "09:00", out: "19:00" }, { date: "2026-12-02", in: "09:00" }];
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-02", holidays: DEC_HOL, records });
    eq(s.total, 540);
    eq(s.rows[1].status, "today");
    eq(s.rows[2].status, "future");
    eq([s.bank, s.left], [60, 20], "어제까지 +1h, 남은 20일 (오늘 포함, 12/31 조기퇴근일 제외)");
    eq(s.leaveAtText, null, "마지막 근무일이 아니면 퇴근 시각 안내 없음");
  });

  test("지난 날 퇴근 기록 누락은 0시간 + 표시", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-03", holidays: DEC_HOL, records: [{ date: "2026-12-01", in: "09:00" }] });
    eq([s.rows[0].status, s.rows[0].noOut, s.rows[0].day], ["done", true, 0]);
    eq(s.rows[1].status, "missing");
  });

  test("마지막 근무일: 출근 + 남은 시간 + 점심 겹침", () => {
    const at = (inT, extra) => C.computeMonth({
      year: 2026, month: 12, today: "2026-12-31", holidays: DEC_HOL, earlyLeaveDays: [],
      records: [...fullMonth("2026-12-31", extra), { date: "2026-12-31", in: inT }],
    });
    eq(at("09:00").leaveAtText, "18:00");
    eq(at("11:00").leaveAtText, "20:00");
    eq(at("13:30").leaveAtText, "22:30", "13:30 출근도 출퇴근 9시간이면 휴게 1시간 (점심 겹침과 무관)");
    eq(at("09:00", { "2026-12-01": { out: "18:30" } }).leaveAtText, "17:30", "30분 적립분만큼 일찍");
    eq(at("09:00", { "2026-12-01": { out: "18:00", leave: "오전반차" } }).leaveAtText, "16:00", "4시간 적립 → 계산 14:00 이지만 16:00 전에는 퇴근 불가");
    const over = at("09:00", { "2026-12-01": { in: "07:00", out: "23:00" }, "2026-12-02": { in: "07:00", out: "23:00" } });
    eq(over.need <= 0, true, "이미 다 채웠으면 need <= 0");
  });

  test("오늘 오후 반차면 휴가 시간만큼 덜 일해도 됨", () => {
    const s = C.computeMonth({
      year: 2026, month: 12, today: "2026-12-31", holidays: DEC_HOL, earlyLeaveDays: [],
      records: [...fullMonth("2026-12-31"), { date: "2026-12-31", in: "08:00", leave: "오후반차" }],
    });
    eq(s.leaveAtText, "12:00");
  });

  test("시간 표시", () => {
    eq(C.hm(490), "8시간 10분");
    eq(C.hm(-30), "-0시간 30분");
    eq(C.clock(1290), "21:30");
  });

  test("공휴일 목록 파싱", () => {
    const H = globalThis.NWHolidays;
    const { list, errors } = H.parse("2026-12-25 성탄절\n# 주석\n\n2026-01-01 신정\n잘못된 줄");
    eq(list.map((h) => h.date), ["2026-01-01", "2026-12-25"]);
    eq(errors.length, 1);
    eq(H.parse(H.format(H.DEFAULT)).list.length, H.DEFAULT.length);
  });
})();
