(function () {
  "use strict";
  const { NWSettings, NWHolidays } = globalThis;
  const $ = (id) => document.getElementById(id);
  const flash = (msg) => { $("status").textContent = msg; setTimeout(() => { $("status").textContent = ""; }, 2500); };

  async function load() {
    const s = await NWSettings.get();
    document.querySelectorAll("input[name=adapter]").forEach((r) => { r.checked = r.value === s.adapter; });
    $("holidays").value = NWHolidays.format(NWSettings.holidayList(s));
  }

  $("save").addEventListener("click", async () => {
    const { list, errors } = NWHolidays.parse($("holidays").value);
    $("holidayErr").textContent = errors.length ? `형식이 잘못된 줄이 있어요:\n${errors.join("\n")}` : "";
    if (errors.length) return;
    const def = NWHolidays.format(NWHolidays.DEFAULT);
    await NWSettings.set({
      adapter: document.querySelector("input[name=adapter]:checked").value,
      holidays: NWHolidays.format(list) === def ? null : list, // 내장 목록과 같으면 null (내장 목록 업데이트를 따라감)
    });
    flash("✅ 저장했어요");
  });

  $("resetHolidays").addEventListener("click", () => {
    $("holidays").value = NWHolidays.format(NWHolidays.DEFAULT);
    flash("내장 목록을 불러왔어요. 저장을 눌러야 적용돼요.");
  });

  $("forget").addEventListener("click", async () => {
    await chrome.storage.local.remove(["naverworksIds", "lastResult"]);
    flash("지웠어요");
  });

  load();
})();
