import { isMealPlanPreferenceConfirmed, type MealSettings, type MealTotals } from "@htcoaching/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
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

function Builder({ settings, offline, status }: { settings: MealSettings; offline: boolean; status: ReactNode }) {
  const { profile } = useMember();
  const c = useTheme();
  const { preferences, canSave, usage } = settings;
  const { reviewedAt } = preferences;
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState(usage.remaining === 0);
  const [locked, setLocked] = useState(false);
  const cached = useQuery<MealTotals>({ queryKey: targetKey(profile.id), queryFn: skipToken });
  const props = { offline, canSave, locked, onLock: setLocked };
  const asking = editing || !reviewedAt;
  const ready = isMealPlanPreferenceConfirmed(preferences);
  return (
    <>
      <Header title={asking ? "Điều kiện ăn" : "Soạn thực đơn"} onBack={editing ? () => setEditing(false) : undefined} />
      {asking && <Text style={[type.body, styles.intro, { color: c.secondary }]}>Hỏi một lần, dùng chung với web.</Text>}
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
              <SuggestedMenu {...props} key={cached.dataUpdatedAt} initial={cached.data}
                remaining={usage.remaining} reviewedAt={reviewedAt} />
            </View>
            <View style={[styles.stack, !manual && { display: "none" }]}>
              <ManualMenu {...props} reviewedAt={reviewedAt} goal={cached.data?.calories} />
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
  const { profile, session } = useMember();
  const offline = useOffline();
  const settings = useQuery({
    ...sessionRead, queryKey: ["meal-settings", profile.id], queryFn: session.nutrition.settings,
  });
  const current = readable(settings);
  const status = (settings.isPending || settings.error || offline) && (
    <View style={styles.status}>
      <ReadStatus query={settings} loading="Đang tải điều kiện ăn…" />
      {offline && <Notice>Cần kết nối mạng để cập nhật điều kiện, tạo hoặc lưu thực đơn.</Notice>}
    </View>
  );
  return (
    <Page tab edge refreshing={settings.isRefetching} onRefresh={() => settings.refetch()}>
      {current ? (
        <Builder key={profile.id + current.preferences.reviewedAt} settings={current} status={status}
          offline={offline || settings.isError || settings.isFetching} />
      ) : <><Header title="Soạn thực đơn" />{status}</>}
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
