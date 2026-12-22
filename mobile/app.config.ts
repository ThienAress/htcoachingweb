import type { ConfigContext, ExpoConfig } from "expo/config";
import { version } from "./package.json";

const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
const iosUrlScheme = iosClientId
  ? iosClientId.split(".").reverse().join(".")
  : "com.googleusercontent.apps.placeholder";

export default ({ config }: ConfigContext): ExpoConfig => ({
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
    package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE || "com.example.htcoaching",
  },
  plugins: [
    ...(config.plugins ?? []),
    ["react-native-nitro-google-signin", { iosUrlScheme }],
  ],
  extra: {
    ...config.extra,
    apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim(),
    google: {
      iosClientId,
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim(),
    },
  },
});
