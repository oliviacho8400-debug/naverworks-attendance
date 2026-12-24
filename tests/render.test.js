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
    eq(R.dayText(20, false), "+20분");
    eq(R.dayText(-30, false), "-30분");
    eq(R.dayText(0, false), "0분");
    eq(R.dayText(150), "+2시간 30분", "하루 10시간 넘어도 표시는 시간만");
  });

  test("요약 문구", () => {
    eq(R.bankText(110), "🔥 지금까지 1시간 50분 초과했어요");
    eq(R.bankText(-120), "😢 지금까지 2시간 부족해요");
    eq(R.bankText(0), "✅ 지금까지 딱 맞아요");
    eq(R.restText({ diff: -2290, remaining: 2290, left: 5, perDay: 458 }), "이번 달 38시간 10분 더 일하면 돼요");
    eq(R.restDetail({ remaining: 2290, left: 5, perDay: 458 }), "남은 5일 · 하루 평균 7시간 38분");
    eq(R.restDetail({ remaining: 60, left: 0, perDay: 0 }), "");
    eq(R.restText({ diff: -240, remaining: 0, left: 1, perDay: 0 }), "🎉 이번 달 다 채웠어요", "미리 등록한 휴가로 다 채움");
    eq(R.restText({ diff: -60, remaining: 60, left: 0, perDay: 0 }), "이번 달 1시간 더 일하면 돼요");
    eq(R.restText({ diff: 30, remaining: 0, left: 0, perDay: 0 }), "🎉 이번 달 다 채웠어요 (30분 초과)");
  });

  test("제목줄 요약", () => {
    eq(R.headText(null), "⏱ 근무시간 계산 중…");
    eq(R.headText({ error: "x" }), "⏱ 근무시간 (오류)");
    eq(R.headText({ summary: { bank: 110, leaveAtText: null } }), "⏱ 🔥 지금까지 1시간 50분 초과했어요");
    eq(R.headText({ summary: { bank: -40, leaveAtText: "17:40", need: 100 } }), "⏱ 😢 지금까지 40분 부족해요 · 🏃 17:40 퇴근");
  });

  test("마지막 근무일 퇴근 문구 유지", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: DEC_HOL, earlyLeaveDays: [],
      records: [...fullMonth("2026-12-31"), { date: "2026-12-31", in: "09:40" }] });
    eq(R.leaveText(s), "🏃 오늘은 18:40에 퇴근하면 돼요");
  });

  test("재택: 09:00~18:00 고정, 출퇴근 기록 무시, 초과 없음", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-10", holidays: DEC_HOL,
      records: [{ date: "2026-12-04", in: "07:00", out: "21:00", leave: "재택" }, { date: "2026-12-11", leave: "재택" }] });
    const r = s.rows.find((x) => x.date === "2026-12-04");
    eq([r.in, r.out, r.remote, r.day, r.over], ["09:00", "18:00", true, 480, 0]);
    const html = R.html(s);
    ok(html.includes("<td>09:00 ~ 18:00</td><td class=\"l\">재택</td><td class=\"w\">8시간</td>"), "재택 행: 09:00 ~ 18:00 | 재택 | 8시간");
    const f = s.rows.find((x) => x.date === "2026-12-11");
    eq([f.status, f.planned, s.total], ["future", "재택", 480], "미래 재택은 아직 합계에 안 들어감");
    ok(html.includes("<td>예정</td><td>재택</td><td></td><td></td>"), "예정 행: 예정 | 재택 | 빈칸 | 빈칸");
    ok(!/<div|<br/.test(html.split("<table>")[1].split("</table>")[0]), "표 안에 두 줄짜리 셀 없음");
  });

  test("오늘이 재택 + 마지막 근무일이면 퇴근 시각 계산 없이 18:00 안내", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-31", holidays: DEC_HOL, earlyLeaveDays: [],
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

  test("일별 표 결과 칸은 시간만 (이모지·문구 없음), 색은 넘침 빨강 / 모자람 파랑 / 0분 회색", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-24", holidays: DEC_HOL,
      records: [
        { date: "2026-12-01", in: "09:00", out: "18:20" }, { date: "2026-12-02", in: "09:00", out: "17:00" },
        { date: "2026-12-03", in: "08:00", out: "19:30" }, { date: "2026-12-04", in: "09:00", out: "18:00" },
      ] });
    const table = R.html(s).split("<table>")[1];
    ok(table.includes('class="r over">+20분<'), "넘친 날 +20분 빨강");
    ok(table.includes('class="r short">-1시간<'), "모자란 날 -1시간 파랑");
    ok(table.includes('class="r over">+2시간 30분<'), "10시간 넘은 날도 시간만");
    ok(!table.includes("휴가"), "· 휴가 표시 없음");
    ok(table.includes('class="r zero">0분<'), "딱 맞은 날 0분 회색");
    ok(!/[🔥😢✅🎁]|넘쳤어요|모자라요|딱 맞아요|(^|[^0-9])0시간|[^0-9]00분/u.test(table), "표 안에 이모지·문구·0시간 표기 없음");
  });

  test("이모지는 요약 줄에만", () => {
    const s = C.computeMonth({ year: 2026, month: 12, today: "2026-12-03", holidays: DEC_HOL,
      records: [{ date: "2026-12-01", in: "09:00", out: "18:20" }, { date: "2026-12-02", in: "09:00", out: "17:00" }] });
    const html = R.html(s);
    ok(html.includes("😢 지금까지 40분 부족해요"));
    eq((html.match(/[🔥😢✅]/gu) || []).length, 1);
  });
})();

(function () {
  "use strict";
  const { test, eq, ok } = globalThis.T;
  const R = globalThis.NWRender;
  const bars = (html) => {
    const std = html.match(/fill std" style="width:([\d.]+)%/), me = html.match(/fill me (\w+)" style="width:([\d.]+)%/);
    const mark = html.match(/class="mark" style="left:([\d.]+)%/);
    return { std: +std[1], meState: me[1], me: +me[2], mark: mark ? +mark[1] : null };
  };
  const summary = (standard, total) => ({
    year: 2026, month: 12, start: "2026-12-01", end: "2026-12-31", workdayCount: 22,
    standard, total, diff: total - standard, bank: 0, remaining: Math.max(0, standard - total), left: 0, perDay: 0, rows: [],
  });

  test("비교 막대: 초과하면 내 막대 빨강·끝까지, 표준 막대는 짧아지고 표준 끝에 기준선", () => {
    eq(R.barGeometry({ standard: 10560, total: 11880 }), { stdPct: 88.89, mePct: 100, state: "over", markPct: 88.89 });
    const b = bars(R.html(summary(10560, 11880)));
    eq([b.std, b.me, b.meState, b.mark], [88.89, 100, "over", 88.89]);
    ok(b.me > b.std, "내 막대가 표준 막대보다 길다");
  });

  test("비교 막대: 미달이면 파랑, 표준 막대 100%, 기준선 없음", () => {
    eq(R.barGeometry({ standard: 10560, total: 8270 }), { stdPct: 100, mePct: 78.31, state: "short", markPct: null });
    const b = bars(R.html(summary(10560, 8270)));
    eq([b.std, b.me, b.meState, b.mark], [100, 78.31, "short", null]);
  });

  test("비교 막대: 같으면 둘 다 100%, 파랑(초과 아님), 기준선 없음", () => {
    eq(R.barGeometry({ standard: 10560, total: 10560 }), { stdPct: 100, mePct: 100, state: "short", markPct: null });
    eq(R.barGeometry({ standard: 0, total: 0 }), { stdPct: 0, mePct: 0, state: "short", markPct: null }, "근무일 0일");
  });
})();
