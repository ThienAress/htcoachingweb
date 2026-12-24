import type { F1Summary } from "@htcoaching/contracts";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { font, type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { amount } from "../ui/Nutrition";
import { Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { phaseNames } from "./reportLabels";

const steps = Object.keys(phaseNames) as (keyof typeof phaseNames)[];

/** Khách đang ở bậc nào trong năm bậc NASM. Lộ trình có thể lặp lại một bậc nên số giai đoạn và số bậc không phải lúc nào cũng trùng. */
export function SummaryHero({ summary: { customer, stages } }: { summary: F1Summary }) {
  const c = useTheme();
  const { profile } = useMember();
  const { order, plan } = stages.at(-1)!;
  const level = plan ? steps.indexOf(plan.phase) + 1 : 0;
  const passed = new Set(stages.slice(0, -1).map(stage => stage.plan?.phase));
  const title = !plan ? order === 1 ? "Chưa có lộ trình" : "Đang ở giai đoạn " + order
    : level === order ? "Đang ở giai đoạn " + order + " trên 5" : "Đang ở giai đoạn " + order + ", bậc " + level + " trên 5";
  return (
    <Sheet ink style={styles.hero}>
      <View style={styles.person}>
        <Avatar onInk name={customer.name} />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[type.title, { color: c.white }]}>{customer.name}</Text>
          <Text style={[type.body, { color: c.silver }]}>{customer.code + ", HLV " + profile.name}</Text>
        </View>
      </View>
      <View accessible accessibilityRole="image" style={styles.stairs}
        accessibilityLabel={level ? "Khách đang ở bậc " + level + " trên 5 bậc tập NASM" : "Khách chưa vào bậc tập nào"}>
        {steps.map((phase, index) => {
          const now = index + 1 === level;
          const done = !now && passed.has(phase);
          return (
            <View key={phase} style={[styles.stair, { minHeight: 34 + index * 16, backgroundColor: now ? c.brand : done ? c.trail : c.stair }]}>
              <Text style={[styles.number, { color: now ? c.ink : done ? c.onTrail : c.onInk }]}>{index + 1}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ gap: 4 }}>
        <Text style={[type.label, { color: c.white }]}>{title}</Text>
        <Text style={[type.body, { color: c.silver }]}>
          {plan ? phaseNames[plan.phase] + ", " + amount(plan.weeks) + "\u00a0tuần" : order === 1 ? "Tạo dự đoán kết quả để mở giai đoạn 1." : "Giai đoạn này chưa có kế hoạch."}
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 20, borderRadius: 24, gap: 16 },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  stairs: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  stair: { flex: 1, borderRadius: 12, alignItems: "center", justifyContent: "flex-end", paddingBottom: 4 },
  number: { fontFamily: font.display, fontSize: 17, lineHeight: 25 },
});
