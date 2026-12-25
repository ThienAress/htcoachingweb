import { BeVietnamPro_400Regular } from "@expo-google-fonts/be-vietnam-pro/400Regular";
import { BeVietnamPro_600SemiBold } from "@expo-google-fonts/be-vietnam-pro/600SemiBold";
import { BeVietnamPro_700Bold } from "@expo-google-fonts/be-vietnam-pro/700Bold";
import { Oswald_600SemiBold } from "@expo-google-fonts/oswald/600SemiBold";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Tabs } from "expo-router";
import { StatusBar } from "expo-status-bar";
import ChefHat from "lucide-react-native/icons/chef-hat";
import CircleUserRound from "lucide-react-native/icons/circle-user-round";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import House from "lucide-react-native/icons/house";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { publicWorkouts } from "../src/staging/exercises";
import { publicRecipes } from "../src/staging/recipes";
import { color, font, size } from "../src/theme";
import { CatalogContext, type CatalogAccess } from "../src/ui/CatalogAccess";
import { Loading } from "../src/ui/controls";

const tabs = [
  { name: "index", title: "Trang chủ", Icon: House },
  { name: "exercises", title: "Bài tập", Icon: Dumbbell },
  { name: "recipes", title: "Công thức", Icon: ChefHat },
  { name: "account", title: "Tài khoản", Icon: CircleUserRound },
];

export default function StagingLayout() {
  const { bottom } = useSafeAreaInsets();
  const [loaded, error] = useFonts({
    BeVietnamPro_400Regular, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, Oswald_600SemiBold,
  });
  const [cache] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, retry: false, networkMode: "always" } },
  }));
  const [access] = useState<CatalogAccess>(() => ({
    mode: "public", cacheKey: "public-staging", workouts: publicWorkouts(cache), nutrition: publicRecipes,
  }));
  if (!loaded && !error) return <Loading label="Đang mở HT Coaching…" />;

  return (
    <QueryClientProvider client={cache}>
      <CatalogContext.Provider value={access}>
        <StatusBar style="dark" />
        <Tabs backBehavior="history" screenOptions={{
          headerShown: false, tabBarActiveTintColor: color.primary, tabBarInactiveTintColor: color.secondary,
          tabBarLabelPosition: "below-icon", tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
          tabBarStyle: { height: size.tabBar + bottom, borderTopColor: color.border, backgroundColor: color.surface },
        }}>
          {tabs.map(({ name, title, Icon }) => (
            <Tabs.Screen key={name} name={name} options={{
              title, tabBarAccessibilityLabel: title,
              tabBarIcon: ({ color: tint }) => <Icon color={tint} size={size.icon} />,
            }} />
          ))}
          <Tabs.Screen name="exercise" options={{ href: null }} />
          <Tabs.Screen name="recipe" options={{ href: null }} />
          <Tabs.Screen name="tdee" options={{ href: null }} />
          <Tabs.Screen name="workout-planner" options={{ href: null }} />
        </Tabs>
      </CatalogContext.Provider>
    </QueryClientProvider>
  );
}
