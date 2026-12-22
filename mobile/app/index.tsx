import type { Today } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import NotebookPen from "lucide-react-native/icons/notebook-pen";
import TrendingUp from "lucide-react-native/icons/trending-up";
import Utensils from "lucide-react-native/icons/utensils";
import ScanLine from "lucide-react-native/icons/scan-line";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { NotificationBell } from "../src/notifications/NotificationBell";
import { color, radius, space, type } from "../src/theme";
import { Action, Notice, Page } from "../src/ui/controls";
import { fullDate, shiftDateKey } from "../src/ui/dates";
import { useVietnamToday } from "../src/ui/useVietnamToday";
import { layout, QueryContent } from "../src/ui/QueryContent";
import { FitnessWelcome } from "../src/ui/Tracking";
import { LibraryShortcuts } from "../src/ui/LibraryShortcuts";

const onboarding = {
  never_coached: {
    badge: "Chưa đăng ký",
    title: "Bắt đầu hành trình với Huấn Luyện Viên",
    description: "Bạn chưa có gói huấn luyện. Khi gói được kích hoạt, kế hoạch tập luyện và dinh dưỡng mỗi ngày sẽ xuất hiện tại đây.",
    steps: [],
  },
  pending: {
    badge: "Đang xử lý",
    title: "Gói huấn luyện đang chờ xác nhận",
    description: "HT Coaching đang kiểm tra gói tập của bạn. Bảng theo dõi sẽ tự động mở khi gói được duyệt.",
    steps: ["Đã đăng ký gói huấn luyện", "Đang xác nhận gói", "Phân công HLV và mở bảng theo dõi"],
  },
  assignment_required: {
    badge: "Sắp hoàn tất",
    title: "Đang phân công huấn luyện viên",
    description: "Gói của bạn đã được duyệt. HT Coaching đang phân công huấn luyện viên phù hợp cho bạn.",
    steps: ["Đã đăng ký gói huấn luyện", "Đã xác nhận gói", "Đang phân công HLV cá nhân"],
  },
};
const unavailable = {
  badge: "Chưa sẵn sàng",
  title: "Bảng theo dõi chưa sẵn sàng",
  description: "Vui lòng thử lại sau hoặc liên hệ HT Coaching để được hỗ trợ.",
  steps: [],
};

function Onboarding({ status }: Today["eligibility"]) {
  const info = status === "active" || status === "inactive" ? unavailable : onboarding[status];
  return (
    <View style={layout.card}>
      <Text style={layout.accent}>{info.badge}</Text>
      <Text style={type.title} accessibilityRole="header">{info.title}</Text>
      <Text style={type.body}>{info.description}</Text>
      {info.steps.map((step, index) => <Text key={step} style={type.small}>{index + 1}. {step}</Text>)}
    </View>
  );
}

function Overview({ day }: { day: Today }) {
  if (!day.capabilities.canViewSources) return (
    <>
      <Onboarding status={day.eligibility.status} />
      {day.eligibility.status === "never_coached" && <FitnessWelcome />}
    </>
  );

  const self = day.accessMode === "self_managed";
  const schedule = day.nextSchedule;
  const { completionPercent, dayStatus, moduleProgress } = day.summary;
  const { training, nutrition, journal } = moduleProgress;
  const status = {
    not_started: "Chưa bắt đầu", in_progress: "Đang thực hiện", completed: "Đã hoàn thành",
    submitted: self ? "Đã lưu" : "Đã gửi HLV", rest_day: "Ngày nghỉ", unavailable: "Đang cập nhật",
  };
  const sections = [
    {
      title: "Lịch & bài tập", Icon: Dumbbell, hidden: self,
      description: "Huấn luyện, giáo án và điểm danh.",
      label: "Mở lịch tập trong tuần",
      open: () => router.push({ pathname: "/training-schedule", params: { dateKey: day.dateKey } }),
      detail: schedule ? schedule.startTime + " · " + schedule.exerciseType
        : training.percent === null ? "Không có nhiệm vụ" : "Tiến độ tập luyện " + training.percent + "%",
    },
    {
      title: "Dinh dưỡng", Icon: Utensils, description: "Xem thực đơn và ghi lại bữa ăn.",
      label: "Mở bữa ăn trong ngày",
      open: () => router.push({ pathname: "/meals", params: { dateKey: day.dateKey } }),
      detail: nutrition.percent === null ? "Chưa có thực đơn áp dụng" : "Tiến độ thực đơn " + nutrition.percent + "%",
    },
    {
      title: "Nhật ký & thói quen", Icon: NotebookPen,
      label: "Mở nhật ký và thói quen",
      open: () => router.push({ pathname: "/journal", params: { dateKey: day.dateKey } }),
      description: self ? "Sức khỏe, thói quen và số đo tuần." : "Sức khỏe, thói quen và báo cáo tuần.",
      detail: journal.percent === null ? "Chưa có nhật ký" : "Nhật ký: " + journal.percent + "% hoàn thành",
    },
    {
      title: "Tiến trình cơ thể", Icon: TrendingUp,
      description: "Số đo cơ thể, mức độ thực hiện và xu hướng.",
      label: "Mở tiến trình cơ thể",
      open: () => router.push("/progress"),
      detail: "Xem biểu đồ và lịch sử",
    },
  ];

  return (
    <>
      {day.eligibility.status === "inactive" && (
        <Text style={type.body}>Gói huấn luyện hiện không hoạt động. Bạn vẫn có thể xem dữ liệu lịch sử của chính mình.</Text>
      )}
      {day.partialErrors.length > 0 && (
        <Notice>Một phần dữ liệu đang tạm gián đoạn. Bạn có thể kéo xuống để thử lại.</Notice>
      )}
      <View style={[layout.card, styles.next]}>
        <Text style={layout.accent} accessibilityRole="header">Việc tiếp theo</Text>
        <Text style={type.title}>{schedule ? schedule.exerciseType : "Hoàn thiện nhật ký trong ngày"}</Text>
        {schedule ? (
          <Text style={type.body}>{schedule.startTime}–{schedule.endTime}{schedule.notes && " · " + schedule.notes}</Text>
        ) : (
          <Text style={type.body}>{self
            ? "Ghi lại sức khỏe và thói quen hôm nay."
            : "Hôm nay chưa có lịch tập. Bạn có thể ghi lại sức khỏe và thói quen."}</Text>
        )}
        <View style={layout.row}>
          <Text style={type.label}>{status[dayStatus]}</Text>
          <Text style={layout.accent}>{completionPercent}%</Text>
        </View>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel="Hoàn thành trong ngày"
          accessibilityValue={{ min: 0, max: 100, now: completionPercent }}>
          <View style={[styles.bar, { width: `${completionPercent}%` }]} />
        </View>
      </View>
      <View style={layout.stack}>
        {sections.filter(section => !section.hidden).map(({ title, description, detail, Icon, open, label }) => (
          <Pressable key={title} onPress={open} accessible
            accessibilityRole="button" accessibilityLabel={label}
            style={({ pressed }) => [layout.card, styles.module, styles.actionable, pressed && styles.next]}>
            <Icon size={22} color={color.primary} />
            <View style={layout.fill}>
              <Text style={type.heading} accessibilityRole="header">{title}</Text>
              <Text style={type.small}>{description}</Text>
              <Text style={styles.detail}>{detail}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      {!self && <Text style={type.small}>Ghi kết quả từng bài trong giáo án sắp có trên app.</Text>}
    </>
  );
}

export default function TodayScreen() {
  const { session, profile, mealScanEnabled, assistantEnabled } = useMember();
  const today = useVietnamToday();
  const [selection, setSelection] = useState<string>();
  const key = selection ?? today;
  const query = useQuery({
    queryKey: ["today", profile.id, key],
    queryFn: () => session.customer.today(key),
  });
  const changeDay = (amount: number) => {
    const next = shiftDateKey(key, amount);
    setSelection(next === today ? undefined : next);
  };

  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}>
      <View style={layout.stack}>
        <View style={layout.row}>
          <Text style={[type.screen, layout.fill]} accessibilityRole="header">Tổng quan hôm nay</Text>
          <NotificationBell />
        </View>
        <LibraryShortcuts />
        {assistantEnabled && (
          <Action label="Trò chuyện với HT Assistant" onPress={() => router.push("/assistant")} />
        )}
        <Text style={type.label} accessibilityLiveRegion="polite">{fullDate.format(new Date(key + "T12:00:00+07:00"))}</Text>
        <Text style={type.small}>Xem lịch hoạt động hằng ngày theo giờ Việt Nam.</Text>
        <View style={layout.row}>
          <Action label="Trước" accessibilityLabel="Ngày trước" onPress={() => changeDay(-1)} />
          {key === today ? <Text style={layout.accent}>Hôm nay</Text>
            : <Action label="Về hôm nay" onPress={() => setSelection(undefined)} />}
          <Action label="Sau" accessibilityLabel="Ngày tiếp theo" onPress={() => changeDay(1)} />
        </View>
      </View>
      {mealScanEnabled && <Action label="Quét món ăn" icon={<ScanLine color={color.primary} size={20} />}
        onPress={() => router.push("/meal-scan")} />}
      <QueryContent query={query} loading="Đang tải kế hoạch trong ngày…">
        {day => <Overview day={day} />}
      </QueryContent>
    </Page>
  );
}

const styles = StyleSheet.create({
  next: { backgroundColor: color.subtle, gap: space.md },
  track: { height: 8, borderRadius: radius.sm, backgroundColor: color.surface, overflow: "hidden" },
  bar: { height: "100%", backgroundColor: color.primary },
  actionable: { borderColor: color.primary },
  module: { flexDirection: "row", gap: space.md },
  detail: { ...type.caption, color: color.primary, marginTop: space.sm },
});
