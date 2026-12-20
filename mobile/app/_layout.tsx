import { BeVietnamPro_400Regular } from "@expo-google-fonts/be-vietnam-pro/400Regular";
import { BeVietnamPro_600SemiBold } from "@expo-google-fonts/be-vietnam-pro/600SemiBold";
import { BeVietnamPro_700Bold } from "@expo-google-fonts/be-vietnam-pro/700Bold";
import { Oswald_600SemiBold } from "@expo-google-fonts/oswald/600SemiBold";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import CheckCircle from "lucide-react-native/icons/circle-check";
import History from "lucide-react-native/icons/history";
import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Users from "lucide-react-native/icons/users";
import Utensils from "lucide-react-native/icons/utensils";
import { AppState } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createClient } from "../src/api/client";
import { AuthGate, useMember } from "../src/auth/AuthGate";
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

const customerTabs = [
  { name: "index", title: "Hôm nay", Icon: CalendarDays },
  { name: "meals", title: "Bữa ăn", Icon: Utensils },
  { name: "training", title: "Tập luyện", Icon: Dumbbell },
];
const coachTabs = [
  { name: "coach", title: "Check-in", Icon: CheckCircle },
  { name: "coach-history", title: "Lịch sử", Icon: History },
];
const account = { name: "account", title: "Tài khoản", Icon: CircleUserRound };

function tab({ name, title, Icon, short }: typeof account & { short?: string }) {
  return (
    <Tabs.Screen key={name} name={name} options={{
      title,
      tabBarLabel: short ?? title,
      tabBarAccessibilityLabel: title,
      tabBarIcon: ({ color: tint, focused }) => (
        <Icon color={tint} size={size.icon} strokeWidth={focused ? 2.5 : 1.8} />
      ),
    }} />
  );
}

function MemberTabs() {
  const { mode, checkinEnabled, clientsEnabled, mealFeedEnabled, mealScanEnabled, assistantEnabled } = useMember();
  const { bottom } = useSafeAreaInsets();
  const customer = mode === "customer";
  const fullCoachBar = clientsEnabled && checkinEnabled && mealFeedEnabled;
  const coachHome = checkinEnabled ? "coach" : mealFeedEnabled ? "coach-meals" : "coach-clients";
  return (
    <>
      {customer && <DeviceEvents />}
      <Tabs backBehavior="history" screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.primary,
        tabBarInactiveTintColor: color.secondary,
        tabBarLabelPosition: "below-icon",
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
        tabBarStyle: { height: size.tabBar + bottom, borderTopColor: color.border, backgroundColor: color.surface },
      }}>
        <Tabs.Protected guard={customer} redirectTo={coachHome}>
          {customerTabs.map(tab)}
          <Tabs.Screen name="notifications" options={{ title: "Thông báo", href: null }} />
          <Tabs.Screen name="journal" options={{ title: "Nhật ký & thói quen", href: null }} />
          <Tabs.Screen name="workout-plans" options={{ title: "Giáo án", href: null }} />
          <Tabs.Screen name="workout-plan" options={{ title: "Chi tiết giáo án", href: null }} />
          <Tabs.Screen name="training-schedule" options={{ title: "Lịch tập", href: null }} />
          <Tabs.Screen name="meal-plans" options={{ title: "Thực đơn", href: null }} />
          <Tabs.Screen name="saved-plan" options={{ title: "Thực đơn đã lưu", href: null }} />
          <Tabs.Screen name="meal-builder" options={{ title: "Tạo thực đơn", href: null }} />
          <Tabs.Screen name="tdee" options={{ title: "Nhu cầu năng lượng", href: null }} />
          <Tabs.Screen name="progress" options={{ title: "Tiến trình cơ thể", href: null }} />
        </Tabs.Protected>
        <Tabs.Protected guard={customer && assistantEnabled}>
          <Tabs.Screen name="assistant" options={{ title: "HT Assistant", href: null, tabBarHideOnKeyboard: true }} />
        </Tabs.Protected>
        <Tabs.Protected guard={customer && mealScanEnabled}>
          <Tabs.Screen name="meal-scan" options={{ title: "Quét món ăn", href: null }} />
        </Tabs.Protected>
        <Tabs.Protected guard={checkinEnabled}>{coachTabs.map(tab)}</Tabs.Protected>
        <Tabs.Protected guard={clientsEnabled}>
          {tab({ name: "coach-clients", title: "Khách của tôi", short: fullCoachBar ? "Khách" : undefined, Icon: Users })}
        </Tabs.Protected>
        <Tabs.Protected guard={mealFeedEnabled}>
          {tab({ name: "coach-meals", title: "Bữa ăn khách", short: fullCoachBar ? "Bữa ăn" : undefined, Icon: Utensils })}
        </Tabs.Protected>
        {tab(account)}
        <Tabs.Screen name="exercises" options={{ title: "Hệ thống bài tập", href: null }} />
        <Tabs.Screen name="exercise" options={{ title: "Hướng dẫn bài tập", href: null }} />
        <Tabs.Screen name="workout-planner" options={{ title: "Tạo lịch tập PDF", href: null }} />
        <Tabs.Screen name="recipes" options={{ title: "Công thức nấu ăn", href: null }} />
        <Tabs.Screen name="recipe" options={{ title: "Cách chế biến", href: null }} />
      </Tabs>
    </>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BeVietnamPro_400Regular, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, Oswald_600SemiBold,
  });
  if (!loaded && !error) return null;

  return (
    <>
      <StatusBar style="dark" />
      <AuthGate session={session}>
        <MemberTabs />
      </AuthGate>
    </>
  );
}
