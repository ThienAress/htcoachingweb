import CheckCircle from "lucide-react-native/icons/circle-check";
import History from "lucide-react-native/icons/history";
import Users from "lucide-react-native/icons/users";
import { StyleSheet, View } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import { font, useTheme } from "../theme";

export const tabLabels = {
  index: "Hôm nay", meals: "Bữa ăn", training: "Tập luyện", account: "Tài khoản",
  coach: "Check-in", "coach-history": "Lịch sử", "coach-clients": "Khách của tôi", "coach-meals": "Bữa ăn khách",
};

export type TabName = keyof typeof tabLabels;

export function isTab(name: string): name is TabName {
  return Object.prototype.hasOwnProperty.call(tabLabels, name);
}

export function parentTab(name: string, customer: boolean) {
  if (isTab(name)) return name;
  if (name === "recipes" || name === "exercises") {
    if (!customer) return "account";
    return name === "recipes" ? "meals" : "training";
  }
  if (name === "meal-plans") return "meals";
  if (name === "progress") return "index";
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(-2).map(word => word[0]).join("").toLocaleUpperCase("vi-VN");
}

export function TabIcon({ name, selected, user }: { name: TabName; selected: boolean; user: string }) {
  const c = useTheme();
  const ink = c.menuIcon;
  const fill = selected ? ink : "none";
  if (name === "account") {
    return (
      <View style={[styles.avatar, { borderColor: selected ? ink : "transparent" }]}>
        <View style={[styles.head, { backgroundColor: ink, borderColor: c.menuSurface }]}>
          <Svg width={30} height={30} viewBox="0 0 30 30" accessible={false}>
            <SvgText x={15} y={19} fontSize={11} fontFamily={font.bold} textAnchor="middle"
              fill={c.menuSurface}>{initials(user)}</SvgText>
          </Svg>
        </View>
      </View>
    );
  }
  if (name === "coach" || name === "coach-history" || name === "coach-clients") {
    const Icon = { coach: CheckCircle, "coach-history": History, "coach-clients": Users }[name];
    if (selected) {
      return (
        <View style={[styles.activeCoach, { backgroundColor: ink }]}>
          <Icon size={21} color={c.menuSurface} strokeWidth={2.4} />
        </View>
      );
    }
    return <Icon size={27} color={ink} strokeWidth={2} />;
  }
  return (
    <Svg width={27} height={27} viewBox="0 0 24 24" stroke={ink} strokeWidth={2}
      fill="none" strokeLinecap="round" strokeLinejoin="round" accessible={false}>
      {name === "index" ? (
        <Path fill={fill} d="M3.5 10.4a2 2 0 0 1 .72-1.54l6.5-5.42a2 2 0 0 1 2.56 0l6.5 5.42a2 2 0 0 1 .72 1.54V19a2 2 0 0 1-2 2h-3.5v-5.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V21H5.5a2 2 0 0 1-2-2z" />
      ) : name === "training" ? (
        <>
          <Rect x={5.2} y={4.5} width={4} height={15} rx={1.6} fill={fill} />
          <Rect x={14.8} y={4.5} width={4} height={15} rx={1.6} fill={fill} />
          <Path strokeWidth={selected ? 2.7 : 2} d="M9.2 12h5.6M2 8.5v7M22 8.5v7M2 12h3.2M18.8 12H22" />
        </>
      ) : (
        <>
          <Path strokeWidth={selected ? 2.7 : 2} d="M4 2.5V8a3 3 0 0 0 6 0V2.5M7 2.5v19" />
          <Path fill={fill} strokeWidth={selected ? 2.7 : 2} d="M19.5 14.5v-12C16.7 3.1 15 5.5 15 9v4a1.5 1.5 0 0 0 1.5 1.5zM19.5 14.5v7" />
        </>
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  activeCoach: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  head: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
});
