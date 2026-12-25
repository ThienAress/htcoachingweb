import type { CoachOnlineWorkout } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import Trash from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { IconButton, ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { TimeWarning } from "../workouts/TimeWarning";
import { WorkoutTag } from "../workouts/WorkoutTag";
import type { SelectedClient } from "./ClientProfile";
import { ConfirmSheet } from "./ConfirmSheet";
import { KeptForm, useKeptForm } from "./formWork";
import { lostAccess } from "./mealAccess";
import { OnlineExerciseEditor } from "./OnlineExerciseEditor";
import { newExercise, type OnlineExercise } from "./onlineWork";

type Result = CoachOnlineWorkout["exercises"][number];
type Day = { client: SelectedClient; dateKey: string; lost: () => void };
const details = ({ sets, reps, rest }: OnlineExercise) =>
  [sets + " sets", reps && reps + " reps", rest && "nghỉ " + rest].filter(Boolean).join(", ");

/** Đường dẫn video của khách chỉ dùng được vài phút, nên lấy lại ngay trước khi mở. */
function ClientVideo({ client, dateKey, lost, item }: Day & { item: Result }) {
  const { session: { coachOnline } } = useMember();
  const c = useTheme();
  const offline = useOffline();
  const open = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      const day = await coachOnline.read(client.id, dateKey);
      const url = day?.exercises.find(({ id }) => id === item.id)?.feedbackVideoUrl;
      if (!url) throw new ApiError("Khách đã gỡ video này.", 410);
      await Linking.openURL(url);
    },
    onError: error => { if (lostAccess(error)) lost(); },
  });
  return (
    <View style={{ gap: 8 }}>
      {open.error && <Notice>{userMessage(open.error, "Không mở được video. Vui lòng thử lại.")}</Notice>}
      <Action small label="Xem video khách quay" accessibilityLabel={"Xem video khách quay bài " + item.name} busy={open.isPending}
        disabled={offline} icon={<Play size={18} color={offline ? c.secondary : c.text} />}
        style={{ alignSelf: "flex-start", backgroundColor: c.surface }} onPress={() => open.mutate()} />
    </View>
  );
}

type Props = Day & {
  exercises: OnlineExercise[]; saved: CoachOnlineWorkout | null; disabled: boolean; change: (exercises: OnlineExercise[]) => void;
};

/** Danh sách bài của buổi, kèm kết quả khách đã gửi cho từng bài. */
export function OnlineExercises({ exercises, saved, disabled, change, ...day }: Props) {
  const c = useTheme();
  const form = useKeptForm("onlineExercise");
  const editing = form.opened?.exercise;
  const edit = (exercise: OnlineExercise) => form.open({ client: day.client, day: day.dateKey, exercise });
  const [removing, setRemoving] = useState<OnlineExercise>();
  const results = new Map(saved?.exercises.map(item => [item.id, item]));
  const names = exercises.map(({ name }) => name.toLowerCase());
  const repeated = exercises.find(({ name }, index) => names.indexOf(name.toLowerCase()) !== index);
  const added = !exercises.some(({ key }) => key === editing?.key);
  function store(next: OnlineExercise) {
    change(added ? [...exercises, next] : exercises.map(item => item.key === next.key ? next : item));
    form.close();
  }
  return (
    <View style={{ gap: 4 }}>
      <Text style={type.heading} accessibilityRole="header">
        {exercises.length ? "Danh sách bài tập, " + exercises.length + " bài" : "Danh sách bài tập"}
      </Text>
      {exercises.map((item, index) => {
        const result = item.id ? results.get(item.id) : undefined;
        // Khách đã tập hoặc đã phản hồi thì máy chủ không cho bỏ bài, nên không hiện nút xóa.
        const used = !!result && (result.completed || !!result.feedback || !!result.feedbackVideoUrl);
        return (
          <View key={item.key} style={index > 0 && { borderTopWidth: 1, borderColor: c.border }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <ListRow flat title={item.name} hint={details(item)} label={"Sửa " + item.name} disabled={disabled} trailing={<></>}
                  onPress={() => edit(item)} />
              </View>
              {used ? <WorkoutTag inline label={result.completed ? "Đã tập" : "Chưa tập"} tone={result.completed ? "pass" : "assigned"} /> : (
                <IconButton soft label={"Xóa " + item.name} disabled={disabled} onPress={() => setRemoving(item)}>
                  <Trash size={20} color={c.text} />
                </IconButton>
              )}
            </View>
            {used && (!!result.feedback || !!result.feedbackVideoUrl) && (
              <View style={[styles.result, { backgroundColor: c.muted }]}>
                {!!result.feedback && (
                  <View>
                    <Text style={type.small}>Cảm nhận của khách</Text>
                    <Text style={[type.body, { color: c.text }]}>{result.feedback}</Text>
                  </View>
                )}
                {!!result.feedbackVideoUrl && <ClientVideo {...day} item={result} />}
              </View>
            )}
          </View>
        );
      })}
      {repeated && <TimeWarning>{"Bài " + repeated.name + " đang có hai lần trong danh sách."}</TimeWarning>}
      {exercises.length < 50 && (
        <Action label="Thêm bài" disabled={disabled} style={{ marginTop: 8 }} icon={<Plus size={18} color={disabled ? c.secondary : c.text} />}
          onPress={() => edit(newExercise())} />
      )}
      {editing && (
        <KeptForm name="onlineExercise">
          <OnlineExerciseEditor key={editing.key} initial={editing} added={added} onSave={store} onClose={form.close} />
        </KeptForm>
      )}
      {removing && (
        <ConfirmSheet title={"Xóa " + removing.name + " khỏi buổi tập?"} confirm="Xóa bài" cancel="Giữ lại" danger
          close={() => setRemoving(undefined)} onConfirm={() => {
            change(exercises.filter(item => item.key !== removing.key));
            setRemoving(undefined);
          }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  result: { gap: 12, padding: 14, borderRadius: 14, marginBottom: 14 },
});
