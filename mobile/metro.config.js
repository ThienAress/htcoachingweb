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

module.exports = config;
