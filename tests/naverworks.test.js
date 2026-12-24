// 네이버 웍스 어댑터 매핑 테스트 (실제 응답 형식의 합성 12월 fixture)
(function () {
  "use strict";
  const { test, eq, ok } = globalThis.T;
  const C = globalThis.NWCalc;
  const N = globalThis.NWNaverWorks;
  const json = globalThis.FIXTURE_COMMUTE_DEC;

  const compute = (records, today, extra = {}) => C.computeMonth({ ...extra,
    year: 2026, month: 12, today, holidays: [],
    workdays: records.filter((r) => r.workday).map((r) => r.date), records,
  });

  test("응답 → 기록 변환", () => {
    const recs = N.parseResponse(json);
    eq(recs.length, 31, "하루 1개 (list 중복 제거)");
    const by = Object.fromEntries(recs.map((r) => [r.date, r]));
    eq(by["2026-12-01"], { date: "2026-12-01", workday: true, in: "09:00", out: "18:20" });
    eq(by["2026-12-03"].leave, "오후반차", "13:30 퇴근 + 부재 4시간");
    eq(by["2026-12-04"].leave, "연차");
    eq(by["2026-12-24"], { date: "2026-12-24", workday: true, in: "09:00" });
    eq(by["2026-12-17"].leave, "오전반반차", "17:10 퇴근 + 부재 2시간");
    eq([by["2026-12-25"].workday, by["2026-12-26"].workday, by["2026-12-27"].workday], [false, false, false]);
  });

  test("12월 fixture 검증값 (12/24 기준)", () => {
    const s = compute(N.parseResponse(json), "2026-12-24");
    eq(s.workdayCount, 22);
    eq(C.hm(s.standard), "176시간 00분");
    eq(C.hm(s.total), "137시간 50분", "12/1~12/23 합계");
    eq(C.hm(s.bank), "1시간 50분", "어제까지 +1h 50m 적립");
    eq(s.left, 4, "12/24~12/30 (12/31 조기퇴근일은 18:00 인정 예상이라 제외)");
    eq([C.dur(s.plannedCredit), C.dur(s.remaining), C.dur(s.perDay)], ["8시간", "30시간 10분", "7시간 33분"], "12/31 예상 8시간 반영");
    eq(C.dur(compute(N.parseResponse(json), "2026-12-24", { earlyLeaveDays: [] }).perDay), "7시간 38분", "조기퇴근일 없으면 남은 5일 하루 평균");
    eq(s.rows.find((x) => x.date === "2026-12-24").status, "today");
    eq(s.leaveAtText, null);
  });

  test("12/31(마지막 근무일)이면 퇴근 시각 안내", () => {
    // 12/24~12/30 을 정확히 8시간씩 채웠다고 가정
    const recs = N.parseResponse(json).map((r) =>
      r.workday && r.date >= "2026-12-24" && r.date <= "2026-12-30" ? { ...r, in: "09:00", out: "18:00" } : r);
    recs.find((r) => r.date === "2026-12-31").in = "09:00";
    eq(compute(recs, "2026-12-31", { earlyLeaveDays: [] }).leaveAtText, "16:10", "적립 1h 50m 만큼 일찍 (조기퇴근 규칙 없을 때)");
    const e = compute(recs, "2026-12-31");
    eq([e.leaveAtText, e.leaveAfter], ["12:00", true], "조기퇴근일: 6h10m 필요 ≤ 18:00 인정 8h → 12:00 이후 퇴근");
  });

  test("부재 시간 → 휴가 종류 (15시 추정)", () => {
    eq(N.leaveOf(480, null), { leave: "연차", leaveLabel: "연차·재택" });
    eq(N.leaveOf(240, "17:30"), { leave: "오전반차" });
    eq(N.leaveOf(240, "13:00"), { leave: "오후반차" });
    eq(N.leaveOf(120, "14:59"), { leave: "오후반반차" });
    eq(N.leaveOf(120, null), { leave: "오전반반차" }, "근무 중이면 오전으로");
    eq(N.leaveOf(180, "18:00").leaveMinutes, 180);
    eq(N.leaveOf(0, "18:00"), {});
  });

  test("부재 일정 응답 파싱 (fixture)", () => {
    const abs = N.parseAbsenceResponse(globalThis.FIXTURE_ABSENCE_2026);
    eq(abs.length, 10);
    const by = Object.fromEntries(abs.map((a) => [a.date, a]));
    eq(by["2026-12-11"], { date: "2026-12-11", kind: "재택근무(금요일)", minutes: 480, start: "00:00", end: "23:59" });
    eq(by["2026-12-18"], { date: "2026-12-18", kind: "연차", minutes: 480, start: "09:00", end: "18:00" });
    eq(by["2026-12-10"], { date: "2026-12-10", kind: "연차", minutes: 240, start: "13:30", end: "17:30" });
    eq(by["2026-11-25"], { date: "2026-11-25", kind: "연차", minutes: 120, start: "09:00", end: "11:00" });
  });

  test("부재 일정 파싱: 형식이 다른 항목도 방어적으로", () => {
    const abs = N.parseAbsenceResponse({ content: [
      { leaveName: "연차", leaveDay: "3일", leavePeriodMessage: "2026.12.28 ~ 2026.12.30(3일)", startDate: "20261228" },
      { leaveName: "경조휴가", leaveDay: "1일", leavePeriodMessage: "", startDate: "20261231" },
      { leaveName: "연차", leaveDay: "4시간", leavePeriodMessage: "2026.12.02(4시간 / 9:00~13:00)", startDate: "20261202" },
    ] });
    eq(abs.map((a) => `${a.date}/${a.minutes}`), ["2026-12-28/480", "2026-12-29/480", "2026-12-30/480", "2026-12-31/480", "2026-12-02/240"]);
    eq(abs[4].start, "09:00");
    eq([N.durationMinutes("1일"), N.durationMinutes("4시간"), N.durationMinutes("2시간 30분"), N.durationMinutes("0.5일"), N.durationMinutes("")], [480, 240, 150, 240, null]);
  });

  test("12월 fixture: 부재 일정 반영 → 재택·연차·오전/오후 확정, 지금까지는 그대로", () => {
    const recs = N.applyAbsences(N.parseResponse(json), N.parseAbsenceResponse(globalThis.FIXTURE_ABSENCE_2026));
    const by = Object.fromEntries(recs.map((r) => [r.date, r]));
    eq(["2026-12-04", "2026-12-11", "2026-12-18"].map((d) => by[d].leave), ["재택", "재택", "연차"]);
    eq(by["2026-12-18"].leaveLabel, "연차", "부재 일정으로 연차 확정");
    eq(["2026-12-03", "2026-12-10", "2026-12-17"].map((d) => by[d].leave), ["오후반차", "오후반차", "오전반반차"]);
    const s = compute(recs, "2026-12-24");
    eq([C.dur(s.total), C.dur(s.bank)], ["137시간 50분", "1시간 50분"], "지난 날만");
    // 미래 등록: 12/28 연차(8h, 남은 일수에서 제외) + 12/30 오후반차(4h)
    eq([s.plannedCredit, C.dur(s.remaining), s.left, C.dur(s.perDay)], [1200, "18시간 10분", 3, "6시간 3분"], "12/28 연차 + 12/30 오후반차 + 12/31 조기퇴근 예상 8h");
    const f28 = s.rows.find((x) => x.date === "2026-12-28"), f30 = s.rows.find((x) => x.date === "2026-12-30");
    eq([f28.status, f28.planned, f30.status, f30.planned], ["future", "연차", "future", "오후반차"]);
    eq(s.total, 8270, "미래 휴가는 합계에 안 들어감");
  });

  test("부재 일정은 이번 달 것만 사용 (다른 달·다음 달 항목 무시)", () => {
    const abs = [
      { date: "2026-11-25", kind: "연차", minutes: 120, start: "09:00", end: "11:00" },
      { date: "2026-12-28", kind: "연차", minutes: 480, start: "09:00", end: "18:00" },
      { date: "2027-01-04", kind: "연차", minutes: 480, start: "09:00", end: "18:00" },
    ];
    eq(N.absencesInMonth(abs, 2026, 12).map((a) => a.date), ["2026-12-28"]);
    eq(N.absencesInMonth(abs, 2027, 1).map((a) => a.date), ["2027-01-04"]);
  });

  test("미래 등록 휴가: 종일은 남은 일수에서 빼고, 반차는 시간만 빼고, 마지막 날 퇴근 시각에도 반영", () => {
    const H = ["2026-12-25"];
    const base = C.workdaysInMonth(2026, 12, H).filter((d) => d < "2026-12-28").map((date) => ({ date, in: "09:00", out: "18:00" }));
    // 오늘 12/28 근무 중, 12/29 연차, 12/30 재택, 12/31 오후반반차 (미리 등록)
    const recs = [...base, { date: "2026-12-28", in: "09:00" }, { date: "2026-12-29", leave: "연차" },
      { date: "2026-12-30", leave: "재택" }, { date: "2026-12-31", leave: "오후반반차" }];
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-28", holidays: H, records: recs, earlyLeaveDays: [] });
    eq([s.plannedCredit, s.remaining, s.left], [480 + 480 + 120, 4 * 480 - 1080, 2], "남은 일: 12/28, 12/31");
    eq(s.perDay, 420, "(1920 - 1080) / 2");
    eq(s.bank, 0);
    // 마지막 날(12/31) 오후반반차 등록 + 출근 중: 2시간 덜 일하면 됨
    const last = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: H, earlyLeaveDays: [],
      records: [...C.workdaysInMonth(2026, 12, H).filter((d) => d < "2026-12-31").map((date) => ({ date, in: "09:00", out: "18:00" })),
        { date: "2026-12-31", in: "09:00", leave: "오후반반차" }] });
    eq(last.leaveAtText, "16:00", "09:00 + 6시간 + 점심");
  });

  test("부재 일정으로 보정: 재택 / 오전·오후", () => {
    const recs = [
      { date: "2026-12-18", workday: true, leave: "연차", leaveLabel: "연차·재택" },
      { date: "2026-12-10", workday: true, in: "08:30", out: "16:30", leave: "오전반차" },
      { date: "2026-12-11", workday: true, in: "08:00", out: "13:00", leave: "오후반차" },
      { date: "2026-12-04", workday: true, leave: "연차", leaveLabel: "연차·재택" },
    ];
    const out = N.applyAbsences(recs, [
      { date: "2026-12-18", kind: "재택근무(금요일)", minutes: 480, start: "00:00", end: "23:59" },
      { date: "2026-12-10", kind: "연차", minutes: 240, start: "13:30", end: "17:30" },
      { date: "2026-12-11", kind: "연차", minutes: 240, start: "08:00", end: "12:00" },
      { date: "2026-12-04", kind: "연차", minutes: 480 },
    ]);
    eq([out[0].leave, out[0].leaveLabel], ["재택", "재택"]);
    eq(out[1].leave, "오후반차", "13:30~ 부재면 오후");
    eq(out[2].leave, "오전반차", "08:00~ 부재면 오전");
    eq([out[3].leave, out[3].leaveLabel], ["연차", "연차"]);
  });

  test("재택 등록일은 출퇴근 기록이 있어도 8시간 고정", () => {
    const [r] = N.applyAbsences([{ date: "2026-12-18", workday: true, in: "08:00", out: "20:00" }],
      [{ date: "2026-12-18", kind: "재택근무(금요일)", minutes: 480, start: "00:00", end: "23:59" }]);
    eq(C.dayCredit(r).day, 480);
  });

  test("출퇴근 API 에 부재가 없어도 부재 일정이 있으면 반영", () => {
    const [r] = N.applyAbsences([{ date: "2026-11-25", workday: true, in: "11:00", out: "18:10" }],
      [{ date: "2026-11-25", kind: "연차", minutes: 120, start: "09:00", end: "11:00" }]);
    eq(r.leave, "오전반반차");
    eq(C.dayCredit(r).over, 10);
  });

  test("companyId / empId 찾기", () => {
    eq(N.idsFromUrl("https://workplace.worksmobile.com/my-space/commute-status/list?companyId=c1&fromDate=20261201&toDate=20261231&empId=e1&_=1"), { companyId: "c1", empId: "e1" });
    eq(N.idsFromUrl("https://workplace.worksmobile.com/other?companyId=c1&empId=e1"), null);
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    const jwt = `${b64({ alg: "HS256" })}.${b64({ sub: "e2", companyId: "c2", tenantId: "t" })}.sig_-x`;
    eq(N.idsFromJwt(jwt), { companyId: "c2", empId: "e2" });
    eq(N.idsFromJwt("garbage"), null);
    eq(N.jwtFromText(jwt + "\n"), jwt, "원문");
    eq(N.jwtFromText(`"${jwt}"`), jwt, "따옴표");
    eq(N.jwtFromText(JSON.stringify({ data: { accessToken: jwt } })), jwt, "JSON 으로 감싼 경우");
  });

  test("목록 URL", () => {
    const u = N.listUrl({ companyId: "c", empId: "e" }, 2026, 2);
    ok(u.startsWith("/my-space/commute-status/list?companyId=c&fromDate=20260201&toDate=20260228&empId=e&_="), u);
  });
})();
