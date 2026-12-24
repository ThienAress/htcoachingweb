import { isMealPlanPreferenceConfirmed, type MealSettings, type MealTotals, type SavedPlan } from "@htcoaching/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { ManualMenu } from "../src/nutrition/ManualMenu";
import { Preferences, PreferenceSummary } from "../src/nutrition/Preferences";
import { SuggestedMenu } from "../src/nutrition/SuggestedMenu";
import { targetKey } from "../src/nutrition/targets";
import { type, useTheme } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page } from "../src/ui/controls";
import { Segments } from "../src/ui/Inputs";
import { Header, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { useOffline } from "../src/ui/useOffline";

/** Mục tiêu đã lưu cùng thực đơn. Bản tự chọn món không có mục tiêu thì dùng kết quả TDEE như khi soạn mới. */
function savedTarget(plan?: SavedPlan): MealTotals | undefined {
  const { calories, protein, carb, fat } = plan?.target ?? {};
  return calories && protein != null && carb != null && fat != null ? { calories, protein, carb, fat } : undefined;
}

function Builder({ settings, offline, status, replacing }: {
  settings: MealSettings; offline: boolean; status: ReactNode; replacing?: SavedPlan;
}) {
  const { profile } = useMember();
  const c = useTheme();
  const { preferences, canSave, usage } = settings;
  const { reviewedAt } = preferences;
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState(!!replacing || usage.remaining === 0);
  const [locked, setLocked] = useState(false);
  const cached = useQuery<MealTotals>({ queryKey: targetKey(profile.id), queryFn: skipToken });
  const goal = savedTarget(replacing) ?? cached.data;
  const props = { offline, canSave, locked, onLock: setLocked, replacing };
  const asking = editing || !reviewedAt;
  const ready = isMealPlanPreferenceConfirmed(preferences);
  return (
    <>
      <Header title={asking ? "Điều kiện ăn" : replacing ? "Chỉnh sửa thực đơn" : "Soạn thực đơn"} onBack={editing ? () => setEditing(false) : undefined} />
      {asking && <Text style={[type.body, styles.intro, { color: c.secondary }]}>Hỏi một lần, dùng chung với web.</Text>}
      {!asking && replacing && (
        <Text style={[type.body, styles.intro, { color: c.secondary }]}>Đang sửa “{replacing.title}”. Muốn thay hết món thì chọn Gợi ý.</Text>
      )}
      {status}
      {!asking && ready && (
        <View style={styles.modes}>
          <Segments label="Cách soạn" disabled={locked} value={manual ? "manual" : "auto"}
            options={[["auto", "Gợi ý", "Gợi ý theo mục tiêu"], ["manual", "Tự chọn món"]]}
            onChange={mode => setManual(mode === "manual")} />
        </View>
      )}
      <Sheet one flat>
        {asking && <Preferences initial={preferences} disabled={offline} onClose={() => setEditing(false)} />}
        {!!reviewedAt && ready && (
          <View style={editing && { display: "none" }}>
            <View style={[styles.stack, manual && { display: "none" }]}>
              <SuggestedMenu {...props} key={cached.dataUpdatedAt} initial={goal}
                remaining={usage.remaining} reviewedAt={reviewedAt} />
            </View>
            <View style={[styles.stack, !manual && { display: "none" }]}>
              <ManualMenu {...props} reviewedAt={reviewedAt} target={goal} />
            </View>
          </View>
        )}
        {!asking && (
          <View style={[styles.summary, ready && { marginTop: 24, paddingTop: 16, borderTopWidth: 1, borderColor: c.border }]}>
            <View style={{ flex: 1, gap: 8 }}>
              <PreferenceSummary value={preferences} />
              {!ready && <Text style={type.body}>Xác nhận tình trạng dị ứng để bắt đầu tạo thực đơn.</Text>}
            </View>
            <Action small label="Sửa" accessibilityLabel="Sửa điều kiện ăn" disabled={locked || offline}
              style={{ alignSelf: "center" }} onPress={() => setEditing(true)} />
          </View>
        )}
      </Sheet>
    </>
  );
}

export default function MealBuilder() {
  const { plan: planId } = useLocalSearchParams<{ plan?: string }>();
  const { profile, session } = useMember();
  const offline = useOffline();
  const settings = useQuery({
    ...sessionRead, queryKey: ["meal-settings", profile.id], queryFn: session.nutrition.settings,
  });
  const saved = useQuery({
    ...sessionRead, queryKey: ["saved-plan", profile.id, planId], queryFn: planId ? () => session.nutrition.plan(planId) : skipToken,
  });
  const plan = planId ? readable(saved) : undefined;
  const current = planId && !plan ? undefined : readable(settings);
  const status = (settings.isPending || settings.error || offline || (planId && !plan)) && (
    <View style={styles.status}>
      {planId && !plan ? <ReadStatus query={saved} loading="Đang tải thực đơn…" />
        : <ReadStatus query={settings} loading="Đang tải điều kiện ăn…" />}
      {offline && <Notice tone="offline">Cần kết nối mạng để cập nhật điều kiện, tạo hoặc lưu thực đơn.</Notice>}
    </View>
  );
  return (
    <Page tab edge refreshing={settings.isRefetching} onRefresh={() => settings.refetch()}>
      {current ? (
        <Builder key={profile.id + current.preferences.reviewedAt + (planId ?? "")} settings={current} status={status} replacing={plan}
          offline={offline || settings.isError || settings.isFetching} />
      ) : <><Header title={planId ? "Chỉnh sửa thực đơn" : "Soạn thực đơn"} />{status}</>}
    </Page>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 18 },
  status: { paddingHorizontal: 20, paddingBottom: 18, gap: 12 },
  modes: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  stack: { gap: 20 },
  summary: { flexDirection: "row", gap: 12 },
});
