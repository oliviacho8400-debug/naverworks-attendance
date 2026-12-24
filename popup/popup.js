// 툴바 팝업: 현재 탭(네이버 웍스)의 content script 에 결과를 묻고, 없으면 마지막 계산 결과를 보여 준다.
(function () {
  "use strict";
  const { NWSettings, NWAdapters, NWCalc, NWRender } = globalThis;
  const PAGE_URL = "https://workplace.worksmobile.com/my-space/commute-status";
  const $ = (id) => document.getElementById(id);

  const style = document.createElement("style");
  style.textContent = NWRender.CSS;
  document.head.appendChild(style);

  function show(result, note) {
    $("note").textContent = note || "";
    if (!result) {
      $("out").innerHTML = NWRender.errorHtml("아직 계산 결과가 없어요. 네이버 웍스 출퇴근 현황 화면을 열어 주세요.");
    } else if (result.error) {
      $("out").innerHTML = NWRender.errorHtml(result.error);
    } else {
      $("out").innerHTML = NWRender.html(result.summary, { ...result.meta, monthNav: null });
    }
  }

  async function askTab(refresh) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return null;
    try {
      return await chrome.tabs.sendMessage(tab.id, { type: "nwatt:getResult", refresh }, { frameId: 0 });
    } catch (_) {
      return null; // 네이버 웍스 탭이 아님
    }
  }

  // 목 어댑터는 페이지 없이도 계산 가능
  async function computeMock() {
    const now = new Date();
    const today = NWSettings.todayISO(now);
    const year = now.getFullYear(), month = now.getMonth() + 1;
    const settings = await NWSettings.get();
    const holidays = NWSettings.holidayDates(settings);
    const adapter = NWAdapters.get("mock");
    const records = await adapter.fetchMonthRecords(year, month, { today, holidays });
    return {
      summary: NWCalc.computeMonth({ year, month, today, holidays, records }),
      meta: { adapterName: adapter.name, isMock: true, computedAt: Date.now() },
    };
  }

  async function load(refresh) {
    const fromTab = await askTab(refresh);
    if (fromTab) return show(fromTab);
    const settings = await NWSettings.get();
    if (settings.adapter === "mock") return show(await computeMock(), "샘플 데이터로 계산했어요.");
    const { lastResult } = await chrome.storage.local.get("lastResult");
    show(lastResult, lastResult ? "네이버 웍스 탭이 아니라서 마지막 계산 결과를 보여 줘요." : "");
  }

  $("refresh").addEventListener("click", () => load(true));
  $("open").addEventListener("click", () => chrome.tabs.create({ url: PAGE_URL }));
  $("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
  load(false);
})();
