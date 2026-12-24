// tests/preview.html 용 가짜 chrome API (메모리 저장)
(function () {
  "use strict";
  const params = new URLSearchParams(location.search);
  const today = params.get("today");
  if (today) {
    const fixed = new Date(`${today}T12:00:00`).getTime();
    const RealDate = Date;
    globalThis.Date = class extends RealDate {
      constructor(...a) { super(...(a.length ? a : [fixed])); }
      static now() { return fixed; }
    };
  }

  const store = { adapter: "fixture", collapsed: params.get("collapsed") === "1" };
  const listeners = [];
  globalThis.chrome = {
    storage: {
      local: {
        async get(keys) {
          const ks = typeof keys === "string" ? [keys] : keys || Object.keys(store);
          return Object.fromEntries(ks.filter((k) => k in store).map((k) => [k, store[k]]));
        },
        async set(patch) { Object.assign(store, patch); },
        async remove(keys) { [].concat(keys).forEach((k) => delete store[k]); },
      },
      onChanged: { addListener: (fn) => listeners.push(fn) },
    },
    runtime: { onMessage: { addListener() {} }, sendMessage() {} },
  };
})();
