import type { Progress } from "@htcoaching/contracts";
import { StyleSheet, View } from "react-native";
import { font, type, useTheme } from "../theme";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { Meter } from "../ui/Tracking";

export function Compliance({ data }: { data: Progress }) {
  const c = useTheme();
  const values = data.compliance;
  const self = data.accessMode === "self_managed";
  const rows = [
    ...("scheduleAttendance" in values ? [
      { label: "Lịch tập với HLV", value: values.scheduleAttendance },
      { label: "Giáo án tập luyện", value: values.workoutCompletion },
      { label: "Huấn luyện hằng ngày", value: values.coachingCompletion },
    ] : []),
    { label: self ? "Bữa ăn đã lưu" : "Bữa ăn theo kế hoạch", value: values.mealCompliance },
    { label: self ? "Thói quen cá nhân" : "Thói quen được giao", value: values.habitCompliance },
  ];
  return (
    <View style={{ gap: 8 }}>
      <Sheet>
        {rows.map(({ label, value: { percent, numerator, denominator } }, index) => (
          <View key={label} style={[styles.row, index > 0 && { borderTopWidth: 1, borderColor: c.border }]}>
            <View style={styles.head}>
              <View style={{ flex: 1 }}>
                <Text style={type.label}>{label}</Text>
                <Text style={type.small}>{percent === null ? "Chưa có dữ liệu" : `${numerator} trên ${denominator} lần`}</Text>
              </View>
              {percent !== null && <Text style={[styles.percent, { color: c.text }]}>{percent}%</Text>}
            </View>
            <Meter label={label} percent={percent} />
          </View>
        ))}
      </Sheet>
      <Text style={type.small}>{self
        ? "Tỷ lệ tính trên bữa ăn và thói quen bạn đã ghi nhận."
        : "Tỷ lệ chỉ tính lịch, kế hoạch và thói quen áp dụng trong kỳ."}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10, paddingVertical: 16, marginHorizontal: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  percent: { fontFamily: font.display, fontSize: 24, lineHeight: 32 },
});
