import { onlineVideoUrl } from "@htcoaching/contracts";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { ConfirmBox } from "../nutrition/ConfirmBox";
import { size, type } from "../theme";
import { useCatalog } from "../ui/CatalogAccess";
import { Action, Page } from "../ui/controls";
import { Chip, Input } from "../ui/Inputs";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useReducedMotion } from "../ui/useAccessibility";
import { useOffline } from "../ui/useOffline";
import { EntryExercise, ExercisePicker, type PickedExercise } from "../workouts/EntryExercise";
import { muscleLabel } from "../workouts/labels";
import { TimeWarning } from "../workouts/TimeWarning";
import { EntryCounter } from "../workouts/WorkoutEntryEditor";
import { useKept } from "./formWork";
import type { OnlineExercise } from "./onlineWork";

const rests = ["30s", "60s", "90s", "120s"];
const wrongLink = (value: string) => !onlineVideoUrl.safeParse(value).success;

function VideoLink({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  const offline = useOffline();
  const [failed, setFailed] = useState(false);
  const link = value.trim();
  const wrong = wrongLink(link);
  return (
    <View style={{ gap: 4 }}>
      <Input label={label} value={value} maxLength={2048} placeholder="Dán link YouTube" keyboardType="url" autoCapitalize="none"
        autoCorrect={false} onChangeText={text => { setFailed(false); change(text); }} />
      {wrong && <TimeWarning>Link cần bắt đầu bằng https:// và không có dấu cách.</TimeWarning>}
      {failed && <TimeWarning>Không mở được link này. Bạn kiểm tra lại giúp nhé.</TimeWarning>}
      {!wrong && /^http/i.test(link) && (
        <Action small tone="link" label="Xem thử" accessibilityLabel={"Xem thử " + label.toLowerCase()} disabled={offline}
          style={{ alignSelf: "flex-start" }} onPress={() => { Linking.openURL(link).catch(() => setFailed(true)); }} />
      )}
    </View>
  );
}

type Props = { initial: OnlineExercise; added: boolean; onSave: (exercise: OnlineExercise) => void; onClose: () => void };

/** Một bài trong buổi trực tuyến. Chọn từ thư viện thì điền luôn video mẫu, như trên web. */
export function OnlineExerciseEditor({ initial, added, onSave, onClose }: Props) {
  const { workouts } = useCatalog();
  const reduced = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const [draft, setDraft] = useKept("draft", { ...initial, sets: String(initial.sets) });
  const [picked, setPicked] = useKept<{ muscle: string; imageUrl: string | null } | undefined>("picked", undefined);
  /** Link lấy từ thư viện. Đổi sang bài không có video thì bỏ link này, còn link HLV tự dán thì giữ. */
  const [filled, setFilled] = useKept<string | undefined>("filled", undefined);
  const [filling, setFilling] = useState(false);
  const [step, setStep] = useState<"pick" | "discard">();
  const [changed, setChanged] = useKept("changed", false);
  const saved = useRef(false);
  const compact = Math.min(width, size.content) / fontScale < 370;
  const sets = Number(draft.sets);
  const wrongSets = !/^\d+$/.test(draft.sets.trim()) || sets < 1 || sets > 20;
  const wrong = !draft.name.trim() ? "Cần có tên bài tập để lưu." : wrongSets ? "Số hiệp cần là số từ 1 đến 20."
    : [draft.videoUrl, draft.videoUrl2].some(value => wrongLink(value.trim())) ? "Hãy sửa link video đang báo sai." : undefined;

  function change(part: Partial<typeof draft>) {
    setChanged(true);
    setDraft(old => ({ ...old, ...part }));
  }
  function close() {
    if (step) setStep(undefined);
    else if (changed) setStep("discard");
    else onClose();
  }
  async function pick({ id, name, muscleGroup, imageUrl }: PickedExercise) {
    const before = draft.videoUrl;
    change({ name });
    setFilling(true);
    setPicked({ muscle: muscleLabel(muscleGroup), imageUrl });
    setStep(undefined);
    try {
      const { videoUrl } = await workouts.exercise(id);
      const next = videoUrl || (before === filled ? "" : before);
      // HLV đã đổi tên bài hoặc tự dán link trong lúc chờ thì giữ link của HLV.
      setDraft(old => old.name === name && old.videoUrl === before ? { ...old, videoUrl: next } : old);
      if (videoUrl) setFilled(videoUrl);
    } catch { /* Không lấy được video mẫu thì HLV vẫn tự dán link được. */ }
    setFilling(false);
  }
  function save() {
    if (saved.current || wrong) return;
    saved.current = true;
    onSave({
      ...draft, sets, name: draft.name.trim(), reps: draft.reps.trim(), rest: draft.rest.trim(),
      videoUrl: draft.videoUrl.trim(), videoUrl2: draft.videoUrl2.trim(),
    });
  }
  return (
    <Modal animationType={reduced ? "none" : "slide"} onRequestClose={close}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Page edge keyboardAvoided key={step ?? "entry"}>
          <Header title={step === "pick" ? "Thư viện bài tập" : added ? "Thêm bài tập" : "Sửa bài tập"} onBack={close}
            backLabel={step === "pick" ? "Nhập tên bài" : step ? "Quay lại" : "Hủy"} />
          {step === "discard" ? (
            <Sheet one flat>
              <ConfirmBox text="Bỏ thay đổi của bài tập này?" cancel="Tiếp tục sửa" busy={false} onCancel={close}>
                <Action label="Bỏ thay đổi" tone="danger" onPress={onClose} />
              </ConfirmBox>
            </Sheet>
          ) : step === "pick" ? <ExercisePicker onSelect={item => { void pick(item); }} /> : (
            <>
              <EntryExercise draft={{ ...picked, id: added ? "" : draft.key, name: draft.name }} compact={compact} pick={() => setStep("pick")}
                offlineHint="Đang mất mạng, bạn vẫn tự nhập tên bài được."
                rename={name => { setPicked(undefined); change({ name }); }} />
              <Sheet one flat style={{ gap: 20 }}>
                <View>
                  <EntryCounter unit="hiệp" compact={compact} maxLength={2} value={draft.sets} change={sets => change({ sets })} />
                  <EntryCounter unit="lần" compact={compact} maxLength={50} value={draft.reps} change={reps => change({ reps })} />
                </View>
                <View style={{ gap: 8 }}>
                  <Input label="Nghỉ giữa hiệp" value={draft.rest} maxLength={50} placeholder="60s" autoCorrect={false}
                    onChangeText={rest => change({ rest })} />
                  <View style={styles.rests} accessibilityRole="radiogroup" accessibilityLabel="Chọn nhanh thời gian nghỉ">
                    {rests.map(rest => (
                      <Chip key={rest} soft label={rest} accessibilityLabel={"Nghỉ " + parseInt(rest) + " giây"}
                        selected={draft.rest.trim() === rest} onPress={() => change({ rest })} />
                    ))}
                  </View>
                </View>
                <VideoLink label="Video mẫu 1" value={draft.videoUrl} change={videoUrl => change({ videoUrl })} />
                <VideoLink label="Video mẫu 2" value={draft.videoUrl2} change={videoUrl2 => change({ videoUrl2 })} />
                <Text style={type.small}>Không bắt buộc. Khách bấm vào là xem được trước khi tập.</Text>
                {!!wrong && <Text style={type.small}>{wrong}</Text>}
                <Action label={added ? "Thêm vào buổi tập" : "Lưu thay đổi"} tone="primary" big disabled={!!wrong} busy={filling} onPress={save} />
              </Sheet>
            </>
          )}
        </Page>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  rests: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
