// tests/bookmarklet.html: 빌드된 북마크를 가짜 네이버 웍스 환경에서 실행해 확인
(function () {
  "use strict";
  // "오늘" 고정
  const fixed = new Date("2026-12-24T12:00:00").getTime();
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [fixed])); }
    static now() { return fixed; }
  };

  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const JWT = `${b64({ alg: "HS256" })}.${b64({ sub: "emp-1", companyId: "com-1", tenantId: "t" })}.sig`;
  const calls = [];
  const reply = (body, type = "application/json") => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200, headers: { "content-type": type } });
  window.fetch = async (url, init = {}) => {
    const u = new URL(url, "https://workplace.worksmobile.com/");
    calls.push({ path: u.pathname, query: Object.fromEntries(u.searchParams), headers: init.headers || {} });
    if (u.pathname === "/apigw/auth-jwt/access-token") return reply(JWT, "text/plain");
    if (u.pathname === "/my-space/commute-status/list") return reply(window.FIXTURE_COMMUTE_DEC);
    if (u.pathname.endsWith("/my-absence/history")) return reply(window.FIXTURE_ABSENCE_2026);
    return new Response("", { status: 404 });
  };
  window.NWATT_BM_ANY_HOST = true;

  const results = [];
  const check = (name, cond, detail) => results.push({ name, ok: !!cond, detail });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const run = () => { location.href = window.NWATT_BM_HREF; }; // 북마크 클릭과 같은 경로 (URL 디코딩 포함)

  window.addEventListener("load", async () => {
    check("빌드 결과가 있음", typeof window.NWATT_BM_HREF === "string" && window.NWATT_BM_HREF.startsWith("javascript:"), "build.ps1 을 먼저 실행");
    run();
    await wait(800);
    const host = document.getElementById("nwatt-bm-host");
    const text = host && host.shadowRoot ? host.shadowRoot.textContent : "";
    check("패널이 열림", !!host);
    check("합계 137시간 50분", text.includes("137시간 50분"), text.slice(0, 200));
    check("🔥 지금까지 1시간 50분 초과했어요", text.includes("🔥 지금까지 1시간 50분 초과했어요"));
    check("남은 시간 문구 (미래 등록 휴가 반영)", text.includes("이번 달 26시간 10분 더 일하면 돼요") && text.includes("남은 4일 · 하루 평균 6시간 33분"), text.slice(0, 300));
    check("미래 등록 휴가는 예정으로 표시", text.includes("예정 · 연차") && text.includes("예정 · 오후반차"));
    check("결과 칸은 시간만: +20분 / -30분 / 0분 / 휴가", text.includes("+20분") && text.includes("-30분") && text.includes("0분") && text.includes("+2시간 30분 · 휴가"));
    check("옛 표현 없음 (넘쳤어요, 모자라요, 0시간)", !/(^|[^0-9])[+-]?0시간|적립|넘쳤어요|모자라요/.test(text));
    check("재택 날은 09:00 ~ 18:00 (재택)", text.includes("09:00 ~ 18:00 (재택)"));
    check("진단 버튼 없음", !text.includes("진단") && !host.shadowRoot.querySelector('[data-act="diag"]'));
    check("오른쪽 세로 사이드 패널", (() => { const r = host.shadowRoot.querySelector(".panel").getBoundingClientRect(); return r.top === 0 && Math.round(r.right) === innerWidth && Math.round(r.height) === innerHeight && Math.round(r.width) === 520; })());
    check("출퇴근 목록을 JWT 의 ID 로 호출", calls.some((c) => c.path === "/my-space/commute-status/list" && c.query.companyId === "com-1" && c.query.empId === "emp-1" && c.query.fromDate === "20261201"));
    const abs = calls.find((c) => c.path.endsWith("/my-absence/history"));
    check("부재 일정 호출에 JWT 헤더", abs && abs.headers.Authorization === JWT && abs.headers["jwt-value-path"] === "URL||/{t}/{c}/{e}/||-5" && abs.query.isAnnualOnly === "false");
    check("페이지 전역을 더럽히지 않음", typeof window.NWCalc === "undefined" && typeof window.NWNaverWorks === "undefined");
    check("설정은 localStorage nwatt.bm 에 저장", localStorage.getItem("nwatt.bm") !== null);
    run();
    await wait(200);
    check("다시 누르면 닫힘", !document.getElementById("nwatt-bm-host"));
    run();
    await wait(800);
    check("또 누르면 다시 열림", !!document.getElementById("nwatt-bm-host"));
    run();
    await wait(200);

    // 로더 북마크: 이 PC 의 dist/nwatt.js 를 script 로 불러와 같은 동작
    check("로더 북마크가 짧음", window.NWATT_LOADER_HREF.length < 300, window.NWATT_LOADER_HREF.length);
    location.href = window.NWATT_LOADER_HREF;
    await wait(1200);
    const lh = document.getElementById("nwatt-bm-host");
    check("로더로 패널이 열림", lh && lh.shadowRoot.textContent.includes("🔥 지금까지 1시간 50분 초과했어요"));
    check("로더 script 태그는 정리됨", !document.querySelector('script[src*="nwatt.js"]'));
    location.href = window.NWATT_LOADER_HREF;
    await wait(1200);
    check("로더로 다시 누르면 닫힘", !document.getElementById("nwatt-bm-host"));

    const failed = results.filter((r) => !r.ok);
    const summary = document.getElementById("summary");
    summary.textContent = failed.length ? `❌ ${failed.length}개 실패 / ${results.length}개` : `✅ ${results.length}개 모두 통과`;
    summary.className = failed.length ? "fail" : "ok";
    document.getElementById("list").innerHTML = results.map((r) =>
      `<div class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"} ${r.name}${r.ok || !r.detail ? "" : ` — ${String(r.detail).replace(/</g, "&lt;")}`}</div>`).join("");
  });
})();
