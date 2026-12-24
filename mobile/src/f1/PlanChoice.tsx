import type { F1PlanMode, F1StageDesignState } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { Section } from "../selfAssessment/Fields";
import { Lines } from "../selfAssessment/PlanSections";
import { type, useTheme } from "../theme";
import { Text } from "../ui/Text";
import { RadioMark } from "./RadioMark";

const modes: readonly { mode: F1PlanMode; title: string; fit: string; points: string[] }[] = [
  { mode: "system", title: "Hệ thống đề xuất", fit: "Hợp với đa số khách.",
    points: ["Theo khung NASM, từ khảo sát, đánh giá thể chất và phân tích tự động", "Có sẵn số dự kiến cuối mỗi giai đoạn"] },
  { mode: "trainer", title: "HLV tự thiết kế", fit: "Hợp với khách thích nghi nhanh hoặc có nhu cầu riêng.",
    points: ["Tự chọn giai đoạn, số tuần và lịch tập", "Hệ thống vẫn tính số dự kiến, HLV chỉnh được"] },
];

export function PlanChoice({ customer: { name, code }, value, disabled, choose }: {
  customer: F1StageDesignState["customer"]; value: F1PlanMode; disabled: boolean; choose: (mode: F1PlanMode) => void;
}) {
  const c = useTheme();
  return (
    <Section title="Dựng giai đoạn theo cách nào?" hint={name + ", " + code}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Cách dựng giai đoạn" style={{ gap: 12 }}>
        {modes.map(({ mode, title, fit, points }) => (
          <Pressable key={mode} accessibilityRole="radio" accessibilityLabel={title} accessibilityHint={[fit, ...points].join(" ")} disabled={disabled}
            accessibilityState={{ checked: value === mode, disabled }} onPress={() => choose(mode)}
            style={({ pressed }) => [styles.card, { borderColor: value === mode ? c.primary : c.strongBorder }, pressed && { opacity: 0.7 }]}>
            <View style={styles.head}>
              <Text style={[type.heading, { flex: 1, color: c.text }]}>{title}</Text>
              <RadioMark selected={value === mode} />
            </View>
            <Text style={type.body}>{fit}</Text>
            <Lines items={points} />
          </Pressable>
        ))}
      </View>
    </Section>
  );
}

/** Hỏi lại trước khi đổi cách dựng, vì mỗi khách chỉ đổi được một lần và không quay lại được. */
export function SwitchPlan({ id, state: { customer, mode }, close, switched }: {
  id: string; state: F1StageDesignState; close: () => void; switched: (state: F1StageDesignState, message: string) => void;
}) {
  const { session: { f1Customers } } = useMember();
  const [{ current, from }] = useState({ current: mode!.current, from: mode!.switchFrom! });
  const active = useRef(false);
  const target: F1PlanMode = current === "trainer" ? "system" : "trainer";
  const swap = useMutation({
    networkMode: "always", mutationFn: () => f1Customers.switchPlanMode(id, { mode: target }),
    onSuccess: next => switched(next, "Đã đổi cách dựng, áp dụng từ giai đoạn " + from + "."),
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(swap.error);
  const kept = from > 2 ? "Các giai đoạn trước giữ nguyên." : current === "trainer" ? "Giai đoạn 1 giữ nguyên như bạn đã thiết kế." : "Giai đoạn 1 giữ nguyên.";
  return (
    <ConfirmSheet title={target === "system" ? "Đổi sang hệ thống đề xuất?" : "Đổi sang HLV tự thiết kế?"} strong="Mỗi khách chỉ đổi được một lần."
      text={"Từ giai đoạn " + from + " trở đi, " + (target === "system" ? "hệ thống sẽ dựng" : "bạn tự thiết kế") + " giai đoạn cho " + customer.name + ". " + kept}
      confirm="Đổi cách dựng" cancel="Giữ nguyên" busy={swap.isPending} error={swap.error ? userMessage(swap.error) : undefined} close={close} onConfirm={() => {
        if (active.current) return;
        active.current = true;
        swap.mutate();
      }} />
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 2, borderRadius: 20, padding: 16, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
});
