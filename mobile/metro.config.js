const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const contracts = path.resolve(__dirname, "../packages/contracts");
config.watchFolders = [...new Set([...(config.watchFolders ?? []), contracts])];
// Các hàm Babel chèn vào ESM của gói dùng chung lấy từ bộ công cụ Expo.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  "@babel/runtime": path.resolve(__dirname, "node_modules/@babel/runtime"),
};

// Expo Go thiếu các module native này. Bản thử trên staging thay bằng module rỗng, bản dựng thật không đổi.
if (process.env.HT_EXPO_GO_STAGING === "app") {
  const missing = new Set([
    "expo-apple-authentication", "expo-dev-client", "expo-notifications",
    "react-native-nitro-google-signin", "react-native-nitro-modules",
  ]);
  const filePath = path.resolve(__dirname, "src/staging/missingNative.js");
  const previous = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, name, platform) => missing.has(name)
    ? { type: "sourceFile", filePath }
    : (previous ?? context.resolveRequest)(context, name, platform);
}

module.exports = config;
