import type { F1PlanMode, F1PredictionState } from "@htcoaching/contracts";
import { useQueryClient } from "@tanstack/react-query";
import ImageIcon from "lucide-react-native/icons/image";
import Pencil from "lucide-react-native/icons/pencil";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import TrendingUp from "lucide-react-native/icons/trending-up";
import { useState } from "react";
import { View } from "react-native";
import { userMessage } from "../api/client";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Loading, Notice, Page } from "../ui/controls";
import { shortDate } from "../ui/dates";
import { QueryContent } from "../ui/QueryContent";
import { Header, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { LoadFailure } from "../ui/LoadFailure";
import { TimeWarning } from "../workouts/TimeWarning";
import { openDesign } from "./designForm";
import { PlanChoice, SwitchPlan } from "./PlanChoice";
import { PredictionHero, PredictionView } from "./PredictionView";
import { useF1Read } from "./queries";
import { useGenerate } from "./useGenerate";
import { useF1Work } from "./work";

const blockers: Record<NonNullable<F1PredictionState["blocker"]>, string> = {
  intake: "Cần hoàn tất khảo sát của khách trước.",
  consent: "Khách chưa đồng ý để hệ thống phân tích dữ liệu. Hỏi khách rồi bật ở bước Đồng ý của khảo sát.",
  assessment: "Cần hoàn tất đánh giá thể chất của khách trước.",
  report: "Cần tạo phân tích tự động của khách trước.",
  review: "Phân tích cho thấy cần xem xét thêm tình trạng sức khỏe của khách. Xử lý các lưu ý rồi phân tích lại trước khi dự đoán.",
};

type Props = { id: string; message?: string; say: (text?: string) => void; leave: (next?: { report: true } | { stages: true }) => void };

/** Lộ trình và số đo dự kiến do máy chủ tính theo khung NASM, cùng cách tính với web. HLV chọn để hệ thống dựng hoặc tự thiết kế. */
export function Prediction({ id, message, say, leave }: Props) {
  const c = useTheme();
  const { session: { f1Customers }, profile } = useMember();
  const { setWork } = useF1Work();
  const cache = useQueryClient();
  const query = useF1Read([id, "prediction"], () => f1Customers.prediction(id));
  const design = useF1Read([id, "stage-design"], () => f1Customers.stageDesign(id));
  const [plan, setPlan] = useState<F1PlanMode>("system");
  const [switching, setSwitching] = useState(false);
  const { busy, error, run } = useGenerate([id, "prediction"], async request => {
    const state = await f1Customers.createPrediction(id, request);
    void design.refetch();
    return state;
  });
  const prediction = query.data?.prediction;
  const { open, mode } = design.data ?? {};
  const startDesign = () => {
    if (!open) return;
    say();
    setWork({ design: openDesign(id, open) });
  };
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => {
      if (busy) return;
      void query.refetch();
      void design.refetch();
    }}>
      <Header title="Dự đoán kết quả" backLabel="Hồ sơ khách F1" onBack={() => { if (!busy) leave(); }} />
      {prediction && <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 }}><PredictionHero prediction={prediction} /></View>}
      <Sheet one flat style={{ gap: 24 }}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải dự đoán…">
          {({ blocker, reportOutdated }) => {
            const again = !!prediction;
            const urgent = !again || prediction.outdated;
            const designing = !again && plan === "trainer" && !!open;
            const action = (
              <View style={{ gap: 12 }}>
                {error && <Notice>{userMessage(error)}</Notice>}
                {blocker ? <TimeWarning>{blockers[blocker]}</TimeWarning>
                  : reportOutdated && <TimeWarning>Khảo sát hoặc đánh giá đã thay đổi sau lần phân tích gần nhất. Nên phân tích lại trước khi dự đoán.</TimeWarning>}
                {(reportOutdated || blocker === "report" || blocker === "review") && (
                  <Action big label="Mở phân tích tự động" disabled={busy} onPress={() => leave({ report: true })} />
                )}
                {designing ? <Action big tone="primary" label="Bắt đầu thiết kế" onPress={startDesign} /> : <Action big tone={urgent ? "primary" : "secondary"} label={again ? "Dự đoán lại" : "Tạo dự đoán"} busy={busy} disabled={!!blocker}
                  onPress={() => run(again)}
                  icon={again ? <RefreshCw size={18} color={blocker ? c.secondary : urgent ? c.onPrimary : c.text} />
                    : <TrendingUp size={18} color={blocker ? c.secondary : c.onPrimary} />} />}
              </View>
            );
            if (!prediction && !blocker && design.isPending) return <Loading label="Đang tải cách dựng giai đoạn…" />;
            if (!prediction && design.data?.open) return (
              <>
                <PlanChoice customer={design.data.customer} value={plan} disabled={busy} choose={setPlan} />
                <Text style={type.small}>Sau này đổi cách dựng được một lần cho mỗi khách.</Text>
                {action}
              </>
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
                {!blocker && design.isError && (
                  <LoadFailure part error={design.error} title="Chưa tải được cách HLV tự thiết kế" spoken="Tải lại cách HLV tự thiết kế"
                    busy={design.isFetching} retry={() => { void design.refetch(); }} />
                )}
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
                  <Notice tone="warning">{"Khách đã mở thêm " + laterStages + " giai đoạn. Kết quả thực tế và các giai đoạn đó nằm ở Đánh giá cuối giai đoạn."}</Notice>
                )}
                <PredictionView prediction={prediction} adjusted={design.data?.adjusted} />
                <View style={{ gap: 12 }}>
                  <Action big tone={laterStages || !outdated ? "primary" : "secondary"} label="Đánh giá cuối giai đoạn" disabled={busy}
                    onPress={() => leave({ stages: true })} />
                  <Action big label="Ảnh giai đoạn 1" icon={<ImageIcon size={18} color={c.text} />} disabled={busy} onPress={() => setWork({ stagePhotos: 1 })} />
                  {open?.order === 1 && open.saved && <Action big label="Sửa thiết kế" icon={<Pencil size={18} color={c.text} />} onPress={startDesign} />}
                  {!!mode?.switchFrom && (
                    <Action big label="Đổi cách dựng" icon={<RefreshCw size={18} color={c.text} />} disabled={busy} onPress={() => { say(); setSwitching(true); }} />
                  )}
                  {mode?.locked && (
                    <Text style={type.small}>
                      {"Các giai đoạn sau " + (mode.current === "system" ? "do hệ thống dựng" : "do bạn tự thiết kế") + ". Khách này đã đổi cách dựng một lần nên không đổi thêm được."}
                    </Text>
                  )}
                </View>
                <Text style={type.small}>
                  Dự đoán ngày {shortDate.format(new Date(createdAt))}. Đây là ước tính tham khảo. Kết quả thực tế phụ thuộc vào mức tuân thủ tập luyện,
                  dinh dưỡng, giấc ngủ và cơ địa từng người.
                </Text>
                {locked ? !open && <Text style={type.small}>Lộ trình này đã được chỉnh hoặc đánh giá nên không tạo lại được.</Text> : !outdated && action}
              </>
            );
          }}
        </QueryContent>
      </Sheet>
      {switching && design.data && (
        <SwitchPlan id={id} state={design.data} close={() => setSwitching(false)} switched={(state, text) => {
          setSwitching(false);
          cache.setQueryData(["f1-customers", profile.id, id, "stage-design"], state);
          say(text);
        }} />
      )}
    </Page>
  );
}
