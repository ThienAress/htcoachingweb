import type { F1PhaseReviews } from "@htcoaching/contracts";
import ImageIcon from "lucide-react-native/icons/image";
import { useState } from "react";
import { View } from "react-native";
import { userMessage } from "../api/client";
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
import { openDesign } from "./designForm";
import { useF1Read } from "./queries";
import { RemoveStage } from "./RemoveStage";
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
  const [removed, setRemoved] = useState("");
  const notice = removed || message;
  const reviews = query.data?.reviews ?? [];
  // Chỉ khách theo lộ trình HLV tự thiết kế mới cần đọc thêm phần này.
  const designing = !!query.data?.designOnWeb || reviews.some(({ next }) => next?.designed);
  const design = useF1Read([id, "stage-design"], () => f1Customers.stageDesign(id), designing);
  const open = design.data?.open;
  const review = reviews.find(({ order }) => String(order) === chosen) ?? reviews.at(-1);
  const upcoming = query.data?.next;
  return (
    // Xóa xong thì dựng lại màn, để HLV thấy ngay lời báo ở đầu màn.
    <Page key={removed} tab edge refreshing={query.isRefetching} onRefresh={() => {
      void query.refetch();
      if (designing) void design.refetch();
    }}>
      <Header title="Đánh giá cuối giai đoạn" backLabel="Hồ sơ khách F1" onBack={close} />
      {(review || upcoming) && (
        <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}>
          {review ? <StageHero review={review} /> : (
            <Hero lead="Đang tập giai đoạn 1" title={phaseNames[upcoming!.phase]} text={"Kéo dài " + amount(upcoming!.weeks) + " tuần, khoảng " + upcoming!.planned + " buổi tập."} />
          )}
        </View>
      )}
      <Sheet one flat style={{ gap: 24 }}>
        {!!notice && <Notice success>{notice}</Notice>}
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
                {designing && design.isError && (
                  <>
                    <Notice>{userMessage(design.error)}</Notice>
                    <Action label="Thử tải lại phần thiết kế" busy={design.isFetching} onPress={() => { void design.refetch(); }} />
                  </>
                )}
                {designOnWeb && !design.isError && (
                  <>
                    <Text style={[type.body, { color: c.text }]}>
                      {"Khách này theo lộ trình bạn tự thiết kế. Thiết kế giai đoạn " + (reviews.length + 1) + " để khách tập tiếp."}
                    </Text>
                    <Action big tone="primary" label={"Thiết kế giai đoạn " + (reviews.length + 1)} busy={design.isPending} disabled={!open}
                      onPress={() => { if (open) setWork({ design: openDesign(id, open) }); }} />
                  </>
                )}
                {next && (
                  <Action big tone="primary" label={"Đánh giá giai đoạn " + next.order}
                    onPress={() => setWork({ stageReview: openReview(id, next, vietnamDateKey()) })} />
                )}
                {!designOnWeb && open?.saved && (
                  <Action big label={"Sửa thiết kế giai đoạn " + open.order} onPress={() => setWork({ design: openDesign(id, open) })} />
                )}
                {edit && <Action big label={"Sửa kết quả giai đoạn " + edit.order} onPress={() => setWork({ stageReview: openReview(id, edit, vietnamDateKey()) })} />}
                {goals?.confirmed && <Action big label={"Sửa mục tiêu giai đoạn " + goals.order} onPress={() => setWork({ stageGoals: openGoals(id, goals) })} />}
              </View>
              {reviews.length > 1 && (
                <Segments label="Chọn giai đoạn đã đánh giá" value={String(review!.order)} onChange={choose}
                  options={reviews.map(({ order }) => [String(order), "Giai đoạn " + order] as const)} />
              )}
              {review && <StageView key={review.order} review={review} adjusted={design.data?.adjusted} />}
              {review?.next && (
                <Action big label={"Ảnh giai đoạn " + review.next.stage.order} icon={<ImageIcon size={18} color={c.text} />}
                  onPress={() => setWork({ stagePhotos: review.next!.stage.order })} />
              )}
              {review?.next && review === reviews.at(-1) && (
                <RemoveStage id={id} order={review.order + 1} blocked={!!blocker} removed={setRemoved} />
              )}
            </>
          )}
        </QueryContent>
      </Sheet>
    </Page>
  );
}
