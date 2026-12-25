import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Sparkles from "lucide-react-native/icons/sparkles";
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
import { useF1Read } from "./queries";
import { ReportHero, ReportView } from "./ReportView";
import { useGenerate } from "./useGenerate";

/** Phân tích do máy chủ tạo theo bộ luật NASM. App chỉ hiển thị. */
export function Report({ id, close }: { id: string; close: () => void }) {
  const c = useTheme();
  const { session: { f1Customers } } = useMember();
  const query = useF1Read([id, "report"], () => f1Customers.report(id));
  const { busy, error, run } = useGenerate([id, "report"], request => f1Customers.createReport(id, request));
  const report = query.data?.report;
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => { if (!busy) void query.refetch(); }}>
      <Header title="Phân tích tự động" backLabel="Hồ sơ khách F1" onBack={() => { if (!busy) close(); }} />
      {report && <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}><ReportHero report={report} /></View>}
      <Sheet one flat style={{ gap: 24 }}>
        <QueryContent query={query} loading="Đang tải phân tích…">
          {({ consented }) => {
            const again = !!report;
            const action = (
              <View style={{ gap: 12 }}>
                {error && <Notice>{userMessage(error)}</Notice>}
                {!consented && <TimeWarning>Khách chưa đồng ý để hệ thống phân tích dữ liệu. Hỏi khách rồi bật ở bước Đồng ý của khảo sát.</TimeWarning>}
                <Action big tone={again && !report.outdated ? "secondary" : "primary"} label={again ? "Phân tích lại" : "Tạo phân tích"} busy={busy}
                  disabled={!consented} onPress={() => run(again)}
                  icon={again ? <RefreshCw size={18} color={report.outdated && consented ? c.onPrimary : c.text} />
                    : <Sparkles size={18} color={consented ? c.onPrimary : c.secondary} />} />
              </View>
            );
            if (!report) return (
              <>
                <View style={{ gap: 8 }}>
                  <Text accessibilityRole="header" style={[type.title, { color: c.text }]}>Chưa có phân tích</Text>
                  <Text style={[type.body, { color: c.text }]}>
                    Hệ thống tổng hợp khảo sát và đánh giá thể chất theo bộ luật NASM, rồi đề xuất giai đoạn nên bắt đầu và các điểm cần lưu ý.
                  </Text>
                </View>
                {action}
              </>
            );
            return (
              <>
                {report.outdated && (
                  <>
                    <TimeWarning>Khảo sát hoặc đánh giá đã thay đổi sau lần phân tích này. Hãy phân tích lại để có kết quả mới.</TimeWarning>
                    {action}
                  </>
                )}
                <ReportView report={report} />
                <Text style={type.small}>
                  Phân tích ngày {shortDate.format(new Date(report.createdAt))}. Kết quả hỗ trợ HLV ra quyết định, không thay thế đánh giá chuyên môn.
                </Text>
                {!report.outdated && action}
              </>
            );
          }}
        </QueryContent>
      </Sheet>
    </Page>
  );
}
