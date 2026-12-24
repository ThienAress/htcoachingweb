import type { F1PhaseReviews } from "@htcoaching/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useRef, useState } from "react";
import { View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { ConfirmSheet } from "../coach/ConfirmSheet";
import { useMealAccessError } from "../coach/mealAccess";
import { Lines } from "../selfAssessment/PlanSections";
import { type, useTheme } from "../theme";
import { Action } from "../ui/controls";
import { Text } from "../ui/Text";

/** Xóa giai đoạn mới nhất cùng lần đánh giá đã mở ra nó. Đây là cách duy nhất để sửa kết quả khi giai đoạn sau do HLV tự thiết kế. */
export function RemoveStage({ id, order, blocked, removed }: { id: string; order: number; blocked: boolean; removed: (message: string) => void }) {
  const c = useTheme();
  const { profile, session: { f1Customers } } = useMember();
  const cache = useQueryClient();
  const [asking, setAsking] = useState(false);
  const active = useRef(false);
  const before = "giai đoạn " + (order - 1);
  const label = "Xóa giai đoạn " + order;
  const kept = order === 2 ? "1" : order === 3 ? "1 và 2" : "1 tới " + (order - 1);
  const key = (part: string) => ["f1-customers", profile.id, id, part];
  const remove = useMutation({
    networkMode: "always",
    mutationFn: () => f1Customers.deletePhaseReview(id, order - 1),
    onSuccess: async (state: F1PhaseReviews) => {
      await cache.cancelQueries({ queryKey: key("phase-reviews") });
      cache.setQueryData(key("phase-reviews"), state);
      void cache.invalidateQueries({ queryKey: key("stage-design") });
      removed("Đã xóa giai đoạn " + order + "." + (state.next ? " Đánh giá lại " + before + " để mở giai đoạn mới." : ""));
    },
    onSettled: () => { active.current = false; },
  });
  useMealAccessError(remove.error);
  return (
    <View style={{ gap: 8, borderTopWidth: 1, borderColor: c.border, paddingTop: 20 }}>
      <Action big tone="danger" label={label} icon={<Trash2 size={18} color={c.danger} />} onPress={() => { remove.reset(); setAsking(true); }} />
      <Text style={type.small}>Dùng khi nhập sai kết quả {before} hoặc muốn dựng lại giai đoạn {order}.</Text>
      {asking && (
        <ConfirmSheet danger title={label + "?"} text="Không khôi phục được. Hệ thống sẽ xóa:" confirm={label} cancel="Giữ lại" busy={remove.isPending}
          error={remove.error ? userMessage(remove.error) : undefined} close={() => setAsking(false)} onConfirm={() => {
            if (active.current) return;
            active.current = true;
            remove.mutate();
          }}>
          <Lines items={[
            "Kế hoạch và lịch tập giai đoạn " + order + ".", "Kết quả cuối " + before + " và mục tiêu đã cập nhật.", "Ảnh giai đoạn " + order + ", kể cả ảnh dự đoán AI.",
          ]} />
          <Text style={[type.body, { color: c.text }]}>{"Kế hoạch giai đoạn " + kept + " vẫn còn." + (blocked ? "" : " Bạn sẽ đánh giá lại " + before + ".")}</Text>
        </ConfirmSheet>
      )}
    </View>
  );
}
