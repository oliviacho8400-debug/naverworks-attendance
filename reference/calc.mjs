// 근태 계산기: node calc.mjs <input.json> <output.html>
// input: { title, start, end, today, holidays?: ["YYYY-MM-DD"],
//          records: [{ date, in: "HH:MM", out?: "HH:MM", leave?: "연차"|"오전반차"|"오후반차"|"오전반반차"|"오후반반차"|"재택" }] }
import { readFileSync, writeFileSync } from "node:fs";

// node 없으면: ego-browser nodejs 안에서 globalThis.CALC_ARGS = [in, out] 후 import
const [inPath, outPath] = globalThis.CALC_ARGS || process.argv.slice(2);
const input = JSON.parse(readFileSync(inPath, "utf8"));

const DAY = 480, CAP = 600;
const CREDIT = { 연차: 480, 재택: 480, 반차: 240, 오전반차: 240, 오후반차: 240, 반반차: 120, 오전반반차: 120, 오후반반차: 120 };
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const hm = (m) => { const s = m < 0 ? "-" : ""; m = Math.abs(Math.round(m)); return `${s}${Math.floor(m / 60)}시간 ${String(m % 60).padStart(2, "0")}분`; };
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const WD = ["일", "월", "화", "수", "목", "금", "토"];

// 기간 내 평일(공휴일 제외) = 근무일
const holidays = new Set(input.holidays || []);
const workdays = [];
for (let d = new Date(input.start + "T00:00:00"); d <= new Date(input.end + "T00:00:00"); d.setDate(d.getDate() + 1)) {
  const iso = d.toLocaleDateString("sv-SE");
  if (d.getDay() !== 0 && d.getDay() !== 6 && !holidays.has(iso)) workdays.push(iso);
}
const standard = workdays.length * DAY;
const lastDay = workdays[workdays.length - 1];
const byDate = Object.fromEntries(input.records.map((r) => [r.date, r]));

// 실근무 = 퇴근-출근 - 점심(12:00~13:00과 겹치는 만큼)
const lunch = (a, b) => Math.max(0, Math.min(b, 780) - Math.max(a, 720));
const worked = (r) => {
  if (!r.in || !r.out) return 0;
  const a = toMin(r.in), b = toMin(r.out);
  return b - a - lunch(a, b);
};

let total = 0;
const rows = [];
for (const date of workdays) {
  const r = byDate[date];
  if (!r) { rows.push({ date, empty: date > input.today }); continue; }
  const credit = CREDIT[r.leave] || 0;
  let w = worked(r);
  // 오후 휴가는 휴가 시작 시각이 곧 퇴근이라 초과 인정 안 함 (오전 휴가는 초과 적립됨)
  if (r.leave?.startsWith("오후")) w = Math.min(w, DAY - credit);
  const day = r.leave === "연차" || r.leave === "재택" ? credit : w + credit; // 재택은 8h 고정, 초과 인정 안 함
  const isToday = date === input.today && !r.out;
  rows.push({ date, r, w, credit, day, over: day - DAY, bonus: day > CAP, isToday });
  if (!isToday) total += day;
}

// 마지막 날: 오늘 몇 시에 퇴근하면 되나
let leaveAt = null;
const todayRow = rows.find((x) => x.isToday);
if (input.today === lastDay && todayRow) {
  const need = standard - total - (todayRow.credit || 0);
  const start = toMin(todayRow.r.in);
  let end = start + Math.max(0, need);
  end = start + Math.max(0, need) + lunch(start, end);
  leaveAt = start + Math.max(0, need) + lunch(start, end);
}

const diff = total - standard;
// 지금까지(오늘 제외) 표준 대비 적립, 남은 근무일(오늘 포함) 하루 평균 필요 시간
const past = workdays.filter((d) => d < input.today).length * DAY;
const bank = total - past;
const left = workdays.filter((d) => d >= input.today).length;
const perDay = left ? (standard - total) / left : 0;
const pct = Math.min(100, (total / standard) * 100);
const face = diff < 0 ? "😢" : "🔥";
const tr = rows.map((x) => {
  const d = new Date(x.date + "T00:00:00");
  const label = `${x.date.slice(5)} (${WD[d.getDay()]})`;
  if (!x.r) return `<tr class="muted"><td>${label}</td><td colspan="4">${x.empty ? "예정" : "기록 없음"}</td></tr>`;
  if (x.isToday) return `<tr><td>${label}</td><td>${x.r.in} ~ 근무 중</td><td>${x.r.leave || ""}</td><td colspan="2">${leaveAt != null ? `👉 <b>${clock(leaveAt)}</b> 퇴근하면 OK` : "근무 중"}</td></tr>`;
  const cls = x.over < 0 ? "short" : x.over > 0 ? "over" : "";
  const mark = x.over < 0 ? "😢" : x.over > 0 ? "🔥" : "✅";
  return `<tr><td>${label}</td><td>${x.r.leave === "연차" || x.r.leave === "재택" ? "-" : `${x.r.in} ~ ${x.r.out}`}</td><td>${x.r.leave || ""}</td><td>${hm(x.day)}</td><td class="${cls}">${mark} ${x.over > 0 ? "+" : ""}${hm(x.over)}${x.bonus ? " 🎁휴가 발생" : ""}</td></tr>`;
}).join("");

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font-family:var(--font-sans,system-ui);color:var(--foreground,#171717);background:var(--background,#fff)}
h3{margin:0 0 12px;font-size:15px}
.cmp{display:grid;grid-template-columns:110px 1fr auto;gap:8px 12px;align-items:center;margin-bottom:6px}
.bar{height:14px;border-radius:7px;background:var(--muted,#eee);overflow:hidden}
.fill{height:100%;border-radius:7px}
.std{background:var(--muted-foreground,#999)}
.me.short{background:#60a5fa}.me.over{background:#ef4444}
.big{font-size:22px;margin:10px 0 16px}
.big.over{color:#ef4444}.big.short{color:#3b82f6}
table{border-collapse:collapse;width:100%;font-size:13px}
td{padding:6px 8px;border-bottom:1px solid var(--border,#e5e5e5)}
td.over{color:#ef4444;font-weight:600}td.short{color:#3b82f6}
.muted td{color:var(--muted-foreground,#999)}
.leave{font-size:20px;font-weight:700;margin:4px 0 14px;color:#ef4444}
</style></head><body>
<h3>${input.title || "근무시간"} · ${input.start} ~ ${input.end} (근무일 ${workdays.length}일)</h3>
<div class="cmp"><span>표준 근무시간</span><div class="bar"><div class="fill std" style="width:100%"></div></div><b>${hm(standard)}</b></div>
<div class="cmp"><span>내 근무시간</span><div class="bar"><div class="fill me ${diff < 0 ? "short" : "over"}" style="width:${pct}%"></div></div><b>${hm(total)}</b></div>
<div class="big ${bank < 0 ? "short" : "over"}">${bank < 0 ? "😢" : "🔥"} 어제까지 ${bank < 0 ? `${hm(-bank)} 부족` : `${hm(bank)} 적립`} · 이번 달 남은 시간 ${hm(Math.max(0, -diff))}${left ? ` (남은 ${left}일, 하루 평균 ${hm(perDay)})` : ""}</div>
${leaveAt != null ? `<div class="leave">🏃 오늘은 ${clock(leaveAt)}에 퇴근하면 돼요</div>` : ""}
<table>${tr}</table></body></html>`;
writeFileSync(outPath, html);
console.log(JSON.stringify({ standard, total, diff, leaveAt: leaveAt != null ? clock(leaveAt) : null }));
