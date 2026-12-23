// Dùng Expo Go trên cùng mạng với máy phát triển. Expo CLI nhận tài khoản của người chạy.
// Mặc định chỉ mở thư viện công khai. Thêm "app" để chạy cả app, đăng nhập Google qua trình duyệt.
const { execFileSync } = require("node:child_process");
const path = require("node:path");

process.chdir(__dirname);
Object.assign(process.env, {
  HT_EXPO_GO_STAGING: process.argv[2] === "app" ? "app" : "1",
  EXPO_NO_DOTENV: "1",
  EXPO_NO_CLIENT_ENV_VARS: "1",
  EXPO_NO_TYPESCRIPT_SETUP: "1",
  EXPO_NO_TELEMETRY: "1",
  EXPO_NO_DEPENDENCY_VALIDATION: "1",
});

const contracts = path.resolve(__dirname, "../packages/contracts");
execFileSync(process.execPath, [require.resolve("typescript/bin/tsc", { paths: [contracts] })], {
  cwd: contracts, stdio: "inherit",
});

const cli = require.resolve("expo/bin/cli");
process.argv = [process.execPath, cli, "start", "--go", "--lan", "--port", "8081", "--max-workers", "2"];
require(cli);
