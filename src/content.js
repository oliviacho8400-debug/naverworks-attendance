// content script (workplace.worksmobile.com, 최상위 프레임에서만)
// 어댑터로 이번 달 기록을 가져와 계산하고, 화면 오른쪽 세로 사이드 패널에 보여 준다.
(function () {
  "use strict";
  if (window !== window.top) return;
  const { NWSettings, NWAdapters, NWCalc, NWRender } = globalThis;

  let settings = null;
  let last = null; // { summary?, error?, meta }
  let host = null, shadow = null;

  async function compute() {
    settings = await NWSettings.get();
    const adapter = NWAdapters.get(settings.adapter);
    const now = new Date();
    const today = NWSettings.todayISO(now);
    const year = now.getFullYear(), month = now.getMonth() + 1;
    const holidays = NWSettings.holidayDates(settings);
    const meta = { adapterId: adapter.id, adapterName: adapter.name, isMock: adapter.isMock, computedAt: Date.now(), pageMatched: adapter.matchesPage(location) };
    try {
      const records = await adapter.fetchMonthRecords(year, month, { today, holidays });
      // 어댑터가 날짜별 근무일 여부(workday)를 주면 그걸 근무일로 사용 (공휴일 목록보다 우선)
      const workdays = records.some((r) => typeof r.workday === "boolean") ? records.filter((r) => r.workday).map((r) => r.date) : undefined;
      const summary = NWCalc.computeMonth({ year, month, today, holidays, workdays, records });
      last = { summary, meta };
      chrome.storage.local.set({ lastResult: last }); // 팝업용 캐시 (로컬에만)
    } catch (err) {
      last = { error: String((err && err.message) || err), meta };
    }
    return last;
  }

  function render() {
    if (!host) {
      host = document.createElement("div");
      host.id = "nwatt-panel-host";
      shadow = host.attachShadow({ mode: "closed" });
      document.documentElement.appendChild(host);
    }
    const collapsed = !!settings.collapsed;
    const body = !last ? "" : last.error ? NWRender.errorHtml(last.error) : NWRender.html(last.summary, last.meta);
    shadow.innerHTML = `<style>${NWRender.PANEL_CSS}${NWRender.CSS}</style>
<div class="panel ${collapsed ? "collapsed" : ""}">
  <div class="head" data-act="toggle">
    <span class="title">${NWRender.esc(NWRender.headText(last))}</span>
    <span class="act">
      <button data-act="refresh" title="다시 계산">↻</button>
      <button data-act="options" title="설정">⚙</button>
    </span>
    <button data-act="toggle" title="${collapsed ? "펼치기" : "접기"}">${collapsed ? "◂" : "▸"}</button>
  </div>
  <div class="body">${body}</div>
</div>`;
    shadow.querySelector(".panel").addEventListener("click", onClick);
  }

  async function onClick(e) {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    e.stopPropagation();
    if (act === "toggle") {
      settings.collapsed = !settings.collapsed;
      await NWSettings.set({ collapsed: settings.collapsed });
      render();
    } else if (act === "refresh") {
      await compute();
      render();
    } else if (act === "options") {
      chrome.runtime.sendMessage({ type: "nwatt:openOptions" });
    }
  }

  // 팝업 요청에 응답
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === "nwatt:getResult") {
      (msg.refresh || !last ? compute() : Promise.resolve(last)).then((r) => { if (host) render(); sendResponse(r); });
      return true;
    }
    return false;
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (["adapter", "holidays"].some((k) => k in changes)) compute().then(start);
  });

  function start() {
    if (!last.meta.pageMatched) { if (host) { host.remove(); host = null; } return; }
    render();
  }

  compute().then(start);
  setInterval(() => compute().then(start), 5 * 60 * 1000); // 퇴근 기록 반영
})();
