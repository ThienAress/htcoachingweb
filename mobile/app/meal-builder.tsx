import { isMealPlanPreferenceConfirmed, type MealSettings, type MealTotals } from "@htcoaching/contracts";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { Choice } from "../src/meals/fields";
import { ManualMenu } from "../src/nutrition/ManualMenu";
import { Preferences, PreferenceSummary } from "../src/nutrition/Preferences";
import { SuggestedMenu } from "../src/nutrition/SuggestedMenu";
import { targetKey } from "../src/nutrition/targets";
import { type } from "../src/theme";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Action, Notice, Page } from "../src/ui/controls";
import { layout } from "../src/ui/QueryContent";
import { TrackingHeader } from "../src/ui/Tracking";
import { useOffline } from "../src/ui/useOffline";

function Builder({ settings, offline }: { settings: MealSettings; offline: boolean }) {
  const { profile } = useMember();
  const { preferences, canSave, usage } = settings;
  const { reviewedAt } = preferences;
  const [editing, setEditing] = useState(false);
  const [manual, setManual] = useState(usage.remaining === 0);
  const [locked, setLocked] = useState(false);
  const cached = useQuery<MealTotals>({ queryKey: targetKey(profile.id), queryFn: skipToken });
  const props = { offline, canSave, locked, onLock: setLocked };
  return (
    <>
      {editing || !reviewedAt ? (
        <Preferences initial={preferences} disabled={offline} onClose={() => setEditing(false)} />
      ) : (
        <View style={layout.card}>
          <PreferenceSummary value={preferences} />
          <Action label="Sửa điều kiện ăn" disabled={locked || offline} onPress={() => setEditing(true)} />
        </View>
      )}
      {reviewedAt && isMealPlanPreferenceConfirmed(preferences) ? (
        <View style={[layout.stack, editing && { display: "none" }]}>
          <View style={layout.row}>
            <Choice label="Gợi ý theo mục tiêu" selected={!manual} disabled={locked} onPress={() => setManual(false)} />
            <Choice label="Tự chọn món" selected={manual} disabled={locked} onPress={() => setManual(true)} />
          </View>
          <View style={[layout.stack, manual && { display: "none" }]}>
            <SuggestedMenu {...props} key={cached.dataUpdatedAt} initial={cached.data}
              remaining={usage.remaining} reviewedAt={reviewedAt} />
          </View>
          <View style={[layout.stack, !manual && { display: "none" }]}>
            <ManualMenu {...props} reviewedAt={reviewedAt} />
          </View>
        </View>
      ) : (
        <Text style={type.small}>Xác nhận tình trạng dị ứng để bắt đầu tạo thực đơn.</Text>
      )}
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
  return (
    <Page tab refreshing={settings.isRefetching} onRefresh={() => settings.refetch()}>
      <TrackingHeader title="Tạo thực đơn" />
      <ReadStatus query={settings} loading="Đang tải điều kiện ăn…" />
      {offline && <Notice>Cần kết nối mạng để cập nhật điều kiện, tạo hoặc lưu thực đơn.</Notice>}
      {current && <Builder key={profile.id + current.preferences.reviewedAt} settings={current}
        offline={offline || settings.isError || settings.isFetching} />}
    </Page>
  );
}
