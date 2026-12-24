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
  const host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });
  document.documentElement.appendChild(host);

  async function compute() {
    settings = await NWSettings.get();
    const adapter = NWAdapters.get("naverworks");
    const now = new Date();
    const today = NWSettings.todayISO(now);
    const year = now.getFullYear(), month = now.getMonth() + 1;
    const holidays = NWSettings.holidayDates(settings);
    const meta = { adapterName: `네이버 웍스 출퇴근 현황 · 북마크 버전 ${root.NWATT_BM_VERSION || ""}`.trim(), isMock: false, computedAt: Date.now() };
    try {
      const records = await adapter.fetchMonthRecords(year, month, { today, holidays });
      const workdays = records.some((r) => typeof r.workday === "boolean") ? records.filter((r) => r.workday).map((r) => r.date) : undefined;
      last = { summary: NWCalc.computeMonth({ year, month, today, holidays, workdays, records }), meta };
    } catch (err) {
      last = { error: String((err && err.message) || err), meta };
    }
  }

  function render() {
    const collapsed = !!settings.collapsed;
    const body = !last ? "" : last.error ? NWRender.errorHtml(last.error) : NWRender.html(last.summary, last.meta);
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
    } else if (act === "close") {
      host.remove();
    } else if (act === "refresh") {
      last = null;
      render();
      await compute();
      render();
    }
  }

  NWSettings.get().then((s) => { settings = s; render(); return compute(); }).then(render);
})(globalThis);
