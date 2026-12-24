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
    check("남은 시간 문구 (미래 등록 휴가 반영)", text.includes("이번 달 18시간 10분 더 일하면 돼요") && text.includes("남은 3일 · 하루 평균 6시간 3분 (조기퇴근일 제외)"), text.slice(0, 300));
    const cells = (d) => { const tr = [...host.shadowRoot.querySelectorAll("tr")].find((t) => t.cells[0].textContent.startsWith(d)); return tr ? [...tr.cells].map((c) => c.textContent) : null; };
    check("한 줄 행: 12-01", JSON.stringify(cells("12-01")) === JSON.stringify(["12-01 (화)", "09:00 ~ 18:20", "", "8시간 20분", "+20분"]), JSON.stringify(cells("12-01")));
    check("한 줄 행: 12-03 오후반차", JSON.stringify(cells("12-03")) === JSON.stringify(["12-03 (목)", "08:30 ~ 13:30", "오후반차", "8시간", "0분"]), JSON.stringify(cells("12-03")));
    check("한 줄 행: 12-04 재택", JSON.stringify(cells("12-04")) === JSON.stringify(["12-04 (금)", "09:00 ~ 18:00", "재택", "8시간", "0분"]), JSON.stringify(cells("12-04")));
    check("한 줄 행: 12-28 예정 연차", JSON.stringify(cells("12-28")) === JSON.stringify(["12-28 (월)", "예정", "연차", "", ""]), JSON.stringify(cells("12-28")));
    check("한 줄 행: 12-31 예정 조기퇴근", JSON.stringify(cells("12-31")) === JSON.stringify(["12-31 (목)", "예정", "조기퇴근", "", ""]), JSON.stringify(cells("12-31")));
    const hs = [...host.shadowRoot.querySelectorAll("table tr")].map((t) => Math.round(t.getBoundingClientRect().height));
    check("모든 행이 한 줄 높이 (줄바꿈 없음)", Math.max(...hs) - Math.min(...hs) <= 1 && Math.max(...hs) < 30, JSON.stringify([...new Set(hs)]));
    const tbl = host.shadowRoot.querySelector("table"), body = host.shadowRoot.querySelector(".body");
    check("표가 520px 패널 안에 들어감 (가로 스크롤 없음)", tbl.getBoundingClientRect().width <= body.clientWidth && body.scrollWidth <= body.clientWidth, `${tbl.getBoundingClientRect().width} / ${body.clientWidth}`);
    const scrollables = [...host.shadowRoot.querySelectorAll("*")].filter((el) => { const o = getComputedStyle(el); return /(auto|scroll)/.test(o.overflowY + o.overflowX); });
    check("스크롤 영역은 패널 본문 하나", scrollables.length === 1 && scrollables[0] === body, scrollables.map((e) => e.className).join(","));
    check("스크롤바 숨김 (폭 0)", body.offsetWidth - body.clientWidth === 0, body.offsetWidth - body.clientWidth);
    check("가로 스크롤 없음", body.scrollWidth <= body.clientWidth && getComputedStyle(body).overflowX === "hidden");
    body.scrollTop = 200;
    check("휠/터치 스크롤은 동작 (내용이 길면 scrollTop 이동)", body.scrollHeight <= body.clientHeight || body.scrollTop > 0, body.scrollHeight + "/" + body.clientHeight);
    body.scrollTop = 0;
    check("결과 칸은 시간만: +20분 / -30분 / 0분 / +2시간 30분", text.includes("+20분") && text.includes("-30분") && text.includes("0분") && text.includes("+2시간 30분") && !text.includes("· 휴가"));
    check("옛 표현 없음 (넘쳤어요, 모자라요, 0시간)", !/(^|[^0-9])[+-]?0시간|적립|넘쳤어요|모자라요/.test(text));
    check("진단 버튼 없음", !text.includes("진단") && !host.shadowRoot.querySelector('[data-act="diag"]'));
    check("오른쪽 세로 사이드 패널", (() => { const r = host.shadowRoot.querySelector(".panel").getBoundingClientRect(); return r.top === 0 && Math.round(r.right) === innerWidth && Math.round(r.height) === innerHeight && Math.round(r.width) === 520; })());
    // 글꼴: 패널 안에만 Pretendard, 실패 시 기존 글꼴로 대체, 페이지 글꼴은 그대로
    await document.fonts.ready;
    await wait(1500);
    const pf = getComputedStyle(host.shadowRoot.querySelector(".panel")).fontFamily;
    check("패널 글꼴: Pretendard 우선 + 기존 글꼴 대체", /^"?Pretendard Variable"?,\s*Pretendard,\s*system-ui/.test(pf) && /Malgun Gothic/.test(pf), pf);
    check("Pretendard 웹폰트 로드됨", document.fonts.check('13px "Pretendard Variable"', "근무시간") && [...document.fonts].some((f) => f.family.replace(/"/g, "") === "Pretendard Variable" && f.status === "loaded"));
    check("웍스 페이지 글꼴은 그대로", !/Pretendard/.test(getComputedStyle(document.body).fontFamily), getComputedStyle(document.body).fontFamily);
    check("글꼴 링크는 하나만", document.querySelectorAll("#nwatt-font").length === 1);
    const hs2 = [...host.shadowRoot.querySelectorAll("table tr")].map((t) => Math.round(t.getBoundingClientRect().height));
    check("Pretendard 로 바뀐 뒤에도 표 모든 행 한 줄", Math.max(...hs2) - Math.min(...hs2) <= 1 && Math.max(...hs2) < 30, JSON.stringify([...new Set(hs2)]));
    const b2 = host.shadowRoot.querySelector(".body");
    check("Pretendard 로 바뀐 뒤에도 표가 패널 안 (가로 스크롤 없음)", b2.scrollWidth <= b2.clientWidth && host.shadowRoot.querySelector("table").getBoundingClientRect().width <= b2.clientWidth);
    check("출퇴근 목록을 JWT 의 ID 로 호출", calls.some((c) => c.path === "/my-space/commute-status/list" && c.query.companyId === "com-1" && c.query.empId === "emp-1" && c.query.fromDate === "20261201"));
    const abs = calls.find((c) => c.path.endsWith("/my-absence/history"));
    check("부재 일정 호출에 JWT 헤더", abs && abs.headers.Authorization === JWT && abs.headers["jwt-value-path"] === "URL||/{t}/{c}/{e}/||-5" && abs.query.isAnnualOnly === "false");
    check("페이지 전역을 더럽히지 않음", typeof window.NWCalc === "undefined" && typeof window.NWNaverWorks === "undefined");
    check("설정은 localStorage nwatt.bm 에 저장", localStorage.getItem("nwatt.bm") !== null);

    // 월 선택: ◀ 로 11월 → 출퇴근 API 11/1~11/30, 부재 API year=2026, "11월 최종", 남은 시간 숨김
    const sr = () => host.shadowRoot;
    check("월 선택: 이번 달이면 ▶ 비활성", sr().querySelector('[data-act="next"]').disabled && !sr().querySelector('[data-act="prev"]').disabled);
    const before = calls.length;
    sr().querySelector('[data-act="prev"]').click();
    await wait(800);
    const novCalls = calls.slice(before);
    check("◀: 11월 출퇴근 API (20261101~20261130)", novCalls.some((c) => c.path === "/my-space/commute-status/list" && c.query.fromDate === "20261101" && c.query.toDate === "20261130"), JSON.stringify(novCalls.map((c) => c.query)));
    check("◀: 부재 일정 API year=2026", novCalls.some((c) => c.path.endsWith("/my-absence/history") && c.query.year === "2026"));
    const nt = sr().textContent;
    check("◀: 11월 화면 (최종 문구, 남은 시간·퇴근 안내 숨김)", nt.includes("11월 근무시간") && nt.includes("11월 최종") && !nt.includes("더 일하면 돼요") && !nt.includes("하루 평균"), nt.slice(0, 200));
    check("◀: 제목줄도 11월 최종", sr().querySelector(".head .title").textContent.includes("11월 최종"));
    check("◀: 선택값 2026-11, ▶ 활성", sr().querySelector('select[data-act="month"]').value === "2026-11" && !sr().querySelector('[data-act="next"]').disabled);
    const s = sr().querySelector('select[data-act="month"]');
    s.value = "2026-12";
    s.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(800);
    check("목록에서 12월 선택 → 지금까지 문구로 복귀", sr().textContent.includes("🔥 지금까지 1시간 50분 초과했어요"));
    sr().querySelector('[data-act="prev"]').click();
    await wait(800);
    check("선택한 달은 저장 안 함", !/2026-11|"sel"|month/.test(localStorage.getItem("nwatt.bm") || ""), localStorage.getItem("nwatt.bm"));
    check("보상휴가 줄은 초과 10시간 이하면 숨김", !sr().textContent.includes("보상휴가"));
    run();
    await wait(200);
    check("다시 누르면 닫힘", !document.getElementById("nwatt-bm-host"));
    run();
    await wait(800);
    check("또 누르면 다시 열림", !!document.getElementById("nwatt-bm-host"));
    check("다시 열면 이번 달(12월)부터", document.getElementById("nwatt-bm-host").shadowRoot.querySelector('select[data-act="month"]').value === "2026-12");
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
