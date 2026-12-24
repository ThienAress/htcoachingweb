import { useRef, useState } from "react";
import { View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { useDayWrite, type OnlineDay, type OnlineExercise } from "./onlineDay";

/** Cảm nhận của khách về một bài. Tự lưu khi rời ô nhập như trên web, và luôn có nút để lưu ngay. */
export function ExerciseNote({ day, item }: { day: OnlineDay; item: OnlineExercise }) {
  const { session: { onlineWorkouts } } = useMember();
  const offline = useOffline();
  const active = useRef(false);
  const [draft, setDraft] = useState<string>();
  const write = useDayWrite<string>(day, note => onlineWorkouts.saveNote(day.dateKey, item.id, note));
  const text = draft ?? item.feedback;
  const changed = text.trim() !== item.feedback;

  function save() {
    if (!changed || offline || active.current) return;
    active.current = true;
    write.mutate(text.trim(), {
      onSuccess: () => setDraft(undefined),
      onSettled: () => { active.current = false; },
    });
  }
  return (
    <View style={{ gap: 8 }}>
      <Input label="Cảm nhận về bài này" value={text} maxLength={2000} multiline editable={!write.isPending}
        placeholder="Ví dụ: tạ vừa sức, hơi mỏi vai" onBlur={save}
        onChangeText={value => { write.reset(); setDraft(value); }} />
      {write.error && <Notice>{userMessage(write.error)}</Notice>}
      {changed ? (
        <>
          {offline && <Notice tone="offline">Đang mất mạng. Có mạng lại bạn bấm lưu nhé.</Notice>}
          <Action small label="Lưu cảm nhận" accessibilityLabel={"Lưu cảm nhận bài " + item.name} busy={write.isPending} disabled={offline}
            style={{ alignSelf: "flex-start" }} onPress={save} />
        </>
      ) : write.isSuccess && <Text accessibilityLiveRegion="polite" style={type.small}>Đã lưu cảm nhận.</Text>}
    </View>
  );
}
