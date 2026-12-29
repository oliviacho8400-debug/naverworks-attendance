// 네이버 웍스 근태 어댑터 (workplace.worksmobile.com)
//
// 1) 토큰: GET /apigw/auth-jwt/access-token (로그인 쿠키) → JWT 원문 문자열.
//    payload: sub=empId, companyId, tenantId, branchCompanyId
//
// 2) 출퇴근 현황 (근태 관리 > 출퇴근 현황), 쿠키만으로 동작:
//    GET /my-space/commute-status/list?companyId=<uuid>&fromDate=YYYYMMDD&toDate=YYYYMMDD&empId=<uuid>&_=<timestamp>
//    -> { success, data: { workProperty, addDummyList: [하루 1개], list } }
//    addDummyList 항목: checkYmd "20261203", dayTpCd "WORK"|"HOLIDAY"(일요일·공휴일)|"CLOSED"(토요일),
//                       realInHm "0810", realOutHm "1315"|null, restTime "0100", absenceTime "0400", awayTime ...
//    - 근무일 = dayTpCd === "WORK" (공휴일은 API 가 알려 줌)
//    - absenceTime 0800 → 연차 (재택도 0800 으로 찍혀 여기서는 구분 불가), 0400 → 반차, 0200 → 반반차
//    - 오전/오후는 이 API 에 없어서 퇴근이 15:00 전이면 오후, 아니면 오전으로 "추정" (3 이 있으면 3 이 우선)
//    - restTime / awayTime 은 쓰지 않음 (점심은 12:00~13:00 겹침으로 계산하는 사내 규칙)
//
// 3) 나의 부재 일정 (재택/연차 종류와 시간대), JWT 헤더 필요:
//    GET /apigw/hrs/-/r2/user/my-absence/history?year=YYYY&isAnnualOnly=false&absenceCode=ALL&locale=ko_KR
//    headers: Authorization: <JWT 원문, "Bearer " 없음>, jwt-value-path: URL||/{t}/{c}/{e}/||-5
//    -> { content: [{ leaveName "연차"|"재택근무(금요일)", leaveDay "1일"|"4시간"|"2시간",
//                     leavePeriodMessage "2026.12.10(4시간 / 13:30~17:30)", startDate "20261210", ... }], totalAbsnDaysText }
//    - 재택 → leave "재택" (8시간 고정, 초과 인정 없음)
//    - 반차/반반차는 leaveName "연차" + leaveDay "4시간"/"2시간". 시간대 시작이 12:00 이후면 오후, 아니면 오전
//    - 못 받으면 2) 의 추정만으로 계산
//
// 모든 호출은 같은 출처(로그인된 페이지)에서 하고, 결과는 이 브라우저 밖으로 보내지 않는다.
// 찾은 companyId/empId 는 chrome.storage.local 에만 기억한다 (토큰은 저장하지 않음).
(function (root) {
  "use strict";

  const LIST_PATH = "/my-space/commute-status/list";
  const TOKEN_PATH = "/apigw/auth-jwt/access-token";
  const PAGE_URL = "https://workplace.worksmobile.com/my-space/commute-status";
  const AFTERNOON_BEFORE = 15 * 60; // 이 시각 전에 퇴근했으면 오후 휴가로 추정
  const ACCEPT = "application/json, text/plain, */*";

  const pad = (n) => String(n).padStart(2, "0");
  const isHHMM = (s) => typeof s === "string" && /^\d{4}$/.test(s);
  const hhmm = (s) => (isHHMM(s) ? `${s.slice(0, 2)}:${s.slice(2)}` : null);
  const minutes = (s) => (isHHMM(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(2)) : 0);
  const clockMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const ymd = (s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const label = (m) => `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ""}`;
  const baseUrl = () => (typeof location !== "undefined" ? location.href : "https://workplace.worksmobile.com/");

  // ---------- 출퇴근 현황 ----------

  // 부재 시간(분) + 퇴근 시각 → 휴가 종류
  function leaveOf(absence, out) {
    if (!absence) return {};
    if (absence >= 480) return { leave: "연차", leaveLabel: "연차·재택" };
    const side = out && clockMin(out) < AFTERNOON_BEFORE ? "오후" : "오전";
    if (absence === 240) return { leave: `${side}반차` };
    if (absence === 120) return { leave: `${side}반반차` };
    return { leave: `${side}부재`, leaveMinutes: absence, leaveLabel: `${side} 부재 ${label(absence)}` };
  }

  /** 출퇴근 목록 응답 → Record[] (하루 1개, workday 플래그 포함). 순수 함수. */
  function parseResponse(json) {
    const data = (json && json.data) || {};
    const list = data.addDummyList || data.list || [];
    const seen = new Set();
    const out = [];
    for (const it of list) {
      if (!it || !/^\d{8}$/.test(it.checkYmd || "")) continue;
      const date = ymd(it.checkYmd);
      if (seen.has(date)) continue;
      seen.add(date);
      const rec = { date, workday: it.dayTpCd === "WORK" };
      const inT = hhmm(it.realInHm), outT = hhmm(it.realOutHm);
      if (inT) rec.in = inT;
      if (outT) rec.out = outT;
      Object.assign(rec, leaveOf(minutes(it.absenceTime), outT));
      out.push(rec);
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  function listUrl(ids, year, month) {
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const q = new URLSearchParams({
      companyId: ids.companyId,
      fromDate: `${year}${pad(month)}01`,
      toDate: `${year}${pad(month)}${pad(last)}`,
      empId: ids.empId,
      _: String(Date.now()),
    });
    return `${LIST_PATH}?${q}`;
  }

  function idsFromUrl(u) {
    try {
      const url = new URL(u, baseUrl());
      if (!url.pathname.endsWith(LIST_PATH)) return null;
      const companyId = url.searchParams.get("companyId"), empId = url.searchParams.get("empId");
      return companyId && empId ? { companyId, empId } : null;
    } catch (_) {
      return null;
    }
  }

  // ---------- 토큰 ----------

  // access-token 응답 본문 → JWT 문자열 (원문이 기본, 혹시 JSON 으로 감싸져 있어도 찾아냄)
  function jwtFromText(text) {
    const s = String(text || "").trim().replace(/^"|"$/g, "");
    const m = s.match(/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/);
    return m ? m[0] : null;
  }

  function idsFromJwt(jwt) {
    try {
      const part = String(jwt).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(part + "=".repeat((4 - (part.length % 4)) % 4));
      const json = JSON.parse(decodeURIComponent(Array.from(bin, (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join("")));
      return json.sub && json.companyId ? { companyId: json.companyId, empId: json.sub } : null;
    } catch (_) {
      return null;
    }
  }

  async function fetchJwt() {
    try {
      const res = await fetch(TOKEN_PATH, { credentials: "include", headers: { Accept: ACCEPT } });
      return res.ok ? jwtFromText(await res.text()) : null;
    } catch (_) {
      return null;
    }
  }

  async function findIds(jwt) {
    let ids = jwt && idsFromJwt(jwt);
    if (!ids) {
      const urls = performance.getEntriesByType("resource").map((e) => e.name).reverse();
      for (const u of urls) if ((ids = idsFromUrl(u))) break;
    }
    if (ids) {
      chrome.storage.local.set({ naverworksIds: ids });
      return ids;
    }
    const { naverworksIds } = await chrome.storage.local.get("naverworksIds");
    return naverworksIds || null;
  }

  // ---------- 부재 일정 ----------

  const absencePath = (year) =>
    `/apigw/hrs/-/r2/user/my-absence/history?${new URLSearchParams({ year: String(year), isAnnualOnly: "false", absenceCode: "ALL", locale: "ko_KR" })}`;

  // "1일" → 480, "4시간" → 240, "2시간 30분" → 150, "0.5일" → 240
  function durationMinutes(s) {
    s = String(s || "");
    const d = s.match(/([\d.]+)\s*일/);
    if (d) return Math.round(Number(d[1]) * 480);
    const h = s.match(/(\d+)\s*시간/), m = s.match(/(\d+)\s*분/);
    return h || m ? (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0) : null;
  }

  function* eachDate(from, to) {
    const d = new Date(`${from}T00:00:00Z`), end = new Date(`${to}T00:00:00Z`);
    for (let i = 0; d <= end && i < 366; i++, d.setUTCDate(d.getUTCDate() + 1)) yield d.toISOString().slice(0, 10);
  }

  /** 부재 일정 응답 → [{ date, kind, minutes, start?, end? }]. 순수 함수. */
  function parseAbsenceResponse(json) {
    const list = (json && (json.content || (json.data && json.data.content))) || [];
    const out = [];
    for (const it of list) {
      if (!it) continue;
      const kind = String(it.leaveName || "");
      const msg = String(it.leavePeriodMessage || "");
      // 하루짜리: "2026.12.10(4시간 / 13:30~17:30)"
      const one = msg.match(/^\s*(\d{4})\.(\d{2})\.(\d{2})\s*\(([^/)]*)\/\s*(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})\s*\)/);
      if (one) {
        const mins = durationMinutes(one[4]);
        out.push({ date: `${one[1]}-${one[2]}-${one[3]}`, kind, minutes: mins != null ? mins : durationMinutes(it.leaveDay), start: one[5].padStart(5, "0"), end: one[6].padStart(5, "0") });
        continue;
      }
      // 여러 날 (형식 미확인, 방어적으로): 메시지 안의 날짜 두 개를 범위로 보고 하루 8시간씩
      const dates = [...msg.matchAll(/(\d{4})\.(\d{2})\.(\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
      if (dates.length >= 2 && dates[0] < dates[dates.length - 1]) {
        for (const date of eachDate(dates[0], dates[dates.length - 1])) out.push({ date, kind, minutes: 480 });
        continue;
      }
      // 그 밖: startDate 하루, 시간은 leaveDay 로
      const start = /^\d{8}$/.test(it.startDate || "") ? ymd(it.startDate) : dates[0];
      if (start) out.push({ date: start, kind, minutes: Math.min(480, durationMinutes(it.leaveDay) || 480) });
    }
    return out;
  }

  /** 부재 일정으로 기록 보정 (순수 함수): 재택은 8h 고정, 반차/반반차는 시간대로 오전/오후 판단 */
  function applyAbsences(records, absences) {
    const byDate = {};
    for (const a of absences || []) (byDate[a.date] = byDate[a.date] || []).push(a);
    return records.map((r) => {
      const list = byDate[r.date];
      if (!list) return r;
      const out = { ...r };
      if (list.some((a) => /재택/.test(a.kind))) {
        delete out.leaveMinutes;
        return Object.assign(out, { leave: "재택", leaveLabel: "재택" });
      }
      const full = list.find((a) => a.minutes >= 480);
      if (full) {
        delete out.leaveMinutes;
        return Object.assign(out, { leave: "연차", leaveLabel: full.kind || "연차" });
      }
      const part = list.find((a) => a.minutes > 0 && a.start);
      if (part) {
        const side = clockMin(part.start) >= 12 * 60 ? "오후" : "오전";
        const total = list.reduce((s, a) => s + (a.minutes || 0), 0);
        delete out.leaveMinutes;
        delete out.leaveLabel;
        if (total === 240) out.leave = `${side}반차`;
        else if (total === 120) out.leave = `${side}반반차`;
        else Object.assign(out, { leave: `${side}부재`, leaveMinutes: total, leaveLabel: `${side} 부재 ${label(total)}` });
        // 휴가 시간대 (부재 일정). 오전 휴가: 끝 전 출근은 끝부터 인정. 오후 휴가: 끝난 뒤 다시 일하면 그 시간도 인정 (calc)
        const starts = list.filter((a) => a.start).map((a) => a.start).sort(), ends = list.filter((a) => a.end).map((a) => a.end).sort();
        delete out.leaveStart; delete out.leaveEnd;
        if (starts.length) out.leaveStart = starts[0];
        if (ends.length) out.leaveEnd = ends[ends.length - 1];
      }
      return out;
    });
  }

  // 부재 일정 API 는 연 단위라 다른 달(미래 달 포함) 항목이 섞일 수 있다 → 이번 달 것만 쓴다
  const absencesInMonth = (absences, year, month) => (absences || []).filter((a) => a.date.startsWith(`${year}-${pad(month)}-`));

  async function fetchAbsences(year, jwt) {
    if (!jwt) return null;
    try {
      const res = await fetch(absencePath(year), {
        credentials: "include",
        headers: { Authorization: jwt, "jwt-value-path": "URL||/{t}/{c}/{e}/||-5", Accept: ACCEPT },
      });
      return res.ok ? parseAbsenceResponse(await res.json()) : null;
    } catch (_) {
      return null;
    }
  }

  // ---------- 어댑터 ----------

  async function fetchCommute(ids, year, month) {
    let failure;
    try {
      const res = await fetch(listUrl(ids, year, month), { credentials: "include", headers: { Accept: ACCEPT } });
      if (res.ok) {
        const json = await res.json();
        if (json && json.success !== false) return parseResponse(json);
        failure = `응답 실패: ${json && (json.message || json.resultCode)}`;
      } else failure = `HTTP ${res.status}`;
    } catch (err) {
      failure = String((err && err.message) || err);
    }
    throw new Error(`출퇴근 기록을 가져오지 못했어요 (${failure}). 네이버 웍스에 로그인돼 있는지 확인하고 새로고침해 보세요. 계속되면 개발자에게 알려 주세요.`);
  }

  async function fetchMonthRecords(year, month) {
    const jwt = await fetchJwt();
    const ids = await findIds(jwt);
    if (!ids) {
      throw new Error(`내 근태 정보를 찾지 못했어요. 네이버 웍스에 로그인한 뒤 근태 관리 > 출퇴근 현황(${PAGE_URL})을 열어 주세요.`);
    }
    const [records, absences] = await Promise.all([fetchCommute(ids, year, month), fetchAbsences(year, jwt)]);
    return absences ? applyAbsences(records, absencesInMonth(absences, year, month)) : records;
  }

  const api = {
    LIST_PATH, PAGE_URL,
    parseResponse, leaveOf, listUrl, idsFromUrl,
    jwtFromText, idsFromJwt,
    absencePath, durationMinutes, parseAbsenceResponse, applyAbsences, absencesInMonth,
  };
  root.NWNaverWorks = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (root.NWAdapters) {
    root.NWAdapters.register({
      id: "naverworks",
      name: "네이버 웍스 출퇴근 현황",
      isMock: false,
      matchesPage: (loc) => loc.hostname === "workplace.worksmobile.com",
      fetchMonthRecords,
    });
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
