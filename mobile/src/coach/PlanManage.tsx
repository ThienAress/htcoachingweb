import type { CoachPlan } from "@htcoaching/contracts";
import { useMutation } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { Action, Notice } from "../ui/controls";
import { useOffline } from "../ui/useOffline";
import { useVietnamToday } from "../ui/useVietnamToday";
import { ConfirmSheet } from "./ConfirmSheet";
import { useMealAccessError } from "./mealAccess";
import { openPlan, type PlanDone } from "./planWork";

/** Nhân bản và xóa, dùng cho cả bản nháp lẫn giáo án đã giao. */
export function PlanManage({ plan, changed, disabled, done }: {
  plan: CoachPlan; changed: boolean; disabled: boolean; done: PlanDone;
}) {
  const { session: { coachPlans } } = useMember();
  const offline = useOffline();
  const today = useVietnamToday();
  const [asking, setAsking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  // Giữ một mã cho lần nhân bản này, để bấm lại sau khi mất mạng không tạo thêm bản nữa.
  const requestId = useRef("");
  const active = useRef(false);
  const onSettled = () => { active.current = false; };
  const copy = useMutation({
    networkMode: "always", onSettled,
    mutationFn: () => {
      requestId.current ||= randomUUID();
      return coachPlans.copy(plan.id, { clientRequestId: requestId.current, dateKey: today });
    },
    onSuccess: created => done("Đã nhân bản thành bản nháp mới. Hãy chọn ngày tập rồi gửi cho khách.", { work: openPlan(created) }),
  });
  const remove = useMutation({
    networkMode: "always", onSettled,
    mutationFn: async () => {
      try {
        await coachPlans.remove(plan.id);
      } catch (error) {
        // Lần xóa trước đã xong mà app chưa nhận được phản hồi.
        if (!(error instanceof ApiError && error.code === "WORKOUT_PLAN_NOT_FOUND")) throw error;
      }
    },
    onSuccess: () => done("Đã xóa giáo án " + plan.title + "."),
  });
  useMealAccessError(copy.error ?? remove.error);
  const busy = copy.isPending || remove.isPending;

  function run(mutation: typeof copy | typeof remove) {
    if (active.current || offline) return;
    active.current = true;
    mutation.mutate();
  }

  return (
    <View style={{ gap: 12 }}>
      {copy.error && <Notice>{userMessage(copy.error)}</Notice>}
      {blocked && changed && <Notice tone="warning">Hãy lưu thay đổi trước khi nhân bản.</Notice>}
      <View style={styles.row}>
        <Action label="Nhân bản" style={styles.item} disabled={disabled || offline || busy} busy={copy.isPending}
          onPress={() => {
            setBlocked(changed);
            if (!changed) run(copy);
          }} />
        <Action label="Xóa giáo án" tone="danger" style={styles.item} disabled={disabled || busy}
          onPress={() => { remove.reset(); setAsking(true); }} />
      </View>
      {asking && (
        <ConfirmSheet title={"Xóa giáo án " + plan.title + "?"} confirm="Xóa giáo án" cancel="Giữ lại" danger
          text={plan.status === "draft" ? "Bản nháp này sẽ mất hẳn." : "Giáo án, kết quả và phần trao đổi bên trong sẽ mất hẳn. Khách cũng không xem được nữa."}
          error={remove.error ? userMessage(remove.error) : offline ? "Đang mất mạng. Hãy kết nối lại để xóa." : undefined}
          busy={remove.isPending} disabled={offline} close={() => setAsking(false)} onConfirm={() => run(remove)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  item: { flexGrow: 1, flexBasis: 130, paddingHorizontal: 12 },
});
