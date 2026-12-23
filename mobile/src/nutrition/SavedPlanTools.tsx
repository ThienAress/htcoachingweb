import { savedPlanRenameRequest, type SavedPlan } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import Pencil from "lucide-react-native/icons/pencil";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { ConfirmBox } from "./ConfirmBox";

type Props = { plan: SavedPlan; offline: boolean };
const leave = () => router.canGoBack() ? router.back() : router.replace("/meal-plans");

/** Lệnh gửi lại sau khi mất phản hồi dùng đúng mã cũ, nên không tạo hai bản. */
function usePlanCommand<Result>(plan: SavedPlan, run: (requestId: string, title: string) => Promise<Result>, done: (result: Result) => void) {
  const { profile } = useMember();
  const cache = useQueryClient();
  const last = useRef<{ title: string; id: string } | undefined>(undefined);
  const sending = useRef(false);
  const command = useMutation({
    mutationFn: (title: string) => {
      if (last.current?.title !== title) last.current = { title, id: randomUUID() };
      return run(last.current.id, title);
    },
    onSuccess: result => {
      void cache.invalidateQueries({ queryKey: ["meal-options", profile.id, "plans"] });
      done(result);
    },
    onSettled: () => { sending.current = false; },
  });
  return {
    ...command,
    send(title = "") {
      if (sending.current) return;
      sending.current = true;
      command.mutate(title);
    },
  };
}

export function PlanTitle({ plan, offline }: Props) {
  const c = useTheme();
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [title, setTitle] = useState<string>();
  const rename = usePlanCommand(plan, (requestId, name) => session.nutrition.rename(plan.id, { requestId, title: name }), next => {
    cache.setQueryData(["saved-plan", profile.id, next.id], next);
    router.setParams({ id: next.id });
  });
  if (title === undefined) {
    return (
      <View style={styles.name}>
        <Text style={[type.screen, { flex: 1, color: c.text }]} accessibilityRole="header">{plan.title}</Text>
        <IconButton label="Đổi tên thực đơn" soft disabled={offline} onPress={() => setTitle(plan.title)}>
          <Pencil size={18} color={offline ? c.secondary : c.text} />
        </IconButton>
      </View>
    );
  }
  const name = title.trim().replace(/\s+/g, " ");
  const ready = name !== plan.title && savedPlanRenameRequest.shape.title.safeParse(name).success;
  return (
    <View style={styles.form}>
      <Input label="Tên thực đơn" maxLength={30} value={title} onChangeText={setTitle} editable={!rename.isPending} autoFocus />
      {rename.error && <Notice>{userMessage(rename.error)}</Notice>}
      <View style={styles.buttons}>
        <Action label="Hủy" disabled={rename.isPending} style={{ backgroundColor: c.surface }}
          onPress={() => { rename.reset(); setTitle(undefined); }} />
        <Action label="Lưu tên" tone="primary" style={{ flexGrow: 1 }} busy={rename.isPending} disabled={!ready || offline}
          onPress={() => rename.send(name)} />
      </View>
    </View>
  );
}

export function PlanActions({ plan, offline }: Props) {
  const { session } = useMember();
  const [asking, setAsking] = useState(false);
  const archive = usePlanCommand(plan, requestId => session.nutrition.archive(plan.id, { requestId }), leave);
  if (asking) {
    return (
      <ConfirmBox text={"Bỏ lưu “" + plan.title + "”? Những ngày đã chọn thực đơn này vẫn giữ nguyên."} cancel="Giữ lại" busy={archive.isPending}
        error={archive.error ? userMessage(archive.error) : undefined} onCancel={() => { archive.reset(); setAsking(false); }}>
        <Action label="Xác nhận bỏ lưu" tone="danger" busy={archive.isPending} disabled={offline || archive.isSuccess}
          onPress={() => archive.send()} />
      </ConfirmBox>
    );
  }
  return (
    <View style={styles.buttons}>
      <Action label="Chỉnh sửa thực đơn" style={{ flexGrow: 1 }} disabled={offline}
        onPress={() => router.push({ pathname: "/meal-builder", params: { plan: plan.id } })} />
      <Action label="Bỏ lưu" tone="danger" style={{ flexGrow: 1 }} disabled={offline} onPress={() => setAsking(true)} />
    </View>
  );
}

const styles = StyleSheet.create({
  name: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 20, marginTop: 2, marginBottom: 18 },
  form: { gap: 12, marginHorizontal: 20, marginBottom: 18 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
