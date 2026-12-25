import { useIsMutating } from "@tanstack/react-query";
import CameraIcon from "lucide-react-native/icons/video";
import ImageIcon from "lucide-react-native/icons/image";
import { useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import type { WorkoutVideo } from "../api/onlineWorkouts";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { removeTemporary } from "../meals/pickPhoto";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { isDone, useDayWrite, videoKey, type OnlineDay, type OnlineExercise } from "./onlineDay";
import { pickVideo } from "./pickVideo";
import { VideoLink } from "./VideoLink";

type Source = Parameters<typeof pickVideo>[0];

/** Quay, xem lại, thay hoặc gỡ video tập của một bài. Có video là bài được tính đã tập. */
export function ExerciseVideo({ day, item, onStart }: { day: OnlineDay; item: OnlineExercise; onStart: () => void }) {
  const { dateKey } = day;
  const { session: { onlineWorkouts } } = useMember();
  const c = useTheme();
  const offline = useOffline();
  const picking = useRef(false);
  const [source, setSource] = useState<Source>();
  const [problem, setProblem] = useState<string>();
  const [replacing, setReplacing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const own = [...videoKey(dateKey), item.id];
  // Mở ngày khác rồi quay lại vẫn thấy video đang gửi.
  const sending = useIsMutating({ mutationKey: own }) > 0;
  const waiting = useIsMutating({ mutationKey: videoKey(dateKey) }) > 0;
  const upload = useDayWrite<WorkoutVideo>(day, async video => {
    const saved = await onlineWorkouts.saveVideo(dateKey, item.id, video);
    removeTemporary(video.uri);
    return saved;
  }, own);
  const remove = useDayWrite(day, () => onlineWorkouts.removeVideo(dateKey, item.id));
  const done = isDone(item);
  const blocked = offline || waiting || !!source || remove.isPending;

  function send(video: WorkoutVideo) {
    onStart();
    upload.mutate(video, { onSuccess: () => setReplacing(false) });
  }
  async function choose(from: Source) {
    if (picking.current || blocked) return;
    picking.current = true;
    setSource(from);
    setProblem(undefined);
    try {
      const video = await pickVideo(from);
      if (!video) return;
      if (upload.error) removeTemporary(upload.variables.uri);
      send(video);
    } catch (reason) {
      setProblem(userMessage(reason, "Không đọc được video. Hãy chọn video khác."));
    } finally {
      picking.current = false;
      setSource(undefined);
    }
  }
  async function find() {
    const latest = await onlineWorkouts.read(dateKey);
    const url = latest?.exercises.find(({ id }) => id === item.id)?.feedbackVideoUrl;
    if (!url) throw new ApiError("Video này không còn nữa. Kéo xuống để tải lại buổi tập.", 410);
    return url;
  }

  if (sending) return (
    <View style={[styles.sending, { backgroundColor: c.muted }]}>
      <ActivityIndicator color={c.primary} />
      <Text accessibilityLiveRegion="polite" style={[type.body, { flex: 1, color: c.text }]}>
        Đang gửi video cho HLV. Bạn giữ app mở tới khi gửi xong nhé.
      </Text>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View>
        <Text style={type.label}>{done ? "Video của bạn" : "Quay video bài này"}</Text>
        <Text style={type.small}>
          {done && !replacing ? "HLV đã nhận được và sẽ xem kỹ thuật của bạn." : "Quay từ 15 đến 20 giây, thấy rõ cả người để HLV xem kỹ thuật."}
        </Text>
      </View>
      {offline && <Notice tone="offline">Đang mất mạng. Có mạng lại thì gửi được video.</Notice>}
      {!!problem && <Notice>{problem}</Notice>}
      {upload.error && !source && (
        <>
          <Notice>{userMessage(upload.error, "Chưa gửi được video. Vui lòng thử lại.")}</Notice>
          <Action label="Gửi lại video vừa rồi" tone="primary" disabled={blocked} onPress={() => send(upload.variables)} />
        </>
      )}
      {remove.error && <Notice>{userMessage(remove.error)}</Notice>}
      {done && !replacing ? (
        <>
          {!!item.feedbackVideoUrl && <VideoLink label="Xem video của bạn" spoken={"Xem video của bạn, bài " + item.name} find={find} />}
          <View style={styles.links}>
            <Action small label="Thay video" accessibilityLabel={"Thay video bài " + item.name} disabled={blocked} onPress={() => setReplacing(true)} />
            <Action small tone="danger" label="Gỡ video" accessibilityLabel={"Gỡ video bài " + item.name} disabled={blocked}
              onPress={() => { remove.reset(); setRemoving(true); }} />
          </View>
        </>
      ) : (
        <>
          <Action label="Quay video" accessibilityLabel={"Quay video bài " + item.name} tone={upload.error ? "secondary" : "primary"}
            busy={source === "camera"} disabled={blocked}
            icon={<CameraIcon size={20} color={blocked ? c.secondary : upload.error ? c.text : c.onPrimary} />} onPress={() => { void choose("camera"); }} />
          <Action label="Chọn video có sẵn" accessibilityLabel={"Chọn video có sẵn cho bài " + item.name} busy={source === "library"} disabled={blocked}
            icon={<ImageIcon size={20} color={blocked ? c.secondary : c.text} />} onPress={() => { void choose("library"); }} />
          {replacing && <Action label="Giữ video cũ" tone="link" style={{ alignSelf: "center" }} onPress={() => setReplacing(false)} />}
        </>
      )}
      {removing && (
        <ConfirmSheet title={"Gỡ video bài " + item.name + "?"} confirm="Gỡ video" cancel="Giữ lại" danger busy={remove.isPending} disabled={offline}
          text="HLV sẽ không xem được video này nữa và bài trở về chưa tập."
          close={() => setRemoving(false)} onConfirm={() => remove.mutate(undefined, { onSettled: () => setRemoving(false) })} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sending: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 16 },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
