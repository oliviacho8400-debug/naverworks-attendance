// 북마크 버전용 chrome.storage.local 대용 (페이지 localStorage 의 "nwatt.bm" 키 하나에 저장)
// build.ps1 이 모든 모듈을 하나의 함수 안에 넣고, 이 파일의 chrome / globalThis 가
// 모듈들이 보는 전역을 가린다 (페이지 전역을 더럽히지 않음).
const NS = {};
const globalThis = NS; // eslint-disable-line no-shadow-restricted-names
const chrome = (() => {
  const KEY = "nwatt.bm";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (_) { /* 저장 불가 */ } };
  return {
    storage: {
      local: {
        async get(keys) {
          const all = load();
          const ks = keys == null ? Object.keys(all) : typeof keys === "string" ? [keys] : keys;
          return Object.fromEntries(ks.filter((k) => k in all).map((k) => [k, all[k]]));
        },
        async set(patch) { save({ ...load(), ...patch }); },
        async remove(keys) { const all = load(); [].concat(keys).forEach((k) => delete all[k]); save(all); },
      },
    },
  };
})();
