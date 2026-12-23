import type { F1PredictionState } from "@htcoaching/contracts";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import TrendingUp from "lucide-react-native/icons/trending-up";
import { View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { TimeWarning } from "../workouts/TimeWarning";
import { PredictionHero, PredictionView } from "./PredictionView";
import { useF1Read } from "./queries";
import { useGenerate } from "./useGenerate";

const blockers: Record<NonNullable<F1PredictionState["blocker"]>, string> = {
  intake: "Cần hoàn tất khảo sát của khách trước.",
  consent: "Khách chưa đồng ý để hệ thống phân tích dữ liệu. Hỏi khách rồi bật ở bước Đồng ý của khảo sát.",
  assessment: "Cần hoàn tất đánh giá thể chất của khách trước.",
  report: "Cần tạo phân tích tự động của khách trước.",
  review: "Phân tích cho thấy cần xem xét thêm tình trạng sức khỏe của khách. Xử lý các lưu ý rồi phân tích lại trước khi dự đoán.",
};

/** Lộ trình và số đo dự kiến do máy chủ tính theo khung NASM, cùng cách tính với web. App chỉ hiển thị. */
export function Prediction({ id, close, openReport, openStages }: { id: string; close: () => void; openReport: () => void; openStages: () => void }) {
  const c = useTheme();
  const { session: { f1Customers } } = useMember();
  const query = useF1Read([id, "prediction"], () => f1Customers.prediction(id));
  const { busy, error, run } = useGenerate([id, "prediction"], request => f1Customers.createPrediction(id, request));
  const prediction = query.data?.prediction;
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { if (!busy) void query.refetch(); }}>
      <Header title="Dự đoán kết quả" backLabel="Hồ sơ khách F1" onBack={() => { if (!busy) close(); }} />
      {prediction && <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}><PredictionHero prediction={prediction} /></View>}
      <Sheet one flat style={{ gap: 24 }}>
        <QueryContent query={query} loading="Đang tải dự đoán…">
          {({ blocker, reportOutdated }) => {
            const again = !!prediction;
            const urgent = !again || prediction.outdated;
            const action = (
              <View style={{ gap: 12 }}>
                {error && <Notice>{userMessage(error)}</Notice>}
                {blocker ? <TimeWarning>{blockers[blocker]}</TimeWarning>
                  : reportOutdated && <TimeWarning>Khảo sát hoặc đánh giá đã thay đổi sau lần phân tích gần nhất. Nên phân tích lại trước khi dự đoán.</TimeWarning>}
                {(reportOutdated || blocker === "report" || blocker === "review") && (
                  <Action big label="Mở phân tích tự động" disabled={busy} onPress={openReport} />
                )}
                <Action big tone={urgent ? "primary" : "secondary"} label={again ? "Dự đoán lại" : "Tạo dự đoán"} busy={busy} disabled={!!blocker}
                  onPress={() => run(again)}
                  icon={again ? <RefreshCw size={18} color={blocker ? c.secondary : urgent ? c.onPrimary : c.text} />
                    : <TrendingUp size={18} color={blocker ? c.secondary : c.onPrimary} />} />
              </View>
            );
            if (!prediction) return (
              <>
                <View style={{ gap: 8 }}>
                  <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Chưa có dự đoán</Text>
                  <Text style={[type.body, { color: c.text }]}>
                    Hệ thống dựng lộ trình theo từng giai đoạn NASM và ước tính số đo của khách ở cuối mỗi giai đoạn.
                  </Text>
                </View>
                {action}
              </>
            );
            const { outdated, locked, laterStages, createdAt } = prediction;
            return (
              <>
                {outdated && !locked && (
                  <>
                    <TimeWarning>Hồ sơ hoặc phân tích của khách đã thay đổi sau lần dự đoán này. Hãy dự đoán lại để có lộ trình mới.</TimeWarning>
                    {action}
                  </>
                )}
                {laterStages > 0 && (
                  <Notice>{"Khách đã mở thêm " + laterStages + " giai đoạn. Kết quả thực tế và các giai đoạn đó nằm ở Đánh giá cuối giai đoạn."}</Notice>
                )}
                <PredictionView prediction={prediction} />
                <Action big tone={laterStages || !outdated ? "primary" : "secondary"} label="Đánh giá cuối giai đoạn" disabled={busy} onPress={openStages} />
                <Text style={type.small}>
                  Dự đoán ngày {shortDate.format(new Date(createdAt))}. Đây là ước tính tham khảo. Kết quả thực tế phụ thuộc vào mức tuân thủ tập luyện,
                  dinh dưỡng, giấc ngủ và cơ địa từng người.
                </Text>
                {locked ? <Text style={type.small}>Lộ trình này đã được chỉnh hoặc đánh giá nên không tạo lại được.</Text> : !outdated && action}
              </>
            );
          }}
        </QueryContent>
      </Sheet>
    </Page>
  );
}
