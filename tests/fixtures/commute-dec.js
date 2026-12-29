// 합성 데이터: 네이버 웍스 GET /my-space/commute-status/list 응답 형식 (2026년 12월, 12/24 근무 중).
// 실제 사람의 기록이 아니다. 필드 구성은 실제 응답과 같고, 합계가 테스트 기대값(137시간 50분, 지금까지 +1시간 50분)이 되도록 만듦.
(function () {
  // [날짜, dayTpCd, 출근, 퇴근, 부재시간]
  const DAYS = [
    ["01", "WORK", "0900", "1820", "0000"], // +20분
    ["02", "WORK", "0900", "1800", "0000"],
    ["03", "WORK", "0830", "1330", "0400"], // 오후반차 (4시간 근무 + 4시간)
    ["04", "WORK", null, null, "0800"], // 재택 (부재 일정으로 구분)
    ["05", "CLOSED", null, null, "0000"],
    ["06", "HOLIDAY", null, null, "0000"],
    ["07", "WORK", "0900", "1730", "0000"], // -30분
    ["08", "WORK", "0800", "2030", "0000"], // +2시간 30분 (출퇴근 12시간 30분 − 휴게 2시간)
    ["09", "WORK", "0900", "1800", "0000"],
    ["10", "WORK", "0830", "1330", "0400"], // 오후반차
    ["11", "WORK", null, null, "0800"], // 재택
    ["12", "CLOSED", null, null, "0000"],
    ["13", "HOLIDAY", null, null, "0000"],
    ["14", "WORK", "0900", "1810", "0000"], // +10분
    ["15", "WORK", "0900", "1700", "0000"], // -1시간
    ["16", "WORK", "0900", "1800", "0000"],
    ["17", "WORK", "1000", "1710", "0200"], // 오전반반차 +10분
    ["18", "WORK", null, null, "0800"], // 연차
    ["19", "CLOSED", null, null, "0000"],
    ["20", "HOLIDAY", null, null, "0000"],
    ["21", "WORK", "0900", "1830", "0000"], // +30분
    ["22", "WORK", "0900", "1800", "0000"],
    ["23", "WORK", "0900", "1740", "0000"], // -20분
    ["24", "WORK", "0900", null, "0000"], // 오늘, 근무 중
    ["25", "HOLIDAY", null, null, null], // 성탄절
    ["26", "CLOSED", null, null, null],
    ["27", "HOLIDAY", null, null, null],
    ["28", "WORK", null, null, null],
    ["29", "WORK", null, null, null],
    ["30", "WORK", null, null, null],
    ["31", "WORK", null, null, null],
  ];
  const item = ([d, type, inHm, outHm, absence]) => ({
    tenantId: null, companyId: null, empId: "00000000-0000-4000-8000-000000000001",
    workId: "100000", checkYmd: `202612${d}`,
    realInHm: inHm, realOutHm: outHm,
    restTime: absence == null ? null : inHm && outHm ? "0100" : "0000",
    awayTime: absence == null ? null : "0000", absenceTime: absence, checkTime: absence == null ? null : "0000",
    lateYn: null, earlyYn: null, keepWorkYn: "Y", modifyYn: "Y", dayTpCd: type, hasWorkId: true,
    standInHm: "0900", standOutHm: null, dummyYn: "N", inCheckTpStr: inHm ? "PC" : null, outCheckTpStr: outHm ? "PC" : null,
    workLocationNm: "사무실",
  });
  const list = DAYS.map(item);
  globalThis.FIXTURE_COMMUTE_DEC = {
    success: true, resultCode: "200 OK", message: null, messageCode: null,
    data: {
      workProperty: { CHECK_YMD: "20261224", STANDARD_IN_HM: "0900", keepWorkUseYn: "use" },
      addDummyList: list,
      list: list.map((x) => ({ ...x })), // 실제 응답처럼 같은 날이 두 목록에 중복으로 옴
    },
  };
  if (typeof module !== "undefined" && module.exports) module.exports = globalThis.FIXTURE_COMMUTE_DEC;
})();
