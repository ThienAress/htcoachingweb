import { BeVietnamPro_400Regular } from "@expo-google-fonts/be-vietnam-pro/400Regular";
import { BeVietnamPro_600SemiBold } from "@expo-google-fonts/be-vietnam-pro/600SemiBold";
import { BeVietnamPro_700Bold } from "@expo-google-fonts/be-vietnam-pro/700Bold";
import { Oswald_600SemiBold } from "@expo-google-fonts/oswald/600SemiBold";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { BlurTargetView } from "expo-blur";
import { router, useIsFocused } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { createRef, useEffect, useState, type ComponentRef, type ReactNode } from "react";
import { AppState, Platform, View } from "react-native";
import { createClient } from "../src/api/client";
import { AuthGate, useMember } from "../src/auth/AuthGate";
import { Session } from "../src/auth/session";
import { tokenStore } from "../src/auth/tokenStore";
import { useUnreadMeals } from "../src/coach/useUnreadMeals";
import { MobileDevice } from "../src/device";
import { createLocalQueue } from "../src/meals/localQueue";
import { DeviceEvents } from "../src/push/DeviceEvents";
import { PushRegistration } from "../src/push/registerPush";
import { MealLaunchProvider } from "../src/meals/MealLaunch";
import { useTheme } from "../src/theme";
import { GlassMenu, type BlurTargets } from "../src/ui/GlassMenu";
import { MenuVisible, ScreenFocus } from "../src/ui/insets";
import { ScreenGuard } from "../src/ui/ScreenGuard";
import { parentTab, tabLabels, type TabName } from "../src/ui/TabIcons";

// Giữ màn khởi động tới khi có phông chữ, để không lộ màn trắng ở giữa.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const client = createClient({
  baseUrl: Constants.expoConfig?.extra?.apiUrl ?? "",
  version: Constants.expoConfig?.version ?? "0.1.0",
  platform: Platform.OS,
  development: __DEV__,
});
const session = new Session(client, tokenStore, () =>
  AppState.currentState === "background" ? "background" : "foreground",
  new MobileDevice(createLocalQueue(), new PushRegistration()));

function tab(name: TabName) {
  const title = tabLabels[name];
  return <Tabs.Screen key={name} name={name} options={{ title, tabBarAccessibilityLabel: title }} />;
}

const goHome = () => router.replace("/");

function FocusedScreen({ children, menu }: { children: ReactNode; menu: boolean }) {
  return (
    <ScreenFocus.Provider value={useIsFocused()}>
      <ScreenGuard leave={menu ? undefined : goHome}>{children}</ScreenGuard>
    </ScreenFocus.Provider>
  );
}

function MemberTabs() {
  const { mode, checkinEnabled, clientsEnabled, f1Enabled, mealFeedEnabled, mealScanEnabled, assistantEnabled } = useMember();
  const [targets] = useState<BlurTargets>(() => Object.fromEntries(
    [...Object.keys(tabLabels), "recipes", "exercises", "meal-plans", "progress"].map(name => [name, createRef<ComponentRef<typeof View>>()]),
  ));
  const [covered, setCovered] = useState(false);
  const unread = { "coach-meals": useUnreadMeals() > 0 };
  const c = useTheme();
  const customer = mode === "customer";
  const coachHome = checkinEnabled ? "coach" : mealFeedEnabled ? "coach-meals" : "coach-clients";
  return (
    <MealLaunchProvider>
      {customer && <DeviceEvents />}
      <Tabs backBehavior="history" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
        screenLayout={({ route, children }) => {
          const menu = !!parentTab(route.name, customer);
          return (
            <MenuVisible.Provider value={menu}>
              <BlurTargetView ref={targets[route.name]} style={{ flex: 1 }}>
                <View style={{ flex: 1 }} aria-hidden={covered}><FocusedScreen menu={menu}>{children}</FocusedScreen></View>
              </BlurTargetView>
            </MenuVisible.Provider>
          );
        }}
        tabBar={props => <GlassMenu {...props} targets={targets} onCover={setCovered} unread={unread} />}>
        <Tabs.Protected guard={customer} redirectTo={coachHome}>
          {tab("index")}
          {tab("meals")}
          {tab("training")}
          <Tabs.Screen name="notifications" options={{ title: "Thông báo", href: null }} />
          <Tabs.Screen name="journal" options={{ title: "Nhật ký & thói quen", href: null }} />
          <Tabs.Screen name="contracts" options={{ title: "Hợp đồng", href: null }} />
          <Tabs.Screen name="workout-plans" options={{ title: "Giáo án", href: null }} />
          <Tabs.Screen name="workout-plan" options={{ title: "Chi tiết giáo án", href: null }} />
          <Tabs.Screen name="online-workouts" options={{ title: "Bài tập trực tuyến", href: null }} />
          <Tabs.Screen name="online-workout" options={{ title: "Bài tập trong ngày", href: null }} />
          <Tabs.Screen name="self-assessment" options={{ title: "Đánh giá bản thân", href: null }} />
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
        <Tabs.Protected guard={checkinEnabled}>{tab("coach")}{tab("coach-history")}</Tabs.Protected>
        <Tabs.Protected guard={clientsEnabled}>
          {tab("coach-clients")}
          <Tabs.Screen name="practice-center" options={{ title: "Trung tâm thực hành", href: null }} />
        </Tabs.Protected>
        <Tabs.Protected guard={f1Enabled}>
          <Tabs.Screen name="f1-customers" options={{ title: "Khách F1", href: null }} />
        </Tabs.Protected>
        <Tabs.Protected guard={mealFeedEnabled}>
          {tab("coach-meals")}
        </Tabs.Protected>
        {tab("account")}
        <Tabs.Screen name="exercises" options={{ title: "Hệ thống bài tập", href: null }} />
        <Tabs.Screen name="exercise" options={{ title: "Hướng dẫn bài tập", href: null }} />
        <Tabs.Screen name="workout-planner" options={{ title: "Tạo lịch tập PDF", href: null }} />
        <Tabs.Screen name="recipes" options={{ title: "Công thức nấu ăn", href: null }} />
        <Tabs.Screen name="recipe" options={{ title: "Cách chế biến", href: null }} />
        <Tabs.Screen name="+not-found" options={{ title: "Không tìm thấy trang", href: null }} />
      </Tabs>
    </MealLaunchProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BeVietnamPro_400Regular, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, Oswald_600SemiBold,
  });
  const ready = loaded || !!error;
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  if (!ready) return null;

  return (
    <>
      <StatusBar style="auto" />
      <ScreenGuard>
        <AuthGate session={session}>
          <MemberTabs />
        </AuthGate>
      </ScreenGuard>
    </>
  );
}
