// 월 선택(지난 달 보기) + 보상휴가(월 누적 초과 10시간 기준) 테스트
(function () {
  "use strict";
  const { test, eq, ok } = globalThis.T;
  const C = globalThis.NWCalc;
  const R = globalThis.NWRender;
  const N = globalThis.NWNaverWorks;
  const NOV_HOL = [];
  const nov = (extra = {}) =>
    C.workdaysInMonth(2026, 11, NOV_HOL).map((date) => ({ date, in: "09:00", out: "18:00", ...(extra[date] || {}) }));

  test("월 목록: 이번 달부터 과거 12개월, 미래 없음, 연도 넘어감", () => {
    const m = C.recentMonths("2026-12-24");
    eq(m.length, 12);
    eq([m[0], m[1], m[11]], [{ year: 2026, month: 12 }, { year: 2026, month: 11 }, { year: 2026, month: 1 }]);
    eq(C.recentMonths("2027-01-05", 3), [{ year: 2027, month: 1 }, { year: 2026, month: 12 }, { year: 2026, month: 11 }]);
  });

  test("지난 달: 모든 날이 지난 날 → 최종 결과, 남은 시간·퇴근 안내 숨김", () => {
    const s = C.computeMonth({ year: 2026, month: 11, today: "2026-12-24", holidays: NOV_HOL,
      records: nov({ "2026-11-02": { out: "19:00" } }) });
    eq([s.isPast, s.bank, s.diff, s.leaveAtText], [true, 60, 60, null]);
    ok(!s.rows.some((x) => x.status === "future" || x.status === "today"), "예정·근무 중 행 없음");
    eq(R.summaryText(s), "🔥 11월 최종 1시간 초과했어요");
    eq(R.headText({ summary: s }), "⏱ 🔥 11월 최종 1시간 초과했어요");
    const html = R.html(s);
    ok(html.includes("11월 최종 1시간 초과했어요"));
    ok(!html.includes("더 일하면 돼요") && !html.includes("하루 평균") && !html.includes("퇴근하면 돼요"), "남은 시간·퇴근 안내 숨김");
    const short = C.computeMonth({ year: 2026, month: 11, today: "2026-12-24", holidays: NOV_HOL, records: nov({ "2026-11-02": { out: "16:00" } }) });
    eq(R.summaryText(short), "😢 11월 최종 2시간 부족했어요");
    const even = C.computeMonth({ year: 2026, month: 11, today: "2026-12-24", holidays: NOV_HOL, records: nov() });
    eq(R.summaryText(even), "✅ 11월 최종 딱 맞아요");
  });

  test("이번 달은 지금까지 문구 그대로", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-02", holidays: ["2026-12-25"], records: [{ date: "2026-12-01", in: "09:00", out: "19:00" }] });
    eq(s.isPast, false);
    eq(R.summaryText(s), "🔥 지금까지 1시간 초과했어요");
  });

  test("보상휴가 = max(0, 지금까지 초과분 - 10시간): 초과 12시간 30분 → 2시간 30분", () => {
    // 11월(지난 달) 에서 5일을 각각 +2시간 30분 → 초과 12시간 30분
    const extra = {};
    C.workdaysInMonth(2026, 11, NOV_HOL).slice(0, 5).forEach((d) => { extra[d] = { out: "21:30" }; });
    const s = C.computeMonth({ year: 2026, month: 11, today: "2026-12-24", holidays: NOV_HOL, records: nov(extra) });
    eq([s.bank, s.compLeave], [750, 150]);
    eq(R.compText(s), "🌴 보상휴가 2시간 30분이 추가될 거에요!");
    const html = R.html(s);
    ok(/11월 최종 12시간 30분 초과했어요<\/div>\n<div class="comp">🌴 보상휴가 2시간 30분이 추가될 거에요!<\/div>/.test(html), "요약 바로 아래 줄");
  });

  test("보상휴가: 초과 9시간 → 숨김, 하루 10시간 넘은 날만으로는 생기지 않음", () => {
    const extra = { "2026-11-02": { in: "08:00", out: "22:00" } }; // 14시간 − 휴게 2시간 = 12시간 → 초과 4시간 (월 기준 10시간 안 넘음)
    C.workdaysInMonth(2026, 11, NOV_HOL).slice(1, 6).forEach((d) => { extra[d] = { out: "19:00" }; }); // +5시간
    const s = C.computeMonth({ year: 2026, month: 11, today: "2026-12-24", holidays: NOV_HOL, records: nov(extra) });
    eq([s.bank, s.compLeave, R.compText(s)], [540, 0, ""]);
    ok(!R.html(s).includes("보상휴가"));
    ok(!("bonus" in C.dayCredit({ in: "08:00", out: "21:00" })), "하루 단위 bonus 로직 없음");
  });

  test("보상휴가 줄 색: 진한 초록 #059669, 굵기 600", () => {
    ok(/\.nwatt \.comp\{[^}]*font-weight:600[^}]*color:#059669/.test(R.CSS), "render.js CSS (확장·북마크 공용)");
    ok(!/b45309/.test(R.CSS), "예전 주황색 없음");
  });

  test("보상휴가: 이번 달은 지난 날(지금까지) 초과분 기준", () => {
    const H = ["2026-12-25"];
    const recs = C.workdaysInMonth(2026, 12, H).filter((d) => d < "2026-12-10").map((date) => ({ date, in: "08:00", out: "21:00" })); // 13시간 − 휴게 2시간 = 11시간 → 하루 +3시간 × 7일
    recs.push({ date: "2026-12-10", in: "08:00" }); // 오늘 근무 중은 제외
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-10", holidays: H, records: recs });
    eq([s.bank, s.compLeave], [21 * 60, 11 * 60]);
    eq(R.compText(s), "🌴 보상휴가 11시간이 추가될 거에요!");
  });

  test("월 선택 UI: 패널용 nav (◀ 목록 ▶), 이번 달이면 ▶ 비활성, 가장 오래된 달이면 ◀ 비활성", () => {
    const opts = C.recentMonths("2026-12-24");
    const cur = R.monthNavHtml({ options: opts, value: "2026-12" });
    ok(cur.includes('data-act="prev" title="이전 달">') && cur.includes('data-act="next" title="다음 달" disabled>'), cur);
    ok(cur.includes('<option value="2026-12" selected>2026년 12월</option>') && cur.includes('<option value="2026-01">2026년 1월</option>'));
    ok(!cur.includes("2027"), "미래 달 없음");
    const old = R.monthNavHtml({ options: opts, value: "2026-01" });
    ok(old.includes('data-act="prev" title="이전 달" disabled>') && !old.includes('title="다음 달" disabled'));
    const s = C.computeMonth({ year: 2026, month: 11, today: "2026-12-24", holidays: [], records: [] });
    ok(R.html(s, { monthNav: { options: opts, value: "2026-11" } }).includes('<option value="2026-11" selected>'));
    ok(!R.html(s).includes("<select"), "nav 를 안 주면(팝업) 표시 안 함");
    ok(R.errorHtml("오류", { options: opts, value: "2026-11" }).includes("<select"), "오류 화면에서도 다른 달로 이동 가능");
  });

  test("선택한 달의 API 범위: 출퇴근 fromDate~toDate, 부재 일정 year, 이번 달 항목만", () => {
    ok(N.listUrl({ companyId: "c", empId: "e" }, 2026, 11).includes("fromDate=20261101&toDate=20261130"));
    ok(N.listUrl({ companyId: "c", empId: "e" }, 2026, 2).includes("fromDate=20260201&toDate=20260228"));
    ok(N.absencePath(2026).includes("year=2026"), "2027년 1월에 12월을 보면 year=2026");
    const abs = [{ date: "2026-12-31", kind: "연차", minutes: 480 }, { date: "2027-01-02", kind: "연차", minutes: 480 }];
    eq(N.absencesInMonth(abs, 2026, 12).map((a) => a.date), ["2026-12-31"]);
  });
})();
