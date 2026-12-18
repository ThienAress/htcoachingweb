import { BeVietnamPro_400Regular } from "@expo-google-fonts/be-vietnam-pro/400Regular";
import { BeVietnamPro_600SemiBold } from "@expo-google-fonts/be-vietnam-pro/600SemiBold";
import { BeVietnamPro_700Bold } from "@expo-google-fonts/be-vietnam-pro/700Bold";
import { Oswald_600SemiBold } from "@expo-google-fonts/oswald/600SemiBold";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Utensils from "lucide-react-native/icons/utensils";
import { AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createClient } from "../src/api/client";
import { AuthGate } from "../src/auth/AuthGate";
import { Session } from "../src/auth/session";
import { tokenStore } from "../src/auth/tokenStore";
import { MobileDevice } from "../src/device";
import { createLocalQueue } from "../src/meals/localQueue";
import { DeviceEvents } from "../src/push/DeviceEvents";
import { PushRegistration } from "../src/push/registerPush";
import { color, font, size } from "../src/theme";

const client = createClient({
  baseUrl: Constants.expoConfig?.extra?.apiUrl ?? "",
  version: Constants.expoConfig?.version ?? "0.1.0",
  development: __DEV__,
});
const session = new Session(client, tokenStore, () =>
  AppState.currentState === "background" ? "background" : "foreground",
  new MobileDevice(createLocalQueue(), new PushRegistration()));

const tabs = [
  { name: "index", title: "Hôm nay", Icon: CalendarDays },
  { name: "meals", title: "Bữa ăn", Icon: Utensils },
  { name: "training", title: "Tập luyện", Icon: Dumbbell },
  { name: "account", title: "Tài khoản", Icon: CircleUserRound },
];

export default function RootLayout() {
  const { bottom } = useSafeAreaInsets();
  const [loaded, error] = useFonts({
    BeVietnamPro_400Regular, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, Oswald_600SemiBold,
  });
  if (!loaded && !error) return null;

  return (
    <>
      <StatusBar style="dark" />
      <AuthGate session={session}>
        <DeviceEvents />
        <Tabs screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: color.primary,
          tabBarInactiveTintColor: color.secondary,
          tabBarLabelPosition: "below-icon",
          tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
          tabBarStyle: { height: size.tabBar + bottom, borderTopColor: color.border, backgroundColor: color.surface },
        }}>
          {tabs.map(({ name, title, Icon }) => (
            <Tabs.Screen key={name} name={name} options={{
              title,
              tabBarAccessibilityLabel: title,
              tabBarIcon: ({ color: tint, focused }) => (
                <Icon color={tint} size={size.icon} strokeWidth={focused ? 2.5 : 1.8} />
              ),
            }} />
          ))}
          <Tabs.Screen name="notifications" options={{ title: "Thông báo", href: null }} />
          <Tabs.Screen name="journal" options={{ title: "Nhật ký & thói quen", href: null }} />
          <Tabs.Screen name="progress" options={{ title: "Tiến trình cơ thể", href: null }} />
        </Tabs>
      </AuthGate>
    </>
  );
}
