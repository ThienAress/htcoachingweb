import type { CoachingComment, CoachMealCommentRequest } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import MessageCircle from "lucide-react-native/icons/message-circle";
import Send from "lucide-react-native/icons/send";
import { useRef, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { CoachComment, CoachComposer } from "../coach/CommentParts";
import { KeptDraft, useKept } from "../coach/formWork";
import { useMealAccessError } from "../coach/mealAccess";
import { type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice } from "../ui/controls";
import { dateTime, hour } from "../ui/dates";
import { Input } from "../ui/Inputs";
import { IconButton, Sheet } from "../ui/Surfaces";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { Field } from "./fields";
import { Text } from "../ui/Text";

type Edit = { item: CoachingComment; remove: boolean };

export function MealComments({ journalId }: { journalId: string }) {
  return <ReportComments targetId={journalId} />;
}

type CommentProps = { dateKey?: string; targetId: string; weekly?: boolean; workout?: boolean; online?: boolean; coach?: boolean; flat?: boolean; coachName?: string };

/** HLV trao đổi về bài tập trực tuyến: buổi được xác định bằng khách và ngày. */
export function OnlineDayComments({ clientId, dateKey }: { clientId: string; dateKey: string }) {
  return <ReportComments coach online targetId={clientId} dateKey={dateKey} />;
}

/** Màn của HLV đóng khi app xuống nền, nên lời nhắn đang gõ được giữ theo từng cuộc trao đổi. */
export function ReportComments(props: CommentProps) {
  if (!props.coach) return <Comments {...props} />;
  const id = [props.online ? "online" : props.workout ? "plan" : "meal", props.targetId, props.dateKey].join(":");
  return <KeptDraft key={id} id={id}><Comments {...props} /></KeptDraft>;
}

function Comments({ targetId, dateKey, weekly = false, workout: plan = false, online = false, coach = false, flat, coachName }: CommentProps) {
  // Trao đổi về một buổi tập, dù là giáo án hay bài tập trực tuyến, có cùng một kiểu trình bày.
  const workout = plan || online;
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { session: { meals, coachMeals, coachOnline, coachPlans }, profile } = useMember();
  const threads = dateKey ? {
    comments: (clientId: string, next: number) => coachOnline.comments(clientId, dateKey, next),
    comment: (clientId: string, input: CoachMealCommentRequest) => coachOnline.comment(clientId, dateKey, input),
  } : workout ? coachPlans : coachMeals;
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Edit>();
  const [body, setBody] = useKept("body", "");
  const [requestRef] = useKept<{ current?: { key: string; id: string } }>("request", () => ({}));
  const target = { targetType: online ? "coaching_day" : workout ? "workout_plan" : weekly ? "weekly_checkin" : "daily_journal", targetId } as const;
  const key = dateKey ? ["coach-clients", profile.id, targetId, "comments", dateKey] : coach ? [workout ? "coach-plans" : "coach-meals", profile.id, targetId, "comments"] :
    ["comments", profile.id, targetId, target.targetType];
  const sending = useRef(false);
  const query = useQuery({
    queryKey: [...key, page],
    queryFn: () => coach ? threads.comments(targetId, page) : meals.comments(target, page),
  });
  const mutation = useMutation({
    networkMode: "always",
    onSettled: () => { sending.current = false; },
    mutationFn: () => {
      const text = body.trim();
      const fingerprint = JSON.stringify([edit?.item.id, edit?.item.editKey, edit?.remove, text]);
      if (requestRef.current?.key !== fingerprint) requestRef.current = { key: fingerprint, id: randomUUID() };
      const requestId = requestRef.current.id;
      if (coach) return threads.comment(targetId, { requestId, body: text });
      if (!edit) return meals.comment({ ...target, requestId, body: text });
      const { id, editKey } = edit.item;
      if (!editKey) throw new ApiError();
      return edit.remove
        ? meals.removeComment(id, { editKey, requestId })
        : meals.editComment(id, { editKey, requestId, body: text });
    },
    onSuccess: async () => {
      requestRef.current = undefined;
      setBody("");
      setEdit(undefined);
      const pagination = query.data?.pagination;
      setPage(coach && pagination ? Math.ceil((pagination.total + 1) / pagination.limit) : 1);
      await cache.invalidateQueries({ queryKey: key });
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 409) {
        setEdit(undefined);
        void cache.invalidateQueries({ queryKey: key });
      }
    },
  });
  useMealAccessError(query.error ?? mutation.error, coach ? targetId : undefined);
  function change(next?: Edit) {
    mutation.reset();
    setEdit(next);
    setBody(next?.item.body ?? "");
  }
  function send() {
    if (sending.current) return;
    sending.current = true;
    mutation.mutate();
  }
  const busy = mutation.isPending || query.isFetching;
  const disabled = busy || (!edit?.remove && !body.trim());
  const frame = coach ? { gap: 12, backgroundColor: "transparent" } : workout ? { backgroundColor: c.bg, marginTop: 26, gap: 12 }
    : { padding: flat ? 0 : 16, gap: 12 };
  return (
    <Sheet style={frame}>
      <Text style={workout ? type.title : type.heading} accessibilityRole="header">
        {workout ? coach ? "Trao đổi với khách" : "Trao đổi với HLV" : coach ? "Trao đổi trong ngày" : weekly ? "Trao đổi về báo cáo tuần" : "Nhận xét của huấn luyện viên"}
      </Text>
      <QueryContent part query={query} loading="Đang tải nhận xét…">
        {thread => (
          <>
            {!thread.items.length && <Text style={type.small}>
              {online ? "Chưa có trao đổi về buổi này." : workout ? "Chưa có nhận xét về giáo án." : weekly ? "Chưa có nhận xét cho tuần này." : "Chưa có nhận xét trong ngày."}
            </Text>}
            {thread.items.map(item => coach ? <CoachComment key={item.id} item={item} me={profile} /> : (
              <View key={item.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                {workout && coachName && (item.isMine || item.actorRole === "trainer") ? (
                  <Avatar name={item.isMine ? profile.name : coachName} uri={item.isMine ? profile.avatar : undefined} size={40} soft={item.isMine} />
                ) : (
                  <View style={{ backgroundColor: c.panel, width: workout ? 40 : 32, height: workout ? 40 : 32, borderRadius: 20,
                    alignItems: "center", justifyContent: "center" }}>
                    <MessageCircle color={c.white} size={18} />
                  </View>
                )}
                <View style={[{ flex: 1, gap: 4 }, workout && { backgroundColor: c.surface, paddingVertical: 12,
                  paddingHorizontal: 14, borderRadius: 18, borderTopLeftRadius: 6 }]}>
                  {(!workout || item.isMine || item.actorRole !== "trainer") && <Text style={[type.label, { fontSize: 14 }]}>
                    {item.isMine ? "Bạn" : item.actorRole === "user" ? "Khách hàng" :
                      item.actorRole === "admin" ? "Quản trị viên" : "Huấn luyện viên"}
                  </Text>}
                  <Text style={type.body}>{item.status === "removed" ? "Nhận xét đã được xóa." : item.body}</Text>
                  <Text style={type.small}>
                    {(workout ? hour : dateTime).format(new Date(item.createdAt))}{item.editedAt ? ", đã sửa" : ""}
                  </Text>
                  {thread.canComment && item.isMine && item.editKey && item.status === "visible" && !edit && (
                    <View style={layout.row}>
                      <Action label="Sửa trả lời" disabled={busy} onPress={() => change({ item, remove: false })} />
                      <Action label="Xóa trả lời" tone="danger" disabled={busy}
                        onPress={() => change({ item, remove: true })} />
                    </View>
                  )}
                </View>
              </View>
            ))}
            <Pager page={page} onPage={setPage} count={Math.ceil(thread.pagination.total / thread.pagination.limit)}
              disabled={busy || !!edit} />
            {coach && !thread.canComment && <Text style={type.small}>Tạm dừng gửi nhận xét.</Text>}
            {coach && mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
            {coach && thread.canComment && (
              <CoachComposer workout={workout} value={body} onChange={setBody} busy={busy} sending={mutation.isPending} onSend={send} />
            )}
            {!coach && thread.canComment && (
              <>
                {workout && !edit ? (
                  <Input label="Nhắn cho HLV" hideLabel placeholder={width / fontScale < 370 ? "Lời nhắn" : "Nhắn cho HLV"} value={body}
                    maxLength={2000} editable={!busy} onChangeText={setBody} multiline numberOfLines={1}
                    style={{ minHeight: Math.max(50, 24 * fontScale + 26), paddingVertical: 13, textAlignVertical: "center" }}
                    boxStyle={{ paddingRight: 4 }} trailing={(
                      <IconButton label="Gửi" disabled={disabled} busy={mutation.isPending} onPress={send}
                        style={{ backgroundColor: disabled ? c.muted : c.primary }}>
                        <Send size={20} color={disabled ? c.secondary : c.onPrimary} />
                      </IconButton>
                    )} />
                ) : edit?.remove ? <Text style={type.body}>Xóa câu trả lời này?</Text> : (
                  <Field label={edit ? "Sửa câu trả lời" : "Trả lời huấn luyện viên"}
                    value={body} maxLength={2000} editable={!busy} multiline onChangeText={setBody} />
                )}
                {mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
                {(!workout || !!edit) && <Action label={edit?.remove ? "Xác nhận xóa" : edit ? "Lưu thay đổi" : "Gửi trả lời"}
                  disabled={disabled} busy={mutation.isPending}
                  tone={edit?.remove ? "danger" : "primary"} onPress={send} />}
                {edit && <Action label="Hủy" disabled={busy} onPress={() => change()} />}
              </>
            )}
          </>
        )}
      </QueryContent>
    </Sheet>
  );
}
