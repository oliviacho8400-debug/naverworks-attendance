// 계산 결과(NWCalc.computeMonth 반환값) -> HTML. 패널(shadow DOM)과 팝업이 같이 쓴다.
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

  // 화면 오른쪽에 붙는 세로 사이드 패널 (확장 content script 와 북마크 버전 공용, shadow DOM 안에서 사용)
  // 접으면 오른쪽 아래 작은 제목줄만 남는다.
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

  // ---- 문구 (이모지는 요약 줄에만) ----
  // 일별 표 결과 칸: 시간만 ("+20분" / "-30분" / "0분")
  function dayText(over) {
    const t = over > 0 ? `+${dur(over)}` : over < 0 ? `-${dur(over)}` : "0분";
    return t;
  }
  // 지금까지(어제까지) 넘침/모자람
  const bankText = (bank) =>
    bank > 0 ? `🔥 지금까지 ${dur(bank)} 초과했어요` : bank < 0 ? `😢 지금까지 ${dur(bank)} 부족해요` : "✅ 지금까지 딱 맞아요";
  // 요약 줄: 이번 달이면 "지금까지 …", 지난 달이면 "11월 최종 …"
  function summaryText(s) {
    if (!s.isPast) return bankText(s.bank);
    const b = s.bank;
    return b > 0 ? `🔥 ${s.month}월 최종 ${dur(b)} 초과했어요` : b < 0 ? `😢 ${s.month}월 최종 ${dur(b)} 부족했어요` : `✅ ${s.month}월 최종 딱 맞아요`;
  }
  // 보상휴가: 월 누적 초과분이 10시간을 넘은 만큼 (calc 의 compLeave). 0 이면 줄 숨김
  const compText = (s) => (s.compLeave > 0 ? `🌴 보상휴가 ${dur(s.compLeave)}이 추가될 거에요!` : "");
  // 월 선택 (패널에서만): nav = { options: [{year, month}], value: "YYYY-MM" }
  function monthNavHtml(nav) {
    if (!nav || !nav.options || !nav.options.length) return "";
    const key = (o) => `${o.year}-${String(o.month).padStart(2, "0")}`;
    const i = nav.options.findIndex((o) => key(o) === nav.value);
    const opts = nav.options.map((o) => `<option value="${key(o)}"${key(o) === nav.value ? " selected" : ""}>${o.year}년 ${o.month}월</option>`).join("");
    return ` <span class="mnav nw"><button data-act="prev" title="이전 달"${i >= nav.options.length - 1 ? " disabled" : ""}>◀</button>` +
      `<select data-act="month" title="달 선택">${opts}</select>` +
      `<button data-act="next" title="다음 달"${i <= 0 ? " disabled" : ""}>▶</button></span>`;
  }
  // 이번 달 남은 시간
  function restText(s) {
    if (s.remaining <= 0) return s.diff > 0 ? `🎉 이번 달 다 채웠어요 (${dur(s.diff)} 초과)` : "🎉 이번 달 다 채웠어요";
    return `이번 달 ${dur(s.remaining)} 더 일하면 돼요`;
  }
  // 남은 시간 줄 아래 작은 글씨 (어중간한 줄바꿈 방지용으로 따로 둠)
  function restDetail(s) {
    if (!(s.remaining > 0 && s.left)) return "";
    return `남은 ${s.left}일 · 하루 평균 ${dur(s.perDay)}${s.earlySkipped ? " (조기퇴근일 제외)" : ""}`;
  }
  // 오늘 퇴근 안내 (마지막 근무일)
  function leaveText(s) {
    if (s.remoteToday) return "🏠 오늘은 재택이라 18:00 퇴근이에요";
    if (s.leaveAtText == null) return null;
    // 다 채웠어도 퇴근 가능 시각(16:00, 조기퇴근일은 그 날 시각) 전이면 그 시각 이후로 안내
    const waitOut = s.leaveAfter && !s.canLeaveNow;
    if (s.need <= 0) return waitOut ? `🏃 이미 다 채웠어요! ${s.leaveAtText} 이후 퇴근하면 돼요` : "🏃 이미 다 채웠어요! 지금 퇴근해도 돼요";
    return s.leaveAfter ? `🏃 오늘은 ${s.leaveAtText} 이후 퇴근하면 돼요` : `🏃 오늘은 ${s.leaveAtText}에 퇴근하면 돼요`;
  }
  // 패널 제목줄 한 줄 요약. result = { summary?, error? } | null
  function headText(result) {
    if (!result) return "⏱ 근무시간 계산 중…";
    if (result.error) return "⏱ 근무시간 (오류)";
    const s = result.summary;
    const waitOut = s.leaveAfter && !s.canLeaveNow;
    const tail = s.remoteToday ? " · 🏠 18:00 퇴근" : s.leaveAtText && (s.need > 0 || waitOut) ? ` · 🏃 ${s.leaveAtText}${s.leaveAfter ? " 이후" : ""} 퇴근` : "";
    return `⏱ ${summaryText(s)}${s.isPast ? "" : tail}`;
  }

  // 일별 표 (한 줄): 날짜 | 출퇴근 | 휴가 | 근무시간 | 결과
  function row(x, s) {
    const d = `<td class="d">${x.label}</td>`;
    const tag = (s1) => [s1, x.earlyDay].filter(Boolean).join(" · ");
    if (x.status === "future") return `<tr class="muted">${d}<td>예정</td><td>${esc(tag(x.planned))}</td><td></td><td></td></tr>`;
    if (x.status === "missing") return `<tr class="muted">${d}<td colspan="4">${x.isTodayDate ? "아직 출근 기록 없음" : "기록 없음"}</td></tr>`;
    // 10:00 넘어 출근한 날: 출근 시각 주황색 + 휴가 칸에 작게 "10시 이후 출근" (한 줄 유지)
    const lateTag = x.lateIn ? `<span class="lt">10시 이후 출근</span>` : "";
    const leaveTxt = esc(tag(x.remote ? "재택" : x.leaveLabel || x.leave || ""));
    const leave = `<td class="l">${leaveTxt}${leaveTxt && lateTag ? " · " : ""}${lateTag}</td>`;
    // 오전 휴가 끝 전에 찍은 출근은 휴가 끝 시각으로 표시, 실제 찍은 시각은 마우스를 올리면 보이게 (한 줄 유지)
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

  // 비교 막대: 두 막대 모두 max(표준, 내 시간)을 100% 로 잡는다.
  // 내 시간이 표준보다 많으면 표준 막대가 그만큼 짧아지고 내 막대는 끝까지(빨강) + 표준 끝 지점에 세로 기준선.
  // 표준 이하(같음 포함)면 파랑, 기준선 없음.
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

  // 오류 화면. nav 를 주면 월 선택도 같이 보여 줘서 다른 달로 돌아갈 수 있게 한다
  const errorHtml = (msg, nav) => `<div class="nwatt">${nav ? `<h3>${monthNavHtml(nav).trim()}</h3>` : ""}<div class="error">${esc(msg)}</div></div>`;

  // 웹폰트 Pretendard (OFL). shadow DOM 안의 @font-face 는 적용되지 않아서 문서 head 에 한 번만 링크를 넣는다.
  // 이 CSS 는 "Pretendard Variable" 글꼴을 정의만 하므로 웍스 페이지 글자에는 영향이 없고,
  // 패널 CSS 에서만 이 이름을 쓴다. 로딩에 실패하면 font-family 의 다음 글꼴(system-ui, 맑은 고딕)로 보인다.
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
