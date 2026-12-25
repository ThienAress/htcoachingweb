import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { goals } from "../journal/wellness";
import { numberLabel } from "../progress/chart";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { LoadFailure } from "../ui/LoadFailure";
import { Text } from "../ui/Text";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { KeptForm, useKeptForm } from "./formWork";
import { lostAccess } from "./mealAccess";
import { TargetSheet } from "./TargetSheet";

const ignore = () => undefined;

/** Mục tiêu mỗi ngày của khách, để HLV nhìn vào khi soạn hoặc chấm giáo án như trên web. */
export function PlanTarget({ client, disabled, card }: { client: SelectedClient; disabled: boolean; card?: boolean }) {
  const { session: { coachGoals } } = useMember();
  const c = useTheme();
  const form = useKeptForm("target");
  const [message, setMessage] = useState<string>();
  const query = useClientRead([client.id, "target"], () => coachGoals.target(client.id));
  const { data: target, isSuccess, isFetching, refetch } = query;
  // Khách đã chuyển HLV thì giáo án vẫn xem được, chỉ không còn mục tiêu.
  if (lostAccess(query.error)) return null;
  return (
    <View style={[styles.box, { backgroundColor: card ? c.surface : c.muted }]}>
      <View style={styles.title}>
        <Text style={[type.label, { flex: 1, color: c.text }]} accessibilityRole="header">Mục tiêu mỗi ngày</Text>
        {isSuccess && (
          <Action small tone="link" label={target ? "Sửa" : "Đặt"} disabled={disabled}
            accessibilityLabel={(target ? "Sửa" : "Đặt") + " mục tiêu mỗi ngày của " + client.name}
            onPress={() => { setMessage(undefined); form.open({ client }); }} />
        )}
      </View>
      {target ? (
        <View style={styles.goals}>
          {goals.map(({ key, title, unit, scale }) => (
            <View key={key} style={styles.goal} accessible>
              <Text style={type.small}>{title}</Text>
              <Text style={[type.label, { color: c.text }]}>{numberLabel(target.targets[key] / scale) + " " + unit}</Text>
            </View>
          ))}
        </View>
      ) : query.error ? (
        <LoadFailure part error={query.error} title="Chưa tải được mục tiêu của khách" spoken="Tải lại mục tiêu của khách" busy={isFetching}
          retry={() => { void refetch(); }} />
      ) : (
        <Text style={type.small}>
          {isSuccess ? "Khách chưa có mục tiêu giấc ngủ, nước uống và số bước." : "Đang tải mục tiêu…"}
        </Text>
      )}
      {!!message && <Notice success>{message}</Notice>}
      {form.opened?.client.id === client.id && (
        <KeptForm name="target">
          <TargetSheet client={client} onEdit={ignore} close={saved => {
            form.close();
            setMessage(saved);
            if (saved) void refetch();
          }} />
        </KeptForm>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 10, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, borderRadius: 20 },
  title: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 },
  goals: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 10 },
  goal: { flexGrow: 1, flexBasis: 84, gap: 2 },
});
