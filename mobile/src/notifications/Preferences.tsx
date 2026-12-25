import type { NotificationPreferences, NotificationPreferencesRequest } from "@htcoaching/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { PushSettings } from "../push/PushSettings";
import { size, space, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Toggle } from "../ui/Inputs";
import { layout, QueryContent } from "../ui/QueryContent";
import { Text } from "../ui/Text";

const inApp = [
  ["inAppEnabled", "Bật thông báo trong ứng dụng"],
  ["comments", "Bình luận huấn luyện"],
  ["journal", "Nhật ký ngày"],
  ["weekly", "Báo cáo tuần"],
] as const;
const byEmail = [
  ["morningHealthEmail", "Nhắc cập nhật Mục tiêu sức khỏe mỗi sáng"],
  ["checkinEmail", "Thông báo check-in buổi tập"],
] as const;

export function Preferences() {
  const c = useTheme();
  const { session, profile } = useMember();
  const client = useQueryClient();
  const queryKey = ["notification-preferences", profile.id];
  const query = useQuery({ queryKey, queryFn: session.customer.preferences });
  const [draft, setDraft] = useState<NotificationPreferences>();
  const [email, setEmail] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const sending = useRef(false);
  const mutation = useMutation({
    mutationFn: session.customer.savePreferences,
    onSuccess: data => {
      client.setQueryData(queryKey, data);
      setDraft(undefined);
      setEditing(false);
    },
    onError: async error => {
      if (error instanceof ApiError && error.status === 409) {
        setDraft(undefined);
        setEditing(false);
        await client.invalidateQueries({ queryKey });
      }
      setMessage(userMessage(error));
    },
    onSettled: () => { sending.current = false; },
  });

  function reset() {
    setDraft(undefined);
    setEditing(false);
    setMessage("");
    mutation.reset();
  }

  function save(value: NotificationPreferences) {
    if (sending.current) return;
    if (email && !value.customerEmailConfigured && !value.checkinEmail && !value.morningHealthEmail) {
      setMessage("Hãy chọn ít nhất một email thông báo trước khi lưu.");
      return;
    }
    const changes: NotificationPreferencesRequest = {
      inAppEnabled: value.inAppEnabled,
      comments: value.comments,
      journal: value.journal,
      weekly: value.weekly,
      expectedRevision: value.revision,
    };
    if (email) {
      changes.morningHealthEmail = value.morningHealthEmail;
      changes.checkinEmail = value.checkinEmail;
    }
    sending.current = true;
    setMessage("");
    mutation.mutate(changes);
  }

  return (
    <QueryContent query={query} loading="Đang tải tùy chọn…">
      {data => {
        const value = draft ?? data;
        const locked = email && data.customerEmailConfigured && !editing;
        const unavailable = email && !data.emailEligible;
        const busy = mutation.isPending || query.isFetching;
        const fields = email ? byEmail : inApp;
        return (
          <>
            {!email && session.device && <PushSettings push={session.device.push} />}
            <Action label={email ? "Thông báo trong ứng dụng" : "Email thông báo"} disabled={busy}
              style={{ marginHorizontal: space.lg }} onPress={() => { reset(); setEmail(!email); }} />
            <View style={[layout.card, { backgroundColor: c.surface }]}>
              <Text style={type.heading} accessibilityRole="header">
                {email ? "Email thông báo" : "Thông báo trong ứng dụng"}
              </Text>
              <Text style={type.small}>Thay đổi chỉ áp dụng cho thông báo mới.</Text>
              {fields.map(([key, label]) => (
                <View style={[layout.row, styles.field]} key={key}>
                  <Text style={[type.body, layout.fill]}>{label}</Text>
                  <Toggle accessibilityLabel={label}
                    disabled={busy || unavailable || locked} value={value[key]}
                    onValueChange={checked => {
                      mutation.reset();
                      setMessage("");
                      setDraft({ ...value, [key]: checked });
                    }} />
                </View>
              ))}
              {unavailable && (
                <Text style={type.small}>Bạn cần có gói huấn luyện còn hiệu lực và đã được phân công HLV để sử dụng mục này.</Text>
              )}
              {message ? <Notice>{message}</Notice> : null}
              {mutation.isSuccess && <Notice success>Đã lưu.</Notice>}
              <Action label={locked ? "Cập nhật" : email ? "Lưu" : "Lưu tùy chọn"} tone="primary"
                disabled={busy || unavailable} busy={mutation.isPending}
                onPress={() => {
                  if (!locked) return save(value);
                  reset();
                  setEditing(true);
                }} />
              {editing && <Action label="Hủy" disabled={busy} onPress={reset} />}
            </View>
          </>
        );
      }}
    </QueryContent>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: size.touch },
});
