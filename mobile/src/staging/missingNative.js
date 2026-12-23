// Thay module native mà Expo Go không có: đăng nhập Apple, SDK Google và thông báo đẩy.
const known = {
  __esModule: true,
  default: {},
  AndroidImportance: { DEFAULT: 3 },
  isAvailableAsync: async () => false,
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: true, status: "undetermined" }),
  requestPermissionsAsync: async () => ({ granted: false, canAskAgain: false, status: "denied" }),
  getLastNotificationResponse: () => null,
};

module.exports = new Proxy(known, {
  get: (target, key) => {
    if (key in target) return target[key];
    if (typeof key === "string" && key.endsWith("Async")) return async () => null;
    return () => ({ remove() {} });
  },
});
