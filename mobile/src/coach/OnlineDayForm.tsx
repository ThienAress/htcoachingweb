import { coachOnlineWorkoutRequest, type CoachOnlineWorkout } from "@htcoaching/contracts";
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { SaveFailure } from "../journal/ReportFields";
import { StatusBanner } from "../journal/StatusBanner";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { useVietnamToday } from "../ui/useVietnamToday";
import { BookingDays } from "../workouts/BookingDays";
import { dayLabel } from "../workouts/bookingTime";
import { TimeWarning } from "../workouts/TimeWarning";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { ConfirmSheet } from "./ConfirmSheet";
import { lostAccess, useMealAccessError } from "./mealAccess";
import { OnlineExercises } from "./OnlineExercises";
import { onlineContent, onlineDraft, sameOnline, useOnlineWork, type OnlineDraft } from "./onlineWork";

const writeKey = (clientId: string) => ["coach-online", clientId];
type Write = "save" | "remove";

/** Còn thiếu hoặc sai gì thì chưa gửi được. */
function problemOf(draft: OnlineDraft) {
  if (!draft.title.trim()) return "Hãy đặt tên buổi tập.";
  if (!draft.exercises.length) return "Hãy thêm ít nhất một bài tập.";
  const checked = coachOnlineWorkoutRequest.safeParse({ revision: null, ...onlineContent(draft) });
  if (checked.success) return;
  const [field, index] = checked.error.issues[0]!.path;
  const wrong = field === "exercises" && typeof index === "number" ? draft.exercises[index] : undefined;
  return wrong ? "Bài " + (wrong.name || "chưa có tên") + " có thông tin chưa đúng. Hãy mở bài đó để sửa." : "Hãy kiểm tra lại tên và ghi chú của buổi tập.";
}

function Result({ saved }: { saved: CoachOnlineWorkout }) {
  const c = useTheme();
  const { exercises, completed, feedback } = saved;
  const done = exercises.filter(item => item.completed).length;
  return (
    <View style={{ gap: 12 }}>
      <StatusBanner waiting={!completed} title={completed ? "Khách đã hoàn thành buổi này" : "Đã gửi, khách chưa tập xong"}
        hint={exercises.length ? done + "/" + exercises.length + " bài đã tập" : undefined} />
      {!!feedback && (
        <View style={[styles.feedback, { backgroundColor: c.muted }]}>
          <Text style={type.small}>Phản hồi của khách về cả buổi</Text>
          <Text style={[type.body, { color: c.text }]}>{feedback}</Text>
        </View>
      )}
    </View>
  );
}

type FormProps = {
  client: SelectedClient; dateKey: string; saved: CoachOnlineWorkout | null;
  reload: () => void; done: (message: string) => void; lost: () => void;
};

function DayForm({ client, dateKey, saved, reload, done, lost }: FormProps) {
  const { session: { coachOnline } } = useMember();
  const { work, setWork } = useOnlineWork();
  const offline = useOffline();
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState<string>();
  const initial = onlineDraft(saved);
  const kept = work?.client.id === client.id && work.dateKey === dateKey ? work : undefined;
  const draft = kept?.draft ?? initial;
  const revision = kept ? kept.revision : saved?.revision ?? null;
  const changed = !sameOnline(draft, initial);
  const answered = !!saved && (!!saved.feedback || saved.exercises.some(item => item.completed || item.feedback || item.feedbackVideoUrl));

  const active = useRef(false);
  const write = useMutation({
    mutationKey: writeKey(client.id), networkMode: "always",
    mutationFn: async (action: Write) => {
      if (action === "remove") await coachOnline.remove(client.id, dateKey);
      else await coachOnline.save(client.id, dateKey, { revision, ...onlineContent(draft) });
    },
    onSuccess: (_result, action) => done(
      (action === "remove" ? "Đã xóa bài tập " : saved ? "Đã cập nhật bài tập " : "Đã gửi bài tập ") + dayLabel(dateKey) +
      (action === "remove" ? "." : " cho " + client.name + ".")),
    onError: error => {
      setRemoving(false);
      if (lostAccess(error)) lost();
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(write.error, undefined, client.id);
  const saving = write.isPending;

  function change(part: Partial<OnlineDraft>) {
    write.reset();
    setProblem(undefined);
    setWork({ client, dateKey, revision, draft: { ...draft, ...part } });
  }
  function start(action: Write) {
    if (active.current || offline) return;
    active.current = true;
    write.mutate(action);
  }
  function send() {
    const reason = problemOf(draft);
    write.reset();
    setProblem(reason);
    if (!reason) start("save");
  }
  return (
    <>
      {saved && <Result saved={saved} />}
      <Input label="Tên buổi tập" value={draft.title} maxLength={160} editable={!saving} placeholder="Ví dụ: Thân dưới"
        onChangeText={title => change({ title })} />
      <Input label="Ghi chú cho cả buổi" value={draft.note} maxLength={5000} multiline editable={!saving} placeholder="Không bắt buộc"
        onChangeText={note => change({ note })} />
      <OnlineExercises client={client} dateKey={dateKey} exercises={draft.exercises} saved={saved} disabled={saving} lost={lost}
        change={exercises => change({ exercises })} />
      <View style={{ gap: 12 }}>
        {write.error && <SaveFailure error={write.error} retry={() => start(write.variables!)} reload={reload} />}
        {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ soạn tiếp, có mạng lại thì gửi.</Notice>}
        {!!problem && <TimeWarning>{problem}</TimeWarning>}
        <Action big tone="primary" label={saved ? "Lưu và cập nhật cho khách" : "Gửi cho khách"} busy={saving && write.variables === "save"}
          disabled={offline || saving || !changed} onPress={send} />
        <Text style={[type.small, { textAlign: "center" }]}>Khách thấy ngay sau khi bạn {saved ? "lưu" : "gửi"}.</Text>
        {saved && (
          <Action tone="link" label="Xóa bài tập ngày này" disabled={offline || saving} style={{ alignSelf: "center" }}
            onPress={() => { write.reset(); setRemoving(true); }} />
        )}
      </View>
      {removing && (
        <ConfirmSheet title={"Xóa bài tập " + dayLabel(dateKey) + "?"} danger confirm="Xóa" cancel="Giữ lại" busy={saving} disabled={offline}
          text={answered ? "Khách đã tập hoặc đã phản hồi. Xóa là mất luôn phần khách đã gửi, kể cả video, và không lấy lại được."
            : "Khách sẽ không còn thấy buổi này. Không lấy lại được."}
          close={() => setRemoving(false)} onConfirm={() => start("remove")} />
      )}
    </>
  );
}

type Props = { client: SelectedClient; initial: string; backLabel: string; close: (message?: string) => void };

/** HLV soạn bài tập trực tuyến cho một ngày. Phần đang soạn nằm ở OnlineWorkProvider nên rời màn vẫn còn. */
export function OnlineDayForm({ client, initial, backLabel, close }: Props) {
  const { session: { coachOnline } } = useMember();
  const { work, setWork } = useOnlineWork();
  const today = useVietnamToday();
  const [dateKey, setDate] = useState(initial);
  /** Đang hỏi trước khi bỏ phần đang soạn: đổi sang ngày khác, hoặc rời màn khi không có ngày. */
  const [leaving, setLeaving] = useState<{ day?: string }>();
  const query = useClientRead([client.id, "online", dateKey], () => coachOnline.read(client.id, dateKey));
  const saving = useIsMutating({ mutationKey: writeKey(client.id) }) > 0;
  const hidden = lostAccess(query.error);
  const dirty = !hidden && !!work && (query.data === undefined || !sameOnline(work.draft, onlineDraft(query.data)));

  function go({ day }: { day?: string }) {
    setLeaving(undefined);
    setWork(undefined);
    if (day) setDate(day);
    else close();
  }
  function leave(target: { day?: string }) {
    if (saving || target.day === dateKey) return;
    if (dirty) setLeaving(target);
    else go(target);
  }
  return (
    <Page tab edge>
      <Header title={query.data ? "Bài tập trong ngày" : "Soạn bài tập"} backLabel={backLabel} onBack={() => leave({})} />
      {!hidden && <Text style={[type.body, styles.name]}>{client.name}</Text>}
      <Sheet one flat style={{ gap: 24 }}>
        {!hidden && <BookingDays coach day={dateKey} today={today} disabled={saving} onPick={day => leave({ day })} />}
        <QueryContent query={query} loading="Đang tải bài tập…">
          {saved => (
            <DayForm key={dateKey} client={client} dateKey={dateKey} saved={saved} lost={() => go({})}
              reload={() => { setWork(undefined); void query.refetch(); }}
              done={message => { setWork(undefined); close(message); }} />
          )}
        </QueryContent>
      </Sheet>
      {leaving && (
        <ConfirmSheet title="Bỏ phần đang soạn?" text="Những thay đổi chưa gửi sẽ mất." confirm="Bỏ thay đổi" cancel="Soạn tiếp" danger
          close={() => setLeaving(undefined)} onConfirm={() => go(leaving)} />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  name: { paddingHorizontal: 20, paddingBottom: 12 },
  feedback: { padding: 16, gap: 4, borderRadius: 16 },
});
