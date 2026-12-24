// 북마크 버전 진입점: 누르면 패널 열기, 열려 있으면 닫기.
// 계산(NWCalc)·어댑터(네이버 웍스)·렌더(NWRender, 패널 CSS 포함)는 확장과 같은 코드를 쓴다.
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
      // 목록은 이번 달부터 과거 순: 이전 달 = +1, 다음 달 = -1 (미래 달 없음)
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
