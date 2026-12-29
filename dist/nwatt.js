(function(){
const NS = {NWATT_BM_VERSION:"2026.12.29-0918"};
const globalThis = NS; // eslint-disable-line no-shadow-restricted-names
const chrome = (() => {
const KEY = "nwatt.bm";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (_) { /* 저장 불가 */ } };
return {
storage: {
local: {
async get(keys) {
const all = load();
const ks = keys == null ? Object.keys(all) : typeof keys === "string" ? [keys] : keys;
return Object.fromEntries(ks.filter((k) => k in all).map((k) => [k, all[k]]));
},
async set(patch) { save({ ...load(), ...patch }); },
async remove(keys) { const all = load(); [].concat(keys).forEach((k) => delete all[k]); save(all); },
},
},
};
})();

(function (root) {
"use strict";
const DEFAULT = [
["2025-01-01", "신정"],
["2025-01-27", "임시공휴일"],
["2025-01-28", "설날 연휴"],
["2025-01-29", "설날"],
["2025-01-30", "설날 연휴"],
["2025-03-01", "삼일절"],
["2025-03-03", "대체공휴일(삼일절)"],
["2025-05-01", "근로자의 날"],
["2025-05-05", "어린이날·부처님오신날"],
["2025-05-06", "대체공휴일"],
["2025-06-03", "대통령 선거"],
["2025-06-06", "현충일"],
["2025-08-15", "광복절"],
["2025-10-03", "개천절"],
["2025-10-05", "추석 연휴"],
["2025-10-06", "추석"],
["2025-10-07", "추석 연휴"],
["2025-10-08", "대체공휴일(추석)"],
["2025-10-09", "한글날"],
["2025-12-25", "성탄절"],
["2026-01-01", "신정"],
["2026-02-16", "설날 연휴"],
["2026-02-17", "설날"],
["2026-02-18", "설날 연휴"],
["2026-03-01", "삼일절"],
["2026-03-02", "대체공휴일(삼일절)"],
["2026-05-01", "근로자의 날"],
["2026-05-05", "어린이날"],
["2026-05-24", "부처님오신날"],
["2026-05-25", "대체공휴일(부처님오신날)"],
["2026-06-03", "지방선거"],
["2026-06-06", "현충일"],
["2026-07-17", "제헌절"],
["2026-08-15", "광복절"],
["2026-08-17", "대체공휴일(광복절)"],
["2026-09-24", "추석 연휴"],
["2026-09-25", "추석"],
["2026-09-26", "추석 연휴"],
["2026-10-03", "개천절"],
["2026-10-05", "대체공휴일(개천절)"],
["2026-10-09", "한글날"],
["2026-12-25", "성탄절"],
["2027-01-01", "신정"],
["2027-02-06", "설날 연휴"],
["2027-02-07", "설날"],
["2027-02-08", "설날 연휴"],
["2027-02-09", "대체공휴일(설날)"],
["2027-03-01", "삼일절"],
["2027-05-01", "근로자의 날"],
["2027-05-05", "어린이날"],
["2027-05-13", "부처님오신날"],
["2027-06-06", "현충일"],
["2027-07-17", "제헌절"],
["2027-08-15", "광복절"],
["2027-08-16", "대체공휴일(광복절)"],
["2027-09-14", "추석 연휴"],
["2027-09-15", "추석"],
["2027-09-16", "추석 연휴"],
["2027-10-03", "개천절"],
["2027-10-04", "대체공휴일(개천절)"],
["2027-10-09", "한글날"],
["2027-10-11", "대체공휴일(한글날)"],
["2027-12-25", "성탄절"],
["2027-12-27", "대체공휴일(성탄절)"],
].map(([date, name]) => ({ date, name }));

function parse(text) {
const out = [], errors = [];
String(text || "").split(/\r?\n/).forEach((line, i) => {
const s = line.replace(/#.*/, "").trim();
if (!s) return;
const m = s.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
if (!m || isNaN(Date.parse(m[1]))) errors.push(`${i + 1}번째 줄: "${line.trim()}"`);
else out.push({ date: m[1], name: m[2].trim() });
});
out.sort((a, b) => a.date.localeCompare(b.date));
return { list: out, errors };
}
const format = (list) => list.map((h) => `${h.date} ${h.name || ""}`.trim()).join("\n");

const api = { DEFAULT, parse, format };
root.NWHolidays = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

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
const clampIn = (t) => (t && toMin(t) < EARLIEST_IN ? "08:00" : t);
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
const dur = (m) => {
m = Math.abs(Math.round(m));
const h = Math.floor(m / 60), mm = m % 60;
return h && mm ? `${h}시간 ${mm}분` : h ? `${h}시간` : `${mm}분`;
};
const clock = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const isoDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const weekday = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

const lunchOverlap = (a, b) => Math.max(0, Math.min(b, LUNCH_END) - Math.max(a, LUNCH_START));

const earlyOut = (out, early) => {
if (!early) return out;
const e = toMin(early.earliestOut), c = toMin(early.creditedOut);
return out >= e && out < c ? c : out;
};

function workedMinutes(r, early) {
if (!r || !r.in || !r.out) return 0;
const a = toMin(effectiveIn(r)), b = earlyOut(toMin(r.out), early);
if (pmBackToWork(r, b)) {
const s = toMin(r.leaveStart), e = toMin(r.leaveEnd);
const seg = (x, y) => (y > x ? y - x - lunchOverlap(x, y) : 0);
return seg(a, Math.min(s, b)) + seg(Math.max(e, a), b);
}
return b - a - lunchOverlap(a, b);
}

function pmBackToWork(r, outMin) {
return !!(r.leave && r.leave.startsWith("오후") && r.leaveStart && r.leaveEnd && outMin > toMin(r.leaveEnd));
}

function dayCredit(r, early) {
const credit = r.leaveMinutes != null ? r.leaveMinutes : CREDIT[r.leave] || 0;
let worked = workedMinutes(r, early);
let earlyApplied = !!(early && r.in && r.out && earlyOut(toMin(r.out), early) !== toMin(r.out));
if (early && !r.in && r.leave && r.leave.startsWith("오전")) {
worked = toMin(early.creditedOut) - LUNCH_END;
earlyApplied = true;
}
const back = !!(r.in && r.out && pmBackToWork(r, earlyOut(toMin(r.out), early)));
if (r.leave && r.leave.startsWith("오후") && !back) worked = Math.min(worked, DAY - credit);
const day = isFullDay(r) ? credit : worked + credit;
return { worked, credit, day, over: day - DAY, earlyApplied, pmBack: back };
}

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

function leaveTime(start, need) {
const n = Math.max(0, need);
let end = start + n;
end = start + n + lunchOverlap(start, end);
return start + n + lunchOverlap(start, end);
}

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
for (const r of input.records || []) {
if (!r || !r.date) continue;
const t = r.in && effectiveIn(r);
byDate[r.date] = t && t !== r.in ? { ...r, in: t, inRaw: r.in, inByLeave: t === r.leaveEnd && clampIn(r.in) !== t } : r;
}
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
const plan = date > today ? (early ? earlyExpected(r && (r.in || r.leave) ? r : null, early) : r && r.leave ? dayCredit(r).credit : 0) : 0;
rows.push({
date, label, status: date > today ? "future" : "missing", isTodayDate: date === today,
planned: r && date > today && r.leave ? r.leaveLabel || r.leave : null,
plannedCredit: plan, plannedFull: plan >= DAY || (!!early && date > today), earlyDay,
});
continue;
}
const c = dayCredit(r, early);
const base = { date, label, in: r.in || null, out: r.out || null, leave: r.leave || null, leaveLabel: r.leaveLabel || r.leave || null, earlyDay, inByLeave: !!r.inByLeave, inRaw: r.inRaw || null, ...c };
if (r.leave === "재택") Object.assign(base, { in: REMOTE_IN, out: REMOTE_OUT, remote: true });
base.lateIn = !!r.in && !base.remote && !isFullDay(r) && !(r.leave && r.leave.startsWith("오전")) && toMin(r.in) > toMin(LATEST_IN);
if (inProgress(r, today)) {
rows.push({ ...base, status: "today" });
} else {
rows.push({ ...base, status: "done", noOut: !!r.in && !r.out && !isFullDay(r) });
total += c.day;
}
}

let leaveAt = null, need = null, leaveAfter = false, canLeaveNow = false;
const todayRow = rows.find((x) => x.status === "today");
const lastAttend = [...workdays].reverse().find((d) => !(byDate[d] && byDate[d].leave === "연차")) || null;
if (todayRow && today === lastAttend) {
const after = rows.filter((x) => x.date > today && x.status === "future").reduce((s2, x) => s2 + (x.plannedCredit || 0), 0);
need = standard - total - (todayRow.credit || 0) - after;
const a = toMin(todayRow.in);
leaveAt = leaveTime(a, need);
const early = earlyBy[today];
const pmLeave = !!(todayRow.leave && todayRow.leave.startsWith("오후"));
const tr = byDate[today];
if (pmLeave && tr.leaveStart && tr.leaveEnd && need > 0) {
const s = toMin(tr.leaveStart), e = toMin(tr.leaveEnd);
const before = Math.max(0, s - a - lunchOverlap(a, s));
if (need > before) leaveAt = leaveTime(Math.max(e, a), need - before);
}
const minOut = early ? toMin(early.earliestOut) : pmLeave ? null : toMin(EARLIEST_OUT);
if (early && need > 0) {
const c = toMin(early.creditedOut);
let credited = Math.max(0, c - a - lunchOverlap(a, c));
if (pmLeave) credited = Math.min(credited, DAY - todayRow.credit);
if (need <= credited) { leaveAt = Math.max(minOut, a); leaveAfter = true; }
} else if (minOut != null && leaveAt < minOut) {
leaveAt = Math.max(minOut, a);
leaveAfter = true;
}
canLeaveNow = need <= 0 && input.nowMin != null && input.nowMin >= leaveAt;
}

const remoteToday = today === lastAttend && !!(byDate[today] && byDate[today].leave === "재택");

const diff = total - standard;
const pastStandard = workdays.filter((d) => d < today).length * DAY;
const pastTotal = rows.filter((x) => x.status === "done" && x.date < today).reduce((a, x) => a + x.day, 0);
const bank = pastTotal - pastStandard;
const todayPlan = (x) => (x.earlyDay ? earlyExpected(byDate[x.date], earlyBy[x.date]) : x.credit);
const plannedCredit = rows.reduce((a, x) => a + (x.status === "future" ? x.plannedCredit : x.status === "today" ? todayPlan(x) : 0), 0);
const remaining = Math.max(0, standard - total - plannedCredit);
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
toMin, hm, dur, clock, lunchOverlap, workedMinutes, dayCredit,
monthRange, workdaysInMonth, leaveTime, computeMonth, earlyExpected, recentMonths,
};
root.NWCalc = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

(function (root) {
"use strict";
const DEFAULT = [
{ date: "2026-12-31", earliestOut: "12:00", creditedOut: "18:00", name: "조기퇴근" }, // 전사 조기퇴근 공지
];
const api = { DEFAULT };
root.NWEarlyLeave = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

(function (root) {
"use strict";
const DEFAULTS = {
adapter: "naverworks", // "naverworks" | "mock"
holidays: null, // null 이면 내장 목록(NWHolidays.DEFAULT) 사용, 아니면 [{date, name}]
collapsed: false, // 패널 접힘 상태
};

async function get() {
const saved = await chrome.storage.local.get(Object.keys(DEFAULTS));
return { ...DEFAULTS, ...saved };
}
const set = (patch) => chrome.storage.local.set(patch);
const holidayList = (s) => (Array.isArray(s.holidays) ? s.holidays : root.NWHolidays.DEFAULT);
const holidayDates = (s) => holidayList(s).map((h) => h.date);

const todayISO = (d = new Date()) => d.toLocaleDateString("sv-SE");

root.NWSettings = { DEFAULTS, get, set, holidayList, holidayDates, todayISO };
})(globalThis);

(function (root) {
"use strict";
const registry = {};
root.NWAdapters = {
register(a) { registry[a.id] = a; },
get(id) { return registry[id] || registry.mock; },
list() { return Object.values(registry); },
};
})(globalThis);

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


const absencePath = (year) =>
`/apigw/hrs/-/r2/user/my-absence/history?${new URLSearchParams({ year: String(year), isAnnualOnly: "false", absenceCode: "ALL", locale: "ko_KR" })}`;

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
const one = msg.match(/^\s*(\d{4})\.(\d{2})\.(\d{2})\s*\(([^/)]*)\/\s*(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})\s*\)/);
if (one) {
const mins = durationMinutes(one[4]);
out.push({ date: `${one[1]}-${one[2]}-${one[3]}`, kind, minutes: mins != null ? mins : durationMinutes(it.leaveDay), start: one[5].padStart(5, "0"), end: one[6].padStart(5, "0") });
continue;
}
const dates = [...msg.matchAll(/(\d{4})\.(\d{2})\.(\d{2})/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
if (dates.length >= 2 && dates[0] < dates[dates.length - 1]) {
for (const date of eachDate(dates[0], dates[dates.length - 1])) out.push({ date, kind, minutes: 480 });
continue;
}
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
const starts = list.filter((a) => a.start).map((a) => a.start).sort(), ends = list.filter((a) => a.end).map((a) => a.end).sort();
delete out.leaveStart; delete out.leaveEnd;
if (starts.length) out.leaveStart = starts[0];
if (ends.length) out.leaveEnd = ends[ends.length - 1];
}
return out;
});
}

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

(function (root) {
"use strict";
const { dur } = root.NWCalc;

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
.nwatt{font:13px/1.45 "Pretendard Variable",Pretendard,system-ui,-apple-system,"Malgun Gothic",sans-serif;color:#171717}
.nwatt h3{margin:0 0 10px;font-size:14px}
.nwatt .sub{color:#737373;font-weight:400;font-size:12px}
.nwatt .banner{background:#fef3c7;color:#92400e;border-radius:6px;padding:6px 8px;margin-bottom:10px;font-size:12px}
.nwatt .error{background:#fee2e2;color:#991b1b;border-radius:6px;padding:8px;font-size:12px}
.nwatt .cmp{display:grid;grid-template-columns:86px 1fr auto;gap:6px 10px;align-items:center;margin-bottom:6px}
.nwatt .bar{position:relative;height:12px;border-radius:6px;background:#eee}
.nwatt .bar .mark{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:#171717;border-radius:1px}
.nwatt .fill{height:100%;border-radius:6px}
.nwatt .std{background:#a3a3a3}
.nwatt .me.short{background:#60a5fa}.nwatt .me.over{background:#ef4444}
.nwatt .big{font-size:18px;font-weight:600;margin:8px 0 2px}
.nwatt .rest{margin:0 0 10px;color:#404040}
.nwatt .comp{margin:0 0 8px;font-weight:600;color:#059669}
.nwatt .mnav{margin-left:6px;font-size:12px;font-weight:400}
.nwatt .mnav button{border:1px solid #e5e5e5;background:#fff;border-radius:5px;padding:0 6px;cursor:pointer;font:inherit;line-height:20px}
.nwatt .mnav button:disabled{opacity:.35;cursor:default}
.nwatt .mnav select{margin:0 3px;font:inherit;border:1px solid #e5e5e5;border-radius:5px;padding:1px 2px;background:#fff}
.nwatt .nw{white-space:nowrap}
.nwatt .rest .small{color:#737373;font-size:12px;margin-top:1px}
.nwatt .big.over{color:#ef4444}.nwatt .big.short{color:#3b82f6}.nwatt .big.even{color:#16a34a}
.nwatt .leave{font-size:16px;font-weight:700;margin:2px 0 10px;color:#ef4444}
.nwatt table{border-collapse:collapse;width:100%;font-size:12px}
.nwatt td{padding:4px 5px;border-bottom:1px solid #e5e5e5;vertical-align:middle;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* 열 폭 고정: 날짜 | 출퇴근 | 휴가 | 근무시간 | 결과(나머지, 오른쪽 정렬) */
.nwatt table{table-layout:fixed}
.nwatt col.c-d{width:74px}.nwatt col.c-t{width:104px}.nwatt col.c-l{width:112px}.nwatt col.c-w{width:80px}
.nwatt td.over{color:#ef4444;font-weight:600}.nwatt td.short{color:#3b82f6}.nwatt td.zero{color:#a3a3a3}
.nwatt td.l{color:#525252}.nwatt td.w{color:#404040}.nwatt td.r{text-align:right}
.nwatt .late{color:#ea580c;font-weight:600}.nwatt .lt{color:#ea580c;font-size:11px}
.nwatt .adj{border-bottom:1px dotted #9ca3af;cursor:help}
.nwatt tr.muted td{color:#a3a3a3}
.nwatt tr.today td{background:#fff7ed}
.nwatt .foot{color:#a3a3a3;font-size:11px;margin-top:8px}
`;

const PANEL_CSS = `
:host{all:initial}
.panel{position:fixed;top:0;right:0;bottom:0;z-index:2147483646;width:520px;max-width:100vw;display:flex;flex-direction:column;
background:#fff;border-left:1px solid #e5e5e5;box-shadow:-4px 0 16px rgba(0,0,0,.12);
font:13px "Pretendard Variable",Pretendard,system-ui,-apple-system,"Malgun Gothic",sans-serif;color:#171717;box-sizing:border-box}
.panel.collapsed{top:auto;right:16px;bottom:16px;width:auto;border:1px solid #e5e5e5;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.15)}
.head{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid #eee;cursor:pointer;user-select:none}
.collapsed .head{border-bottom:0;padding:8px 10px}
.head .title{font-weight:600;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.head button{border:0;background:#f5f5f5;border-radius:6px;padding:3px 7px;cursor:pointer;font:inherit}
.head button:hover{background:#e5e5e5}
/* 스크롤은 패널 본문 하나만. 스크롤바는 숨기고 휠·터치 스크롤은 그대로, 가로 스크롤 없음 */
.panel{overflow:hidden}
.body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:12px 14px;scrollbar-width:none;-ms-overflow-style:none;overscroll-behavior:contain}
.body::-webkit-scrollbar{display:none;width:0;height:0}
.collapsed .body,.collapsed .act{display:none}
`;

function dayText(over) {
const t = over > 0 ? `+${dur(over)}` : over < 0 ? `-${dur(over)}` : "0분";
return t;
}
const bankText = (bank) =>
bank > 0 ? `🔥 지금까지 ${dur(bank)} 초과했어요` : bank < 0 ? `😢 지금까지 ${dur(bank)} 부족해요` : "✅ 지금까지 딱 맞아요";
function summaryText(s) {
if (!s.isPast) return bankText(s.bank);
const b = s.bank;
return b > 0 ? `🔥 ${s.month}월 최종 ${dur(b)} 초과했어요` : b < 0 ? `😢 ${s.month}월 최종 ${dur(b)} 부족했어요` : `✅ ${s.month}월 최종 딱 맞아요`;
}
const compText = (s) => (s.compLeave > 0 ? `🌴 보상휴가 ${dur(s.compLeave)}이 추가될 거에요!` : "");
function monthNavHtml(nav) {
if (!nav || !nav.options || !nav.options.length) return "";
const key = (o) => `${o.year}-${String(o.month).padStart(2, "0")}`;
const i = nav.options.findIndex((o) => key(o) === nav.value);
const opts = nav.options.map((o) => `<option value="${key(o)}"${key(o) === nav.value ? " selected" : ""}>${o.year}년 ${o.month}월</option>`).join("");
return ` <span class="mnav nw"><button data-act="prev" title="이전 달"${i >= nav.options.length - 1 ? " disabled" : ""}>◀</button>` +
`<select data-act="month" title="달 선택">${opts}</select>` +
`<button data-act="next" title="다음 달"${i <= 0 ? " disabled" : ""}>▶</button></span>`;
}
function restText(s) {
if (s.remaining <= 0) return s.diff > 0 ? `🎉 이번 달 다 채웠어요 (${dur(s.diff)} 초과)` : "🎉 이번 달 다 채웠어요";
return `이번 달 ${dur(s.remaining)} 더 일하면 돼요`;
}
function restDetail(s) {
if (!(s.remaining > 0 && s.left)) return "";
return `남은 ${s.left}일 · 하루 평균 ${dur(s.perDay)}${s.earlySkipped ? " (조기퇴근일 제외)" : ""}`;
}
function leaveText(s) {
if (s.remoteToday) return "🏠 오늘은 재택이라 18:00 퇴근이에요";
if (s.leaveAtText == null) return null;
const waitOut = s.leaveAfter && !s.canLeaveNow;
if (s.need <= 0) return waitOut ? `🏃 이미 다 채웠어요! ${s.leaveAtText} 이후 퇴근하면 돼요` : "🏃 이미 다 채웠어요! 지금 퇴근해도 돼요";
return s.leaveAfter ? `🏃 오늘은 ${s.leaveAtText} 이후 퇴근하면 돼요` : `🏃 오늘은 ${s.leaveAtText}에 퇴근하면 돼요`;
}
function headText(result) {
if (!result) return "⏱ 근무시간 계산 중…";
if (result.error) return "⏱ 근무시간 (오류)";
const s = result.summary;
const waitOut = s.leaveAfter && !s.canLeaveNow;
const tail = s.remoteToday ? " · 🏠 18:00 퇴근" : s.leaveAtText && (s.need > 0 || waitOut) ? ` · 🏃 ${s.leaveAtText}${s.leaveAfter ? " 이후" : ""} 퇴근` : "";
return `⏱ ${summaryText(s)}${s.isPast ? "" : tail}`;
}

function row(x, s) {
const d = `<td class="d">${x.label}</td>`;
const tag = (s1) => [s1, x.earlyDay].filter(Boolean).join(" · ");
if (x.status === "future") return `<tr class="muted">${d}<td>예정</td><td>${esc(tag(x.planned))}</td><td></td><td></td></tr>`;
if (x.status === "missing") return `<tr class="muted">${d}<td colspan="4">${x.isTodayDate ? "아직 출근 기록 없음" : "기록 없음"}</td></tr>`;
const lateTag = x.lateIn ? `<span class="lt">10시 이후 출근</span>` : "";
const leaveTxt = esc(tag(x.remote ? "재택" : x.leaveLabel || x.leave || ""));
const leave = `<td class="l">${leaveTxt}${leaveTxt && lateTag ? " · " : ""}${lateTag}</td>`;
const inT = x.lateIn ? `<span class="late">${esc(x.in)}</span>`
: x.inByLeave ? `<span class="adj" title="실제 출근 ${esc(x.inRaw)} (휴가 끝 전이라 ${esc(x.in)} 부터 인정)">${esc(x.in)}</span>` : esc(x.in);
if (x.status === "today") {
const tip = s.leaveAtText ? (s.need <= 0 && !(s.leaveAfter && !s.canLeaveNow) ? "지금 퇴근 OK" : `<b>${s.leaveAtText}</b>${s.leaveAfter ? " 이후" : ""} 퇴근`) : "근무 중";
return `<tr class="today">${d}<td>${inT} ~ 근무 중</td>${leave}<td></td><td class="r">${tip}</td></tr>`;
}
const cls = x.over < 0 ? "short" : x.over > 0 ? "over" : "zero";
const time = x.remote ? `${x.in} ~ ${x.out}`
: x.leave === "연차" ? "-"
: x.noOut ? `${inT} ~ (퇴근 누락)` : `${inT} ~ ${esc(x.out)}`;
return `<tr>${d}<td>${time}</td>${leave}<td class="w">${dur(x.day)}</td><td class="r ${cls}">${dayText(x.over)}</td></tr>`;
}

function barGeometry(s) {
const max = Math.max(s.standard, s.total, 1);
const pct = (v) => Math.round((v / max) * 10000) / 100;
const over = s.total > s.standard;
return { stdPct: pct(s.standard), mePct: pct(s.total), state: over ? "over" : "short", markPct: over ? pct(s.standard) : null };
}

/** @param s computeMonth 결과, @param meta {isMock, adapterName, computedAt} */
function html(s, meta = {}) {
const g = barGeometry(s);
const lt = s.isPast ? null : leaveText(s);
const leave = lt ? `<div class="leave">${lt}</div>` : "";
return `<div class="nwatt">
${meta.isMock ? `<div class="banner">⚠️ 샘플 데이터예요. 설정에서 데이터 소스를 "네이버 웍스"로 바꾸면 실제 기록을 씁니다.</div>` : ""}
<h3><span class="nw">${s.month}월 근무시간</span>${monthNavHtml(meta.monthNav)} <span class="sub">${s.start} ~ ${s.end} · 근무일 ${s.workdayCount}일</span></h3>
<div class="cmp"><span>표준 근무시간</span><div class="bar"><div class="fill std" style="width:${g.stdPct}%"></div></div><b>${dur(s.standard)}</b></div>
<div class="cmp"><span>내 근무시간</span><div class="bar"><div class="fill me ${g.state}" style="width:${g.mePct}%"></div>${g.markPct != null ? `<div class="mark" style="left:${g.markPct}%" title="표준 근무시간"></div>` : ""}</div><b>${dur(s.total)}</b></div>
<div class="big ${s.bank < 0 ? "short" : s.bank > 0 ? "over" : "even"}">${summaryText(s)}</div>
${compText(s) ? `<div class="comp">${compText(s)}</div>` : ""}
${s.isPast ? "" : `<div class="rest"><span class="nw">${restText(s)}</span>${restDetail(s) ? `<div class="small nw">${restDetail(s)}</div>` : ""}</div>`}
${leave}
<table><colgroup><col class="c-d"><col class="c-t"><col class="c-l"><col class="c-w"><col class="c-r"></colgroup>${s.rows.map((x) => row(x, s)).join("")}</table>
<div class="foot">${esc(meta.adapterName || "")}${meta.computedAt ? ` · ${esc(new Date(meta.computedAt).toLocaleString("ko-KR"))} 계산` : ""}</div>
</div>`;
}

const errorHtml = (msg, nav) => `<div class="nwatt">${nav ? `<h3>${monthNavHtml(nav).trim()}</h3>` : ""}<div class="error">${esc(msg)}</div></div>`;

const FONT_URL = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
function ensureFont(doc) {
doc = doc || (typeof document !== "undefined" ? document : null);
if (!doc || doc.getElementById("nwatt-font")) return;
const link = doc.createElement("link");
link.id = "nwatt-font";
link.rel = "stylesheet";
link.href = FONT_URL;
(doc.head || doc.documentElement).appendChild(link);
}

const api = { FONT_URL, ensureFont, CSS, PANEL_CSS, html, errorHtml, esc, barGeometry, summaryText, compText, monthNavHtml, dayText, bankText, restText, restDetail, leaveText, headText };
root.NWRender = api;
if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

(function (root) {
"use strict";
const { NWSettings, NWAdapters, NWCalc, NWRender } = root;
const HOST = "workplace.worksmobile.com";
const PAGE_URL = "https://workplace.worksmobile.com/my-space/commute-status";
const HOST_ID = "nwatt-bm-host";

if (location.hostname !== HOST && !window.NWATT_BM_ANY_HOST) {
if (confirm("네이버 웍스 출퇴근 현황 화면에서 눌러 주세요.\n\n지금 출퇴근 현황 화면으로 이동할까요?")) location.href = PAGE_URL;
return;
}

const existing = document.getElementById(HOST_ID);
if (existing) { existing.remove(); return; } // 다시 누르면 닫기

let settings = { collapsed: false };
let last = null;
let sel = null; // 보고 있는 달 {year, month}. null 이면 이번 달 (저장하지 않음: 열 때마다 이번 달)
const host = document.createElement("div");
host.id = HOST_ID;
const shadow = host.attachShadow({ mode: "open" });
document.documentElement.appendChild(host);

async function compute() {
settings = await NWSettings.get();
const adapter = NWAdapters.get("naverworks");
const now = new Date();
const today = NWSettings.todayISO(now);
const year = sel ? sel.year : now.getFullYear(), month = sel ? sel.month : now.getMonth() + 1;
const holidays = NWSettings.holidayDates(settings);
const meta = { adapterName: `네이버 웍스 출퇴근 현황 · 북마크 버전 ${root.NWATT_BM_VERSION || ""}`.trim(), isMock: false, computedAt: Date.now() };
meta.monthNav = { options: NWCalc.recentMonths(today), value: `${year}-${String(month).padStart(2, "0")}` };
try {
const records = await adapter.fetchMonthRecords(year, month, { today, holidays });
const workdays = records.some((r) => typeof r.workday === "boolean") ? records.filter((r) => r.workday).map((r) => r.date) : undefined;
last = { summary: NWCalc.computeMonth({ year, month, today, holidays, workdays, records, nowMin: now.getHours() * 60 + now.getMinutes() }), meta };
} catch (err) {
last = { error: String((err && err.message) || err), meta };
}
}

function render() {
NWRender.ensureFont();
const collapsed = !!settings.collapsed;
const body = !last ? "" : last.error ? NWRender.errorHtml(last.error, last.meta && last.meta.monthNav) : NWRender.html(last.summary, last.meta);
shadow.innerHTML = `<style>${NWRender.PANEL_CSS}${NWRender.CSS}</style>
<div class="panel ${collapsed ? "collapsed" : ""}">
<div class="head" data-act="toggle">
<span class="title">${NWRender.esc(NWRender.headText(last))}</span>
<span class="act"><button data-act="refresh" title="다시 계산">↻</button></span>
<button data-act="toggle" title="${collapsed ? "펼치기" : "접기"}">${collapsed ? "◂" : "▸"}</button>
<button data-act="close" title="닫기 (북마크를 다시 눌러도 닫혀요)">✕</button>
</div>
<div class="body">${body}</div>
</div>`;
shadow.querySelector(".panel").addEventListener("click", onClick);
shadow.querySelector(".panel").addEventListener("change", (e) => { if (e.target.dataset && e.target.dataset.act === "month") showMonth(e.target.value); });
}

async function onClick(e) {
const btn = e.target.closest("[data-act]");
if (!btn) return;
e.stopPropagation();
const act = btn.dataset.act;
if (act === "toggle") {
settings.collapsed = !settings.collapsed;
await NWSettings.set({ collapsed: settings.collapsed });
render();
} else if (act === "prev" || act === "next") {
const opts = NWCalc.recentMonths(NWSettings.todayISO(new Date())).map((o) => `${o.year}-${String(o.month).padStart(2, "0")}`);
const cur = last && last.meta && last.meta.monthNav ? last.meta.monthNav.value : opts[0];
const i = Math.min(opts.length - 1, Math.max(0, opts.indexOf(cur) + (act === "prev" ? 1 : -1)));
await showMonth(opts[i]);
} else if (act === "close") {
host.remove();
} else if (act === "refresh") {
last = null;
render();
await compute();
render();
}
}

async function showMonth(ym) {
const now = NWSettings.todayISO(new Date()).slice(0, 7);
sel = !ym || ym === now ? null : { year: +ym.slice(0, 4), month: +ym.slice(5, 7) };
last = null;
render();
await compute();
render();
}

NWSettings.get().then((s) => { settings = s; render(); return compute(); }).then(render);
})(globalThis);

})();