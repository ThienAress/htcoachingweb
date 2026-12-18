import type { ExpoConfig } from "expo/config";
import { version } from "./package.json";

const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
const iosUrlScheme = iosClientId
  ? iosClientId.split(".").reverse().join(".")
  : "com.googleusercontent.apps.placeholder";

const config: ExpoConfig = {
  name: "HT Coaching",
  slug: "htcoaching",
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
    package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE || "com.example.htcoaching",
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-apple-authentication",
    ["react-native-nitro-google-signin", { iosUrlScheme }],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim(),
    google: {
      iosClientId,
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim(),
    },
  },
};

export default config;
