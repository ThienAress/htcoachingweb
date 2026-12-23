import type { CoachingComment } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { useMealAccessError } from "../coach/mealAccess";
import { type, useTheme } from "../theme";
import Send from "lucide-react-native/icons/send";
import { Input } from "../ui/Inputs";
import { IconButton, Sheet } from "../ui/Surfaces";
import MessageCircle from "lucide-react-native/icons/message-circle";
import { Action, Notice } from "../ui/controls";
import { dateTime, hour } from "../ui/dates";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { Field } from "./fields";

type Edit = { item: CoachingComment; remove: boolean };

export function MealComments({ journalId }: { journalId: string }) {
  return <ReportComments targetId={journalId} />;
}

type CommentProps = { targetId: string; weekly?: boolean; workout?: boolean; coach?: boolean };

export function ReportComments({ targetId, weekly = false, workout = false, coach = false }: CommentProps) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { session: { meals, coachMeals }, profile } = useMember();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Edit>();
  const [body, setBody] = useState("");
  const request = useRef<{ key: string; id: string } | undefined>(undefined);
  const target = { targetType: workout ? "workout_plan" : weekly ? "weekly_checkin" : "daily_journal", targetId } as const;
  const key = coach ? ["coach-meals", profile.id, targetId, "comments"] :
    ["comments", profile.id, targetId, target.targetType];
  const sending = useRef(false);
  const query = useQuery({
    queryKey: [...key, page],
    queryFn: () => coach ? coachMeals.comments(targetId, page) : meals.comments(target, page),
  });
  const mutation = useMutation({
    networkMode: "always",
    onSettled: () => { sending.current = false; },
    mutationFn: () => {
      const text = body.trim();
      const fingerprint = JSON.stringify([edit?.item.id, edit?.item.editKey, edit?.remove, text]);
      if (request.current?.key !== fingerprint) request.current = { key: fingerprint, id: randomUUID() };
      const requestId = request.current.id;
      if (coach) return coachMeals.comment(targetId, { requestId, body: text });
      if (!edit) return meals.comment({ ...target, requestId, body: text });
      const { id, editKey } = edit.item;
      if (!editKey) throw new ApiError();
      return edit.remove
        ? meals.removeComment(id, { editKey, requestId })
        : meals.editComment(id, { editKey, requestId, body: text });
    },
    onSuccess: async () => {
      request.current = undefined;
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
  return (
    <Sheet style={workout ? { backgroundColor: c.bg, marginTop: 26, gap: 12 } : { padding: 16, gap: 12 }}>
      <Text style={workout ? type.title : type.heading} accessibilityRole="header">
        {workout ? "Trao đổi với HLV" : coach ? "Trao đổi trong ngày" : weekly ? "Trao đổi về báo cáo tuần" : "Nhận xét của huấn luyện viên"}
      </Text>
      <QueryContent query={query} loading="Đang tải nhận xét…">
        {thread => (
          <>
            {!thread.items.length && <Text style={type.small}>
              {workout ? "Chưa có nhận xét về giáo án." : weekly ? "Chưa có nhận xét cho tuần này." : "Chưa có nhận xét trong ngày."}
            </Text>}
            {thread.items.map(item => (
              <View key={item.id} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ backgroundColor: c.ink, width: workout ? 40 : 32, height: workout ? 40 : 32, borderRadius: 20,
                  alignItems: "center", justifyContent: "center" }}>
                  <MessageCircle color={c.white} size={18} />
                </View>
                <View style={[{ flex: 1, gap: 4 }, workout && { backgroundColor: c.surface, paddingVertical: 12,
                  paddingHorizontal: 14, borderRadius: 18, borderTopLeftRadius: 6 }]}>
                  {(!workout || item.isMine || item.actorRole !== "trainer") && <Text style={[type.label, { fontSize: 14 }]}>
                    {item.isMine ? "Bạn" : item.actorRole === "user" ? "Khách hàng" :
                      item.actorRole === "admin" ? "Quản trị viên" : "Huấn luyện viên"}
                  </Text>}
                  <Text style={type.body}>{item.status === "removed" ? "Nhận xét đã được xoá." : item.body}</Text>
                  <Text style={type.small}>
                    {(workout ? hour : dateTime).format(new Date(item.createdAt))}{item.editedAt ? " · Đã sửa" : ""}
                  </Text>
                  {!coach && thread.canComment && item.isMine && item.editKey && item.status === "visible" && !edit && (
                    <View style={layout.row}>
                      <Action label="Sửa trả lời" disabled={busy} onPress={() => change({ item, remove: false })} />
                      <Action label="Xoá trả lời" tone="danger" disabled={busy}
                        onPress={() => change({ item, remove: true })} />
                    </View>
                  )}
                </View>
              </View>
            ))}
            <Pager page={page} onPage={setPage} count={Math.ceil(thread.pagination.total / thread.pagination.limit)}
              disabled={busy || !!edit} />
            {coach && !thread.canComment && <Text style={type.small}>Tạm dừng gửi nhận xét.</Text>}
            {thread.canComment && (
              <>
                {workout && !edit ? (
                  <Input label="Nhắn cho HLV" hideLabel placeholder={width / fontScale < 370 ? "Lời nhắn" : "Nhắn cho HLV"} value={body}
                    maxLength={2000} editable={!busy} onChangeText={setBody} multiline numberOfLines={1}
                    style={{ minHeight: Math.max(49, 24 * fontScale + 14), paddingVertical: 7, textAlignVertical: "center" }} boxStyle={{ paddingRight: 4 }}
                    trailing={
                      <IconButton label="Gửi" disabled={disabled} busy={mutation.isPending} onPress={send}
                        style={{ backgroundColor: disabled ? c.muted : c.primary }}>
                        <Send size={20} color={disabled ? c.secondary : c.onPrimary} />
                      </IconButton>
                    } />
                ) : edit?.remove ? <Text style={type.body}>Xoá câu trả lời này?</Text> : (
                  <Field label={coach ? "Viết nhận xét" : edit ? "Sửa câu trả lời" : "Trả lời huấn luyện viên"}
                    value={body} maxLength={2000} editable={!busy} multiline onChangeText={setBody} />
                )}
                {mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
                {(!workout || !!edit) && <Action label={coach ? "Gửi nhận xét" : edit?.remove ? "Xác nhận xoá" : edit ? "Lưu thay đổi" : "Gửi trả lời"}
                  disabled={disabled} busy={mutation.isPending}
                  tone={edit?.remove ? "danger" : "primary"} onPress={send} />}
                {edit && <Action label="Huỷ" disabled={busy} onPress={() => change()} />}
              </>
            )}
          </>
        )}
      </QueryContent>
    </Sheet>
  );
}
