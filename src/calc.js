// 근무시간 계산 (DOM 없는 순수 함수 모듈)
// reference-calc.mjs 의 규칙을 그대로 옮김. 브라우저(content script / popup)에서는
// globalThis.NWCalc 로, node 에서는 require() 로 사용한다.
//
// record: { date: "YYYY-MM-DD", in?: "HH:MM", out?: "HH:MM",
//           leave?: "연차"|"재택"|"반차"|"오전반차"|"오후반차"|"반반차"|"오전반반차"|"오후반반차" }
// 연차·재택은 출퇴근 기록과 상관없이 8시간 고정(초과 인정 없음).
(function (root) {
  "use strict";

  const DAY = 480; // 하루 8시간 원칙
  const COMP_THRESHOLD = 600; // 월 누적 초과분이 10시간을 넘으면 넘은 만큼 보상휴가
  const LUNCH_START = 720; // 12:00
  const LUNCH_END = 780; // 13:00
  const CREDIT = { 연차: 480, 재택: 480, 반차: 240, 오전반차: 240, 오후반차: 240, 반반차: 120, 오전반반차: 120, 오후반반차: 120 };
  const FULL_DAY = ["연차", "재택"]; // 8시간 고정, 초과 인정 없음
  const REMOTE_IN = "09:00", REMOTE_OUT = "18:00"; // 재택 고정 근무시간
  const DEFAULT_IN = 540; // 출근 전 예상 계산용 09:00
  const EARLIEST_IN = 480; // 출근은 08:00 부터 인정 (그 전에 찍어도 08:00 출근으로 계산·표시)
  const EARLIEST_OUT = "16:00"; // 퇴근은 16:00 부터 가능 (마지막 날 퇴근 안내에만 적용. 오후 휴가·조기퇴근일 예외)
  const LATEST_IN = "10:00"; // 출근은 10:00 까지 (넘으면 표에 표시만. 오전 반차·반반차 날 예외)
  const PM_LEAVE_OUT = { 오후반차: "12:00", 오후반반차: "14:00" }; // 오후 휴가 날 퇴근 가능 시각 (회사 기준)
  const clampIn = (t) => (t && toMin(t) < EARLIEST_IN ? "08:00" : t);
  // 휴게 (웍스 자동 기준): 출퇴근 간격 5시간 미만 0, 5시간 이상 1시간, 11시간 이상 2시간
  // (가정: "실근로 10시간 이상이면 2시간" 을 휴게 1시간 뺀 실근로 기준으로 보고, 출퇴근 간격 11시간 이상에서 2시간)
  const REST_STEPS = [[660, 120], [300, 60]];
  const restFor = (span) => { for (const [min, rest] of REST_STEPS) if (span >= min) return rest; return 0; };
  // 근무시간 need 를 채우려면 출퇴근 간격이 얼마여야 하나 (휴게 단계를 고려한 가장 이른 간격)
  const spanFor = (need) => (need <= 0 ? 0 : need < 300 ? need : need + 60 < 660 ? need + 60 : need + 120);
  // 조기퇴근일(12/31) 전용: 오전 휴가 끝 전 출근은 휴가 끝부터 (회사 일괄 처리 기준, 겹치는 시간은 뺌)
  const effectiveIn = (r) => {
    let t = clampIn(r.in);
    if (t && r.leaveEnd && r.leave && r.leave.startsWith("오전") && toMin(t) < toMin(r.leaveEnd)) t = r.leaveEnd;
    return t;
  };
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const isFullDay = (r) => FULL_DAY.includes(r.leave);

  const pad = (n) => String(n).padStart(2, "0");
  const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
  const hm = (m) => { const s = m < 0 ? "-" : ""; m = Math.abs(Math.round(m)); return `${s}${Math.floor(m / 60)}시간 ${pad(m % 60)}분`; };
  // 말하듯이: 부호 없이, 0시간이면 시간 생략("20분"), 0분이면 분 생략("2시간")
  const dur = (m) => {
    m = Math.abs(Math.round(m));
    const h = Math.floor(m / 60), mm = m % 60;
    return h && mm ? `${h}시간 ${mm}분` : h ? `${h}시간` : `${mm}분`;
  };
  const clock = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const isoDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  const weekday = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

  // 점심(12:00~13:00)과 겹치는 분
  const lunchOverlap = (a, b) => Math.max(0, Math.min(b, LUNCH_END) - Math.max(a, LUNCH_START));

  // 조기퇴근일(early = {earliestOut, creditedOut}): earliestOut ~ creditedOut 사이 퇴근은 creditedOut 퇴근으로 인정
  const earlyOut = (out, early) => {
    if (!early) return out;
    const e = toMin(early.earliestOut), c = toMin(early.creditedOut);
    return out >= e && out < c ? c : out;
  };

  // 실근무 = (퇴근 − 출근) − 휴게(웍스 기준 단계). 08:00 전 출근은 08:00.
  // 휴가 시간대와 출퇴근이 겹쳐도 상관없이 각각 계산 (회사 기준: 휴가는 "몇 시간 썼는지"로만 봄).
  // 조기퇴근일(12/31)만 예외: 퇴근 시각 보정 + 휴가 끝 전 출근은 휴가 끝부터 + 점심 겹침만 뺌 (회사 일괄 처리 기준)
  function workedMinutes(r, early) {
    if (!r || !r.in || !r.out) return 0;
    if (early) {
      const a = toMin(effectiveIn(r)), b = earlyOut(toMin(r.out), early);
      return b - a - lunchOverlap(a, b);
    }
    const span = toMin(r.out) - toMin(clampIn(r.in));
    return span - restFor(span);
  }

  // 하루 인정 시간 = 휴가 시간 + 실근무. 오전·오후 휴가 모두 초과 적립됨 (상한 없음).
  // r.leaveMinutes 가 있으면 휴가 이름 대신 그 분을 인정한다 (API 의 부재 시간이 0800/0400/0200 이 아닐 때).
  // 조기퇴근일에 오전 휴가 쓰고 미출근이면 13:00 ~ creditedOut 을 근무로 인정 (반반차 2h+5h, 반차 4h+5h)
  function dayCredit(r, early) {
    const credit = r.leaveMinutes != null ? r.leaveMinutes : CREDIT[r.leave] || 0;
    let worked = workedMinutes(r, early);
    let earlyApplied = !!(early && r.in && r.out && earlyOut(toMin(r.out), early) !== toMin(r.out));
    if (early && !r.in && r.leave && r.leave.startsWith("오전")) {
      worked = toMin(early.creditedOut) - LUNCH_END;
      earlyApplied = true;
    }
    const day = isFullDay(r) ? credit : worked + credit;
    return { worked, credit, day, over: day - DAY, earlyApplied };
  }

  // 조기퇴근일에 (아직 퇴근 전이거나 미래라서) 예상되는 인정 시간: creditedOut 까지 근무한 것으로 본다.
  // 출근 전이면 09:00 출근 가정. 종일 연차·재택은 휴가 시간 그대로.
  function earlyExpected(r, early) {
    if (r && isFullDay(r)) return dayCredit(r).credit;
    if (r && !r.in && r.leave && r.leave.startsWith("오전")) return dayCredit(r, early).day;
    const credit = r ? (r.leaveMinutes != null ? r.leaveMinutes : CREDIT[r.leave] || 0) : 0;
    const a = r && r.in ? toMin(effectiveIn(r)) : DEFAULT_IN, c = toMin(early.creditedOut);
    let worked = Math.max(0, c - a - lunchOverlap(a, c));
    if (r && r.leave && r.leave.startsWith("오후")) worked = Math.min(worked, DAY - credit);
    return worked + credit;
  }

  function monthRange(year, month) {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { start: isoDate(year, month, 1), end: isoDate(year, month, last), days: last };
  }

  // 그 달의 평일(주말·공휴일 제외) = 근무일
  function workdaysInMonth(year, month, holidays) {
    const hol = new Set(holidays || []);
    const { days } = monthRange(year, month);
    const out = [];
    for (let d = 1; d <= days; d++) {
      const iso = isoDate(year, month, d);
      const wd = weekday(iso);
      if (wd !== 0 && wd !== 6 && !hol.has(iso)) out.push(iso);
    }
    return out;
  }

  // 출근 시각(start)에서 근무 need 분을 채우려면 몇 시에 퇴근해야 하나 (휴게 단계 포함)
  function leaveTime(start, need) {
    return start + spanFor(need);
  }
  // 조기퇴근일 전용 (그 날은 점심 겹침만 빼는 기존 방식): 점심 겹침을 포함한 퇴근 시각
  function leaveTimeLunch(start, need) {
    const n = Math.max(0, need);
    let end = start + n;
    end = start + n + lunchOverlap(start, end);
    return start + n + lunchOverlap(start, end);
  }

  // 오늘 근무 중인가: 오늘 기록에 출근은 있고 퇴근이 없음 (연차는 근무 중 아님)
  const inProgress = (r, today) => r.date === today && !!r.in && !r.out && !isFullDay(r);

  /**
   * @param {{year:number, month:number, today:string, holidays?:string[], workdays?:string[], records?:object[], nowMin?:number, earlyLeaveDays?:object[]}} input
   *   nowMin = 지금 시각(분). 다 채운 날 16:00 이 지났으면 "지금 퇴근해도 돼요" 판단용
   *   month 는 1~12, today 는 "YYYY-MM-DD".
   *   workdays 를 주면(예: 네이버 웍스 API 의 dayTpCd=WORK) 그걸 근무일로 쓰고, 없으면 주말·holidays 로 계산.
   */
  function computeMonth(input) {
    const { year, month, today } = input;
    const { start, end } = monthRange(year, month);
    const workdays = Array.isArray(input.workdays) ? [...input.workdays].sort() : workdaysInMonth(year, month, input.holidays);
    const standard = workdays.length * DAY;
    const lastDay = workdays[workdays.length - 1] || null;
    const byDate = {};
    // 08:00 이전 출근은 08:00 으로 보정 (inRaw 에 원래 시각 보관). 오전 휴가 중 출근은 찍은 시각 그대로.
    for (const r of input.records || []) {
      if (!r || !r.date) continue;
      const t = r.in && clampIn(r.in);
      byDate[r.date] = t && t !== r.in ? { ...r, in: t, inRaw: r.in } : r;
    }
    // 조기퇴근일 (input.earlyLeaveDays 가 없으면 src/early-leave.js 의 기본 목록)
    const earlyList = input.earlyLeaveDays || (root.NWEarlyLeave && root.NWEarlyLeave.DEFAULT) || [];
    const earlyBy = {};
    for (const e of earlyList) earlyBy[e.date] = e;

    let total = 0;
    const rows = [];
    for (const date of workdays) {
      const r = byDate[date];
      const early = earlyBy[date] || null;
      const earlyDay = early ? early.name || "조기퇴근" : null;
      const label = `${date.slice(5)} (${WD[weekday(date)]})`;
      if (!r || (!r.in && !r.leave) || date > today) {
        // 미래 날짜는 미리 등록된 휴가·재택이 있어도 아직 합계에 넣지 않는다 (표에는 예정으로 표시)
        // 단, 미리 등록된 휴가 시간은 "남은 시간·하루 평균" 계산에 반영한다 (plannedCredit, plannedFull)
        // 조기퇴근일은 creditedOut 까지 인정될 예상 시간 전체를 반영 (plannedFull 로 남은 일수에서도 뺌)
        const plan = date > today ? (early ? earlyExpected(r && (r.in || r.leave) ? r : null, early) : r && r.leave ? dayCredit(r).credit : 0) : 0;
        rows.push({
          date, label, status: date > today ? "future" : "missing", isTodayDate: date === today,
          planned: r && date > today && r.leave ? r.leaveLabel || r.leave : null,
          plannedCredit: plan, plannedFull: plan >= DAY || (!!early && date > today), earlyDay,
        });
        continue;
      }
      const c = dayCredit(r, early);
      const base = { date, label, in: r.in || null, out: r.out || null, leave: r.leave || null, leaveLabel: r.leaveLabel || r.leave || null, earlyDay, inRaw: r.inRaw || null, ...c };
      // 재택은 09:00~18:00 고정 (출퇴근 기록 무시)
      if (r.leave === "재택") Object.assign(base, { in: REMOTE_IN, out: REMOTE_OUT, remote: true });
      // 10:00 넘어 출근(10:01~) 표시용. 오전 반차·반반차 날, 재택·연차는 대상 아님. 근무시간 계산에는 영향 없음
      base.lateIn = !!r.in && !base.remote && !isFullDay(r) && !(r.leave && r.leave.startsWith("오전")) && toMin(r.in) > toMin(LATEST_IN);
      if (inProgress(r, today)) {
        rows.push({ ...base, status: "today" });
      } else {
        rows.push({ ...base, status: "done", noOut: !!r.in && !r.out && !isFullDay(r) });
        total += c.day;
      }
    }

    // 그 달 마지막 출근일이 오늘이고 근무 중이면: 몇 시에 퇴근하면 되나
    let leaveAt = null, need = null, leaveAfter = false, canLeaveNow = false;
    const todayRow = rows.find((x) => x.status === "today");
    // 마지막 출근일: 그 달 근무일 중 종일 연차가 아닌 마지막 날 (재택·반차·반반차 날도 출근일)
    const lastAttend = [...workdays].reverse().find((d) => !(byDate[d] && byDate[d].leave === "연차")) || null;
    if (todayRow && today === lastAttend) {
      // 마지막 출근일 뒤에 남은 (미리 등록한) 연차 시간은 이미 채운 것으로 본다
      const after = rows.filter((x) => x.date > today && x.status === "future").reduce((s2, x) => s2 + (x.plannedCredit || 0), 0);
      need = standard - total - (todayRow.credit || 0) - after;
      const a = toMin(todayRow.in);
      const early = earlyBy[today];
      // 조기퇴근일은 그 날 방식(점심 겹침)으로, 그 밖에는 휴게 단계(웍스 기준)로 필요한 퇴근 시각 계산
      leaveAt = early ? leaveTimeLunch(a, need) : leaveTime(a, need);
      const pmLeave = !!(todayRow.leave && todayRow.leave.startsWith("오후"));
      // 이 시각 전에는 퇴근할 수 없음: 조기퇴근일은 그 날 규칙(earliestOut),
      // 오후 휴가 날은 회사 기준 오후 반차 12:00, 오후 반반차 14:00 부터 (16:00 제한 예외). 그 밖의 오후 부재는 제한 없음
      const pmMin = PM_LEAVE_OUT[todayRow.leave];
      const minOut = early ? toMin(early.earliestOut) : pmLeave ? (pmMin ? toMin(pmMin) : null) : toMin(EARLIEST_OUT);
      if (early && need > 0) {
        // 조기퇴근일: creditedOut 인정으로 다 채워지면 "earliestOut 이후 퇴근하면 돼요"
        const c = toMin(early.creditedOut);
        let credited = Math.max(0, c - a - lunchOverlap(a, c));
        if (pmLeave) credited = Math.min(credited, DAY - todayRow.credit);
        if (need <= credited) { leaveAt = Math.max(minOut, a); leaveAfter = true; }
      } else if (minOut != null && leaveAt < minOut) {
        // 계산된 시각이 퇴근 가능 시각(16:00) 전이면 "16:00 이후 퇴근하면 돼요" (다 채운 경우 포함)
        leaveAt = Math.max(minOut, a);
        leaveAfter = true;
      }
      // 지금 시각(input.nowMin)이 이미 그 시각을 지났으면 "지금 퇴근해도 돼요"
      canLeaveNow = need <= 0 && input.nowMin != null && input.nowMin >= leaveAt;
    }

    // 마지막 출근일이 오늘이고 재택이면 퇴근 시각 계산 없이 18:00
    const remoteToday = today === lastAttend && !!(byDate[today] && byDate[today].leave === "재택");

    const diff = total - standard;
    // 어제까지(오늘 제외) 표준 대비 적립/부족
    const pastStandard = workdays.filter((d) => d < today).length * DAY;
    const pastTotal = rows.filter((x) => x.status === "done" && x.date < today).reduce((a, x) => a + x.day, 0);
    const bank = pastTotal - pastStandard;
    // 이번 달 더 일해야 하는 시간: 미래에 미리 등록한 휴가 + 오늘(근무 중) 휴가 인정 시간은 뺀다
    // 오늘이 조기퇴근일이고 근무 중이면 creditedOut 까지의 예상 인정 시간 전체를 미리 반영
    const todayPlan = (x) => (x.earlyDay ? earlyExpected(byDate[x.date], earlyBy[x.date]) : x.credit);
    const plannedCredit = rows.reduce((a, x) => a + (x.status === "future" ? x.plannedCredit : x.status === "today" ? todayPlan(x) : 0), 0);
    const remaining = Math.max(0, standard - total - plannedCredit);
    // 남은 근무일(오늘 포함). 종일 휴가·재택·조기퇴근(미래 또는 오늘 근무 중)인 날은 더 일할 필요가 없으니 뺀다
    const skip = (x) => x.plannedFull || (x.date === today && isFullDay(x)) || (x.earlyDay && x.status === "today");
    const left = rows.filter((x) => x.date >= today && !skip(x)).length;
    const earlySkipped = rows.filter((x) => x.date >= today && x.earlyDay && (x.status === "future" || x.status === "today")).length;
    const perDay = left ? Math.round(remaining / left) : 0;
    return {
      year, month, today, start, end,
      workdayCount: workdays.length,
      lastWorkday: lastDay,
      lastAttendDay: lastAttend, // 퇴근 시각 안내가 나오는 날
      standard, total, diff,
      state: diff < 0 ? "short" : "over",
      pastStandard, pastTotal, bank,
      left, remaining, perDay, plannedCredit, earlySkipped,
      leaveAfter, // true 면 "leaveAtText 이후 퇴근하면 돼요" (16:00 제한 또는 조기퇴근일)
      canLeaveNow, // 다 채웠고 지금 시각이 이미 퇴근 가능 시각을 지남
      isPast: today > end, // 지난 달: 모든 날이 지났으므로 bank 가 그 달 최종 결과
      compLeave: Math.max(0, bank - COMP_THRESHOLD), // 보상휴가 = max(0, 지금까지 초과분 - 10시간). 지난 달이면 그 달 최종 초과분 기준
      rows,
      need,
      leaveAt,
      leaveAtText: leaveAt != null ? clock(leaveAt) : null,
      remoteToday,
    };
  }

  // 월 선택 목록: 이번 달(today 기준)부터 과거로 n 개월 [{year, month}] (미래 달 없음)
  function recentMonths(today, n = 12) {
    let [y, m] = today.split("-").map(Number);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({ year: y, month: m });
      if (--m === 0) { m = 12; y--; }
    }
    return out;
  }

  const api = {
    DAY, COMP_THRESHOLD, EARLIEST_OUT, LATEST_IN, CREDIT, LEAVE_TYPES: Object.keys(CREDIT),
    toMin, hm, dur, clock, lunchOverlap, restFor, workedMinutes, dayCredit,
    monthRange, workdaysInMonth, leaveTime, computeMonth, earlyExpected, recentMonths,
  };
  root.NWCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
