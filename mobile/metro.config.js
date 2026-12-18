const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const contracts = path.resolve(__dirname, "../packages/contracts");
config.watchFolders = [...new Set([...(config.watchFolders ?? []), contracts])];

module.exports = config;
