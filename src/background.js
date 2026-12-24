// 서비스 워커: content script 가 직접 못 하는 일(설정 페이지 열기)만 대신한다.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "nwatt:openOptions") chrome.runtime.openOptionsPage();
});
