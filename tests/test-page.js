// tests/test.html 결과 표시 (확장 페이지에서도 열 수 있게 인라인 스크립트 대신 파일로 둠)
globalThis.T.run().then((results) => {
  const failed = results.filter((r) => !r.ok);
  const summary = document.getElementById("summary");
  summary.textContent = failed.length ? `❌ ${failed.length}개 실패 / ${results.length}개` : `✅ ${results.length}개 모두 통과`;
  summary.className = failed.length ? "fail" : "ok";
  summary.dataset.result = failed.length ? "fail" : "pass";
  document.getElementById("list").innerHTML = results.map((r) =>
    `<div class="${r.ok ? "ok" : "fail"}">${r.ok ? "✔" : "✘"} ${r.name}</div>${r.ok ? "" : `<pre>${r.error.replace(/</g, "&lt;")}</pre>`}`).join("");
});
