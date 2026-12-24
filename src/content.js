// content script (workplace.worksmobile.com, 최상위 프레임에서만)
// 어댑터로 이번 달 기록을 가져와 계산하고, 화면 오른쪽 세로 사이드 패널에 보여 준다.
(function () {
  "use strict";
  if (window !== window.top) return;
  const { NWSettings, NWAdapters, NWCalc, NWRender } = globalThis;

  let settings = null;
  let last = null; // { summary?, error?, meta }
  let host = null, shadow = null;
  let sel = null; // 보고 있는 달 {year, month}. null 이면 이번 달 (저장하지 않음: 열 때마다 이번 달)

  async function compute() {
    settings = await NWSettings.get();
    const adapter = NWAdapters.get(settings.adapter);
    const now = new Date();
    const today = NWSettings.todayISO(now);
    const year = sel ? sel.year : now.getFullYear(), month = sel ? sel.month : now.getMonth() + 1;
    const holidays = NWSettings.holidayDates(settings);
    const meta = { adapterId: adapter.id, adapterName: adapter.name, isMock: adapter.isMock, computedAt: Date.now(), pageMatched: adapter.matchesPage(location) };
    const months = NWCalc.recentMonths(today);
    meta.monthNav = { options: months, value: `${year}-${String(month).padStart(2, "0")}` };
    try {
      const records = await adapter.fetchMonthRecords(year, month, { today, holidays });
      // 어댑터가 날짜별 근무일 여부(workday)를 주면 그걸 근무일로 사용 (공휴일 목록보다 우선)
      const workdays = records.some((r) => typeof r.workday === "boolean") ? records.filter((r) => r.workday).map((r) => r.date) : undefined;
      const summary = NWCalc.computeMonth({ year, month, today, holidays, workdays, records, nowMin: now.getHours() * 60 + now.getMinutes() });
      last = { summary, meta };
      if (!sel) chrome.storage.local.set({ lastResult: last }); // 팝업용 캐시 (이번 달만, 로컬에만)
    } catch (err) {
      last = { error: String((err && err.message) || err), meta };
    }
    return last;
  }

  function render() {
    NWRender.ensureFont();
    if (!host) {
      host = document.createElement("div");
      host.id = "nwatt-panel-host";
      shadow = host.attachShadow({ mode: "closed" });
      document.documentElement.appendChild(host);
    }
    const collapsed = !!settings.collapsed;
    const body = !last ? "" : last.error ? NWRender.errorHtml(last.error, last.meta && last.meta.monthNav) : NWRender.html(last.summary, last.meta);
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
    shadow.querySelector(".panel").addEventListener("change", onChange);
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
    } else if (act === "prev" || act === "next") {
      await moveMonth(act === "prev" ? 1 : -1);
    } else if (act === "refresh") {
      await compute();
      render();
    } else if (act === "options") {
      chrome.runtime.sendMessage({ type: "nwatt:openOptions" });
    }
  }

  // 월 이동: step 1 = 이전 달, -1 = 다음 달 (목록은 이번 달부터 과거 순, 미래 달 없음)
  async function showMonth(ym) {
    const now = NWSettings.todayISO(new Date()).slice(0, 7);
    sel = !ym || ym === now ? null : { year: +ym.slice(0, 4), month: +ym.slice(5, 7) };
    last = null;
    render();
    await compute();
    render();
  }
  async function moveMonth(step) {
    const opts = NWCalc.recentMonths(NWSettings.todayISO(new Date())).map((o) => `${o.year}-${String(o.month).padStart(2, "0")}`);
    const cur = last && last.meta && last.meta.monthNav ? last.meta.monthNav.value : opts[0];
    const i = Math.min(opts.length - 1, Math.max(0, opts.indexOf(cur) + step));
    await showMonth(opts[i]);
  }
  function onChange(e) {
    if (e.target.dataset && e.target.dataset.act === "month") showMonth(e.target.value);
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
