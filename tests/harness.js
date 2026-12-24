// 아주 작은 테스트 하네스 (브라우저·node 공용, 의존성 없음)
(function (root) {
  "use strict";
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });
  const show = (v) => JSON.stringify(v);
  function eq(actual, expected, msg) {
    if (show(actual) !== show(expected)) throw new Error(`${msg ? msg + ": " : ""}기대 ${show(expected)}, 실제 ${show(actual)}`);
  }
  const ok = (v, msg) => { if (!v) throw new Error(msg || "참이 아님"); };
  async function run() {
    const results = [];
    for (const t of tests) {
      try { await t.fn(); results.push({ name: t.name, ok: true }); } catch (e) { results.push({ name: t.name, ok: false, error: e.message }); }
    }
    return results;
  }
  root.T = { test, eq, ok, run };
})(globalThis);
