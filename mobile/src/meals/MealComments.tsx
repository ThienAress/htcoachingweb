import type { CoachingComment } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { CoachComment, CoachComposer } from "../coach/CommentParts";
import { useMealAccessError } from "../coach/mealAccess";
import { type, useTheme } from "../theme";
import { Sheet } from "../ui/Surfaces";
import MessageCircle from "lucide-react-native/icons/message-circle";
import { Action, Notice } from "../ui/controls";
import { dateTime } from "../ui/dates";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { Field } from "./fields";
import { Text } from "../ui/Text";

type Edit = { item: CoachingComment; remove: boolean };

export function MealComments({ journalId }: { journalId: string }) {
  return <ReportComments targetId={journalId} />;
}

type CommentProps = { targetId: string; weekly?: boolean; workout?: boolean; coach?: boolean; flat?: boolean };

export function ReportComments({ targetId, weekly = false, workout = false, coach = false, flat }: CommentProps) {
  const c = useTheme();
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
  const busy = mutation.isPending || query.isFetching;
  function send() {
    if (sending.current) return;
    sending.current = true;
    mutation.mutate();
  }
  return (
    <Sheet style={coach ? { gap: 12, backgroundColor: "transparent" } : { padding: flat ? 0 : 16, gap: 12 }}>
      <Text style={type.heading} accessibilityRole="header">
        {workout ? "Trao đổi về giáo án" : coach ? "Trao đổi trong ngày" : weekly ? "Trao đổi về báo cáo tuần" : "Nhận xét của huấn luyện viên"}
      </Text>
      <QueryContent query={query} loading="Đang tải nhận xét…">
        {thread => (
          <>
            {!thread.items.length && <Text style={type.small}>
              {workout ? "Chưa có nhận xét về giáo án." : weekly ? "Chưa có nhận xét cho tuần này." : "Chưa có nhận xét trong ngày."}
            </Text>}
            {thread.items.map(item => coach ? <CoachComment key={item.id} item={item} me={profile.name} /> : (
              <View key={item.id} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ backgroundColor: c.panel, width: 32, height: 32, borderRadius: 16,
                  alignItems: "center", justifyContent: "center" }}>
                  <MessageCircle color={c.white} size={18} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[type.label, { fontSize: 14 }]}>
                    {item.isMine ? "Bạn" : item.actorRole === "user" ? "Khách hàng" :
                      item.actorRole === "admin" ? "Quản trị viên" : "Huấn luyện viên"}
                  </Text>
                  <Text style={type.body}>{item.status === "removed" ? "Nhận xét đã được xoá." : item.body}</Text>
                  <Text style={type.small}>
                    {dateTime.format(new Date(item.createdAt))}{item.editedAt ? ", đã sửa" : ""}
                  </Text>
                  {thread.canComment && item.isMine && item.editKey && item.status === "visible" && !edit && (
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
            {coach && mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
            {coach && thread.canComment && (
              <CoachComposer value={body} onChange={setBody} busy={busy} sending={mutation.isPending} onSend={send} />
            )}
            {!coach && thread.canComment && (
              <>
                {edit?.remove ? <Text style={type.body}>Xoá câu trả lời này?</Text> : (
                  <Field label={edit ? "Sửa câu trả lời" : "Trả lời huấn luyện viên"}
                    value={body} maxLength={2000} editable={!busy} multiline onChangeText={setBody} />
                )}
                {mutation.error && <Notice>{userMessage(mutation.error)}</Notice>}
                <Action label={edit?.remove ? "Xác nhận xoá" : edit ? "Lưu thay đổi" : "Gửi trả lời"}
                  disabled={busy || (!edit?.remove && !body.trim())} busy={mutation.isPending}
                  tone={edit?.remove ? "danger" : "primary"} onPress={send} />
                {edit && <Action label="Huỷ" disabled={busy} onPress={() => change()} />}
              </>
            )}
          </>
        )}
      </QueryContent>
    </Sheet>
  );
}
