// 測試專用帳密（test-owner-pass／test-helper-pass）；瀏覽器測試以此取代 developer-credentials.js，遊戲不會載入。
export const CREDENTIALS={
 "owner": {
  "salt": "00112233445566778899aabbccddeeff",
  "iterations": 1000,
  "hash": "506a0e0981e5b18ff7b3e460f89eb48f478bd0124d9f46dac0fce638bbce53a8"
 },
 "helper": {
  "salt": "ffeeddccbbaa99887766554433221100",
  "iterations": 1000,
  "hash": "ae539a721e1feba30455d23874f62b4db5102931e77c34fd9804d54271807d68"
 }
};
