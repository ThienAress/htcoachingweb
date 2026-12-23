import type { F1PhaseReviews } from "@htcoaching/contracts";
import { useState } from "react";
import { View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { vietnamDateKey } from "../ui/dates";
import { Segments } from "../ui/Inputs";
import { amount } from "../ui/Nutrition";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { TimeWarning } from "../workouts/TimeWarning";
import { useF1Read } from "./queries";
import { phaseNames } from "./reportLabels";
import { Hero } from "./ReportView";
import { openReview } from "./stageForm";
import { openGoals } from "./StageGoals";
import { StageHero, StageView } from "./StageView";
import { useF1Work } from "./work";

const blockers: Record<NonNullable<F1PhaseReviews["blocker"]>, string> = {
  prediction: "Cần tạo dự đoán kết quả của khách trước, rồi mới đánh giá được từng giai đoạn.",
  sources: "Khảo sát, đánh giá hoặc phân tích của lộ trình này không còn đầy đủ. Hãy tạo lại dự đoán kết quả.",
};

/** Đánh giá cuối giai đoạn: ghi kết quả thực tế, cập nhật mục tiêu, rồi mở giai đoạn kế tiếp. */
export function Stages({ id, message, close }: { id: string; message?: string; close: () => void }) {
  const c = useTheme();
  const { session: { f1Customers } } = useMember();
  const { setWork } = useF1Work();
  const query = useF1Read([id, "phase-reviews"], () => f1Customers.phaseReviews(id));
  const [chosen, choose] = useState<string>();
  const reviews = query.data?.reviews ?? [];
  const review = reviews.find(({ order }) => String(order) === chosen) ?? reviews.at(-1);
  const upcoming = query.data?.next;
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <Header title="Đánh giá cuối giai đoạn" backLabel="Hồ sơ khách F1" onBack={close} />
      {(review || upcoming) && (
        <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}>
          {review ? <StageHero review={review} /> : (
            <Hero lead="Đang tập giai đoạn 1" title={phaseNames[upcoming!.phase]} text={"Kéo dài " + amount(upcoming!.weeks) + " tuần, khoảng " + upcoming!.planned + " buổi tập."} />
          )}
        </View>
      )}
      <Sheet one flat style={{ gap: 24 }}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải các giai đoạn…">
          {({ blocker, next, edit, goals, designOnWeb }) => (
            <>
              {blocker && <TimeWarning>{blockers[blocker]}</TimeWarning>}
              {!blocker && !review && (
                <View style={{ gap: 8 }}>
                  <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Chưa có lần đánh giá nào</Text>
                  <Text style={[type.body, { color: c.text }]}>
                    Khi khách tập xong giai đoạn 1, bạn đo lại số đo, test lại các bài và ghi mức tuân thủ. Hệ thống chấm điểm rồi đề xuất giai đoạn kế tiếp.
                  </Text>
                </View>
              )}
              <View style={{ gap: 12 }}>
                {goals && !goals.confirmed && (
                  <>
                    <Text style={[type.body, { color: c.text }]}>
                      {"Cập nhật mục tiêu, sức khỏe và lối sống của khách để hệ thống dựng giai đoạn " + goals.order + "."}
                    </Text>
                    <Action big tone="primary" label="Cập nhật mục tiêu" accessibilityLabel={"Cập nhật mục tiêu giai đoạn " + goals.order}
                      onPress={() => setWork({ stageGoals: openGoals(id, goals) })} />
                  </>
                )}
                {designOnWeb && <Notice>{"Khách này theo lộ trình bạn tự thiết kế. Hãy thiết kế giai đoạn " + (reviews.length + 1) + " trên web."}</Notice>}
                {next && (
                  <Action big tone="primary" label={"Đánh giá giai đoạn " + next.order}
                    onPress={() => setWork({ stageReview: openReview(id, next, vietnamDateKey()) })} />
                )}
                {edit && <Action big label={"Sửa kết quả giai đoạn " + edit.order} onPress={() => setWork({ stageReview: openReview(id, edit, vietnamDateKey()) })} />}
                {goals?.confirmed && <Action big label={"Sửa mục tiêu giai đoạn " + goals.order} onPress={() => setWork({ stageGoals: openGoals(id, goals) })} />}
              </View>
              {reviews.length > 1 && (
                <Segments label="Chọn giai đoạn đã đánh giá" value={String(review!.order)} onChange={choose}
                  options={reviews.map(({ order }) => [String(order), "Giai đoạn " + order] as const)} />
              )}
              {review && <StageView key={review.order} review={review} />}
            </>
          )}
        </QueryContent>
      </Sheet>
    </Page>
  );
}
