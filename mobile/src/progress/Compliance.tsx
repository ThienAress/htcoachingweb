import type { Progress } from "@htcoaching/contracts";
import { Text, View } from "react-native";
import { type } from "../theme";
import { layout } from "../ui/QueryContent";
import { Meter } from "../ui/Tracking";

export function Compliance({ data }: { data: Progress }) {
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
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Mức độ thực hiện</Text>
      {rows.map(({ label, value: { percent, numerator, denominator } }) => (
        <View key={label} style={layout.stack}>
          <View style={layout.row}>
            <Text style={type.label}>{label}</Text>
            <Text style={type.small}>{percent === null ? "Chưa có dữ liệu" : `${percent}% · ${numerator}/${denominator}`}</Text>
          </View>
          <Meter label={label} percent={percent} />
        </View>
      ))}
      <Text style={type.small}>{self
        ? "Tỷ lệ tính trên bữa ăn và thói quen bạn đã ghi nhận."
        : "Tỷ lệ chỉ tính lịch, kế hoạch và thói quen áp dụng trong kỳ."}</Text>
    </View>
  );
}
