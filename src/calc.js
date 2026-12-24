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
  const CAP = 600; // 10시간 넘으면 🎁 휴가 발생
  const LUNCH_START = 720; // 12:00
  const LUNCH_END = 780; // 13:00
  const CREDIT = { 연차: 480, 재택: 480, 반차: 240, 오전반차: 240, 오후반차: 240, 반반차: 120, 오전반반차: 120, 오후반반차: 120 };
  const FULL_DAY = ["연차", "재택"]; // 8시간 고정, 초과 인정 없음
  const REMOTE_IN = "09:00", REMOTE_OUT = "18:00"; // 재택 고정 근무시간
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

  // 실근무 = 퇴근 - 출근 - 점심 겹침
  function workedMinutes(r) {
    if (!r || !r.in || !r.out) return 0;
    const a = toMin(r.in), b = toMin(r.out);
    return b - a - lunchOverlap(a, b);
  }

  // 하루 인정 시간. 오후 휴가는 휴가 시작이 곧 퇴근이라 (8h - 휴가) 로 상한, 오전 휴가는 초과 적립됨.
  // r.leaveMinutes 가 있으면 휴가 이름 대신 그 분을 인정한다 (API 의 부재 시간이 0800/0400/0200 이 아닐 때).
  function dayCredit(r) {
    const credit = r.leaveMinutes != null ? r.leaveMinutes : CREDIT[r.leave] || 0;
    let worked = workedMinutes(r);
    if (r.leave && r.leave.startsWith("오후")) worked = Math.min(worked, DAY - credit);
    const day = isFullDay(r) ? credit : worked + credit;
    return { worked, credit, day, over: day - DAY, bonus: day > CAP };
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

  // 출근 시각(start)에서 need 분을 더 일하려면 몇 시에 퇴근해야 하나 (점심 겹침 포함)
  function leaveTime(start, need) {
    const n = Math.max(0, need);
    let end = start + n;
    end = start + n + lunchOverlap(start, end);
    return start + n + lunchOverlap(start, end);
  }

  // 오늘 근무 중인가: 오늘 기록에 출근은 있고 퇴근이 없음 (연차는 근무 중 아님)
  const inProgress = (r, today) => r.date === today && !!r.in && !r.out && !isFullDay(r);

  /**
   * @param {{year:number, month:number, today:string, holidays?:string[], workdays?:string[], records?:object[]}} input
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
    for (const r of input.records || []) if (r && r.date) byDate[r.date] = r;

    let total = 0;
    const rows = [];
    for (const date of workdays) {
      const r = byDate[date];
      const label = `${date.slice(5)} (${WD[weekday(date)]})`;
      if (!r || (!r.in && !r.leave) || date > today) {
        // 미래 날짜는 미리 등록된 휴가·재택이 있어도 아직 합계에 넣지 않는다 (표에는 예정으로 표시)
        // 단, 미리 등록된 휴가 시간은 "남은 시간·하루 평균" 계산에 반영한다 (plannedCredit, plannedFull)
        const plan = r && date > today && r.leave ? dayCredit(r).credit : 0;
        rows.push({
          date, label, status: date > today ? "future" : "missing", isTodayDate: date === today,
          planned: plan ? r.leaveLabel || r.leave : null,
          plannedCredit: plan, plannedFull: plan >= DAY,
        });
        continue;
      }
      const c = dayCredit(r);
      const base = { date, label, in: r.in || null, out: r.out || null, leave: r.leave || null, leaveLabel: r.leaveLabel || r.leave || null, ...c };
      // 재택은 09:00~18:00 고정 (출퇴근 기록 무시)
      if (r.leave === "재택") Object.assign(base, { in: REMOTE_IN, out: REMOTE_OUT, remote: true });
      if (inProgress(r, today)) {
        rows.push({ ...base, status: "today" });
      } else {
        rows.push({ ...base, status: "done", noOut: !!r.in && !r.out && !isFullDay(r) });
        total += c.day;
      }
    }

    // 그 달 마지막 근무일이 오늘이고 근무 중이면: 몇 시에 퇴근하면 되나
    let leaveAt = null, need = null;
    const todayRow = rows.find((x) => x.status === "today");
    if (todayRow && today === lastDay) {
      need = standard - total - (todayRow.credit || 0);
      leaveAt = leaveTime(toMin(todayRow.in), need);
    }

    // 마지막 근무일이 오늘이고 재택이면 퇴근 시각 계산 없이 18:00
    const remoteToday = today === lastDay && !!(byDate[today] && byDate[today].leave === "재택");

    const diff = total - standard;
    // 어제까지(오늘 제외) 표준 대비 적립/부족
    const pastStandard = workdays.filter((d) => d < today).length * DAY;
    const pastTotal = rows.filter((x) => x.status === "done" && x.date < today).reduce((a, x) => a + x.day, 0);
    const bank = pastTotal - pastStandard;
    // 이번 달 더 일해야 하는 시간: 미래에 미리 등록한 휴가 + 오늘(근무 중) 휴가 인정 시간은 뺀다
    const plannedCredit = rows.reduce((a, x) => a + (x.status === "future" ? x.plannedCredit : x.status === "today" ? x.credit : 0), 0);
    const remaining = Math.max(0, standard - total - plannedCredit);
    // 남은 근무일(오늘 포함). 종일 휴가·재택(미래 등록 또는 오늘)인 날은 일하지 않으니 뺀다
    const left = rows.filter((x) => x.date >= today && !(x.plannedFull || (x.date === today && isFullDay(x)))).length;
    const perDay = left ? Math.round(remaining / left) : 0;
    return {
      year, month, today, start, end,
      workdayCount: workdays.length,
      lastWorkday: lastDay,
      standard, total, diff,
      state: diff < 0 ? "short" : "over",
      pastStandard, pastTotal, bank,
      left, remaining, perDay, plannedCredit,
      bonusDays: rows.filter((x) => x.status === "done" && x.bonus).length,
      rows,
      need,
      leaveAt,
      leaveAtText: leaveAt != null ? clock(leaveAt) : null,
      remoteToday,
    };
  }

  const api = {
    DAY, CAP, CREDIT, LEAVE_TYPES: Object.keys(CREDIT),
    toMin, hm, dur, clock, lunchOverlap, workedMinutes, dayCredit,
    monthRange, workdaysInMonth, leaveTime, computeMonth,
  };
  root.NWCalc = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
