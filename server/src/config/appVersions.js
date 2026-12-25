const minimums = new Map([
  ["ios", "APP_MINIMUM_VERSION_IOS"],
  ["android", "APP_MINIMUM_VERSION_ANDROID"],
]);
const parts = value => /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value ?? "") ? value.split(".").map(Number) : undefined;

/**
 * Chỉ báo cũ khi biết chắc cả hai phiên bản. Chưa đặt biến, đặt sai dạng hoặc yêu cầu không nói rõ nền tảng thì cho qua:
 * đây là cổng tương thích, không phải lớp bảo mật.
 */
export const isAppOutdated = (platform, version, env = process.env) => {
  const minimum = parts(env[minimums.get(platform)]);
  const current = parts(version);
  if (!minimum || !current) return false;
  const index = minimum.findIndex((part, i) => part !== current[i]);
  return index >= 0 && current[index] < minimum[index];
};
