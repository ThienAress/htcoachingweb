import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Action, Notice, Page } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Header, Sheet } from "../ui/Surfaces";
import { useOffline } from "../ui/useOffline";
import { useVietnamToday } from "../ui/useVietnamToday";
import { BookingDays } from "../workouts/BookingDays";
import { dayLabel } from "../workouts/bookingTime";
import { TimeWarning } from "../workouts/TimeWarning";
import { ConfirmSheet } from "./ConfirmSheet";
import { ClientPicker, LessonClient } from "./LessonClient";
import { useMealAccessError } from "./mealAccess";
import { PlanManage } from "./PlanManage";
import { PlanSections } from "./PlanSections";
import { PlanTarget } from "./PlanTarget";
import { planContent, usePlanWork, type EditWork, type PlanDone, type PlanDraft } from "./planWork";

type Status = "draft" | "published";

function missing({ client, title, sections }: PlanDraft, status: Status) {
  if (!client) return "Hãy chọn khách cho giáo án này.";
  if (!title.trim()) return "Hãy đặt tên giáo án.";
  if (status === "published" && !sections.some(section => section.exercises.length)) return "Hãy thêm ít nhất một bài tập rồi mới gửi cho khách.";
}

/** Soạn giáo án mới hoặc sửa bản nháp. Nội dung nằm ở PlanWorkProvider nên rời màn vẫn còn. */
export function PlanEditor({ work, notice, done }: { work: EditWork; notice?: string; done: PlanDone }) {
  const { session: { coachPlans } } = useMember();
  const { setWork, requestId } = usePlanWork();
  const offline = useOffline();
  const today = useVietnamToday();
  const [panel, setPanel] = useState<"client" | "send" | "discard">();
  const [problem, setProblem] = useState<string>();
  const { plan, draft, initial } = work;
  const { client, title, dateKey, note, sections } = draft;
  const content = planContent(draft);
  const changed = JSON.stringify(content) !== initial;
  const exercises = sections.reduce((count, section) => count + section.exercises.length, 0);

  const active = useRef(false);
  const save = useMutation({
    networkMode: "always",
    mutationFn: (status: Status) => {
      if (plan) return coachPlans.edit(plan.id, { ...content, status, updatedAt: plan.updatedAt });
      return coachPlans.create({ ...content, status, clientRequestId: requestId(JSON.stringify([work.id, status, content])) });
    },
    onSuccess: ({ title, client }, status) => done((status === "published" ? "Đã gửi giáo án " + title + " cho "
      : "Đã lưu nháp " + title + " của ") + client.name + "."),
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(save.error);
  const saving = save.isPending;
  const conflict = plan && save.error instanceof ApiError && save.error.status === 409;

  function change(part: Partial<PlanDraft>) {
    save.reset();
    setProblem(undefined);
    setWork({ ...work, draft: { ...draft, ...part } });
  }
  function submit(status: Status) {
    if (active.current || offline) return;
    active.current = true;
    save.mutate(status);
  }
  /** Thiếu thông tin thì nói rõ còn thiếu gì, thay vì khóa nút. */
  function ready(status: Status) {
    const reason = missing(draft, status);
    save.reset();
    setProblem(reason);
    return !reason;
  }
  function back() {
    if (saving) return;
    if (changed) setPanel("discard");
    else done();
  }

  const error = save.error ? userMessage(save.error) : undefined;
  return (
    <Page tab edge>
      <Header title={plan ? "Sửa bản nháp" : "Soạn giáo án"} backLabel="Danh sách giáo án" onBack={back} />
      <Sheet one flat style={{ gap: 24 }}>
        {!!notice && !changed && <Notice success>{notice}</Notice>}
        <LessonClient client={client} disabled={saving} open={() => setPanel("client")} />
        {client && <PlanTarget key={client.id} client={client} disabled={saving} />}
        <Input label="Tên giáo án" value={title} maxLength={200} placeholder="Ví dụ: Thân dưới, tập mông" editable={!saving}
          onChangeText={title => change({ title })} />
        <BookingDays coach today={today} day={dateKey} disabled={saving} onPick={dateKey => change({ dateKey })} />
        <PlanSections sections={sections} disabled={saving} change={sections => change({ sections })} />
        <Input label="Ghi chú cho khách" value={note} maxLength={500} multiline placeholder="Không bắt buộc. Ví dụ: mang giày đế bệt."
          editable={!saving} onChangeText={note => change({ note })} />
        <View style={{ gap: 12 }}>
          {!!error && panel !== "send" && <Notice>{error}</Notice>}
          {conflict && panel !== "send" && (
            <Action label="Bỏ bản đang sửa, mở bản mới" onPress={() => done(undefined, { open: plan.id })} />
          )}
          {offline && <Notice tone="offline">Đang mất mạng. Bạn cứ soạn tiếp, có mạng lại thì lưu.</Notice>}
          {!!problem && <TimeWarning>{problem}</TimeWarning>}
          <Action big tone="primary" label="Gửi cho khách" disabled={offline || saving}
            onPress={() => { if (ready("published")) setPanel("send"); }} />
          <Action big label="Lưu nháp" disabled={offline || saving || (!!plan && !changed)} busy={saving && panel !== "send"}
            onPress={() => { if (ready("draft")) submit("draft"); }} />
          {plan && <PlanManage plan={plan} changed={changed} disabled={saving} done={done} />}
        </View>
      </Sheet>
      {panel === "client" && (
        <ClientPicker title="Giáo án này của ai?" close={() => setPanel(undefined)} pick={({ id, name }) => {
          change({ client: { id, name } });
          setPanel(undefined);
        }} />
      )}
      {panel === "send" && client && (
        <ConfirmSheet title={"Gửi giáo án cho " + client.name + "?"} confirm="Gửi giáo án" cancel="Xem lại" busy={saving} disabled={offline}
          text={dayLabel(dateKey) + ", " + exercises + " bài. Khách thấy ngay trong mục Giáo án. Gửi rồi thì không sửa bài tập được nữa, chỉ đánh giá sau tập."}
          error={error} close={() => setPanel(undefined)} onConfirm={() => submit("published")} />
      )}
      {panel === "discard" && (
        <ConfirmSheet title="Bỏ phần đang soạn?" text="Những thay đổi chưa lưu sẽ mất." confirm="Bỏ thay đổi" cancel="Soạn tiếp" danger
          close={() => setPanel(undefined)} onConfirm={() => done()} />
      )}
    </Page>
  );
}
