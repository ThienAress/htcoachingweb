import type { ConfigContext, ExpoConfig } from "expo/config";
import { version } from "./package.json";

const staging = "https://htcoachingweb-staging.onrender.com";

export default ({ config }: ConfigContext): ExpoConfig => {
  if (process.env.HT_EXPO_GO_STAGING === "1") {
    return {
      name: "HT Coaching Staging",
      slug: "htcoaching-staging",
      // Các màn trong staging/ chỉ có màu nền sáng.
      userInterfaceStyle: "light",
      version,
      platforms: ["ios", "android"],
      plugins: [["expo-router", { root: "staging" }]],
      extra: { apiUrl: staging },
    };
  }
  if (process.env.HT_EXPO_GO_STAGING === "app") {
    return {
      ...config,
      name: "HT Coaching Staging",
      slug: "htcoaching-staging-app",
      version,
      platforms: ["ios", "android"],
      extra: { ...config.extra, apiUrl: staging, browserLogin: true },
    };
  }

  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const iosUrlScheme = iosClientId
    ? iosClientId.split(".").reverse().join(".")
    : "com.googleusercontent.apps.placeholder";
  return {
    ...config,
    name: config.name ?? "HT Coaching",
    slug: config.slug ?? "htcoaching",
    scheme: "htcoaching",
    version,
    runtimeVersion: { policy: "appVersion" },
    platforms: ["ios", "android"],
    ios: {
      bundleIdentifier: process.env.EXPO_PUBLIC_IOS_BUNDLE_ID || "com.example.htcoaching",
      usesAppleSignIn: true,
      supportsTablet: true,
    },
    android: {
      // Ảnh bữa ăn chờ gửi nằm trên máy: không để Android tự chép sang Google Drive của người dùng.
      allowBackup: false,
      package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE || "com.example.htcoaching",
      adaptiveIcon: {
        foregroundImage: "./assets/images/icon-android.png",
        monochromeImage: "./assets/images/icon-mot-mau.png",
        backgroundColor: "#111111",
      },
    },
    plugins: [
      ...(config.plugins ?? []),
      ["react-native-nitro-google-signin", { iosUrlScheme }],
    ],
    extra: {
      ...config.extra,
      apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim(),
      iosAppId: process.env.EXPO_PUBLIC_IOS_APP_ID?.trim(),
      google: {
        iosClientId,
        webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim(),
      },
    },
  };
};
