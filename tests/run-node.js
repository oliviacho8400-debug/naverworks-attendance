// node 가 있으면: node tests/run-node.js
require("../src/holidays.js");
require("../src/calc.js");
require("../src/early-leave.js");
require("../src/adapters/naverworks.js");
require("../src/render.js");
require("./fixtures/commute-dec.js");
require("./fixtures/absence-2026.js");
require("./harness.js");
require("./calc.test.js");
require("./naverworks.test.js");
require("./render.test.js");
require("./early.test.js");
require("./month.test.js");
require("./rules.test.js");

globalThis.T.run().then((results) => {
  for (const r of results) console.log(`${r.ok ? "✔" : "✘"} ${r.name}${r.ok ? "" : `\n    ${r.error}`}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `\n${failed}개 실패 / ${results.length}개` : `\n${results.length}개 모두 통과`);
  process.exitCode = failed ? 1 : 0;
});
