import type { CoachContract, ContractStatus } from "@htcoaching/contracts";
import Check from "lucide-react-native/icons/check";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { type, useTheme } from "../../theme";
import { Avatar } from "../../ui/Avatar";
import { Text } from "../../ui/Text";
import { WorkoutTag } from "../../workouts/WorkoutTag";
import { packageLabel } from "../packageLabels";

const tags: Record<ContractStatus, Pick<Parameters<typeof WorkoutTag>[0], "label" | "tone">> = {
  draft: { label: "Bản nháp", tone: "draft" }, sent: { label: "Chờ ký", tone: "assigned" }, viewed: { label: "Chờ ký", tone: "assigned" },
  signing: { label: "Đang hoàn tất", tone: "fail" }, signed: { label: "Đã ký", tone: "pass" },
  expired: { label: "Hết hạn", tone: "draft" }, cancelled: { label: "Đã hủy", tone: "draft" },
};

export function ContractHero({ contract: { client, terms, status } }: { contract: CoachContract }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const name = client.name || "Khách chưa có tên";
  return (
    <View style={[styles.top, width / fontScale < 320 && { flexDirection: "column", alignItems: "flex-start" }]}>
      <Avatar name={client.name || "Khách"} size={72} />
      <View style={styles.name}>
        <Text accessibilityRole="header" style={type.title}>{name}</Text>
        <Text style={[type.body, { color: c.secondary }]}>
          {packageLabel(terms.packageName) + (status !== "draft" && terms.sessions ? ", " + terms.sessions + " buổi" : "")}
        </Text>
      </View>
      <WorkoutTag {...tags[status]} />
    </View>
  );
}

/** Vòng tròn cho biết một phần đã xong hay chưa. */
export function Tick({ done, size = 28 }: { done: boolean; size?: number }) {
  const c = useTheme();
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" },
      done ? { backgroundColor: c.successBg } : { borderWidth: 2, borderColor: c.strongBorder }]}>
      {done && <Check size={size * 0.58} color={c.success} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14 },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 120, gap: 4 },
});
