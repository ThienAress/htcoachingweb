import type { Today } from "@htcoaching/contracts";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import BookOpen from "lucide-react-native/icons/book-open";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import MessageCircle from "lucide-react-native/icons/message-circle";
import Target from "lucide-react-native/icons/target";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../src/auth/AuthGate";
import { useMyContracts, WaitingContracts } from "../src/contracts/myContracts";
import { NotificationBell } from "../src/notifications/NotificationBell";
import { type, useTheme } from "../src/theme";
import { Barbell, TaskDisc, tasks } from "../src/today/Barbell";
import { Overview, ScanShortcut, Shortcuts } from "../src/today/Overview";
import { readable, ReadStatus, sessionRead } from "../src/ui/Catalog";
import { Page } from "../src/ui/controls";
import { dayTitle } from "../src/ui/dates";
import { ListRow, Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { DayControls, WeekStrip } from "../src/ui/WeekStrip";
import { useVietnamToday } from "../src/ui/useVietnamToday";
import { useWeekCounts } from "../src/today/useWeekCounts";

function Onboarding({ status }: Today["eligibility"]) {
  const c = useTheme();
  const { assistantEnabled } = useMember();
  if (status === "never_coached") {
    return (
      <>
        <Sheet>
          <ListRow title="Tính TDEE" hint="Biết mình cần bao nhiêu calo mỗi ngày"
            leading={<Target size={24} color={c.primary} />} onPress={() => router.push("/tdee")} />
          <ListRow title="Xem công thức" hint="Tìm món và xem cách nấu" label="Công thức nấu ăn" divider
            leading={<BookOpen size={24} color={c.primary} />} onPress={() => router.navigate("/recipes")} />
          <ListRow title="Xem bài tập" hint="Có hình hướng dẫn từng động tác" label="Hệ thống bài tập" divider
            leading={<Dumbbell size={24} color={c.primary} />} onPress={() => router.navigate("/exercises")} />
          {assistantEnabled && <ListRow title="Hỏi Trợ lý HT" hint="Giải đáp về tập luyện và ăn uống" label="Trò chuyện với HT Assistant" divider
            leading={<MessageCircle size={24} color={c.primary} />} onPress={() => router.push("/assistant")} />}
        </Sheet>
        <Text style={[type.body, { color: c.secondary }]}>
          Đã có gói huấn luyện mà không thấy lịch tập? Nhắn HLV để kiểm tra tài khoản.
        </Text>
      </>
    );
  }
  const assigned = status === "assignment_required";
  return (
    <>
      {assigned || status === "pending" ? (
        <Sheet>
          <ListRow title="Đã đăng ký gói" leading={<TaskDisc done />} />
          <ListRow title="HT Coaching xác nhận gói" hint={assigned ? "Đã xác nhận" : "Đang xử lý"}
            leading={<TaskDisc done={assigned} />} divider />
          <ListRow title="Phân công HLV, mở lịch tập" hint="Ứng dụng tự mở khi xong"
            leading={<TaskDisc done={false} />} divider />
        </Sheet>
      ) : (
        <Text style={type.body}>Bảng theo dõi chưa sẵn sàng. Vui lòng thử lại sau hoặc liên hệ HT Coaching để được hỗ trợ.</Text>
      )}
      <Shortcuts />
    </>
  );
}

export default function TodayScreen() {
  const { session, profile } = useMember();
  const c = useTheme();
  const today = useVietnamToday();
  const [selection, setSelection] = useState<string>();
  const key = selection ?? today;
  const query = useQuery({
    ...sessionRead, queryKey: ["today", profile.id, key],
    queryFn: () => session.customer.today(key),
  });
  const day = readable(query);
  const contracts = useMyContracts();
  const counts = useWeekCounts(profile.id);
  const dates = { dateKey: key, today, onChange: (next: string) => setSelection(next === today ? undefined : next) };
  const locked = day && !day.capabilities.canViewSources;
  const progress = day && tasks(day);
  const remaining = progress ? progress.total - progress.done : 0;
  const headline = progress?.empty ? "Chưa có dữ liệu trong ngày" : remaining
    ? "Còn " + remaining + " việc là đủ\u00a0tạ" : "Đủ tạ rồi";
  const status = day?.eligibility.status;
  const pending = status === "pending" || status === "assignment_required";
  const welcome = status === "never_coached" ? "Bắt đầu với phần miễn phí"
    : status === "assignment_required" ? "Đang phân công HLV" : "Gói đang được xác nhận";
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => {
      void query.refetch();
      void contracts.refetch();
    }} hero={(
      <View style={styles.hero}>
        <View style={[styles.greeting, locked && { paddingBottom: 2 }]}>
          <View style={{ flex: 1 }}>
            {!locked && <Text accessibilityLiveRegion="polite" style={[type.body, { fontSize: 14, color: c.onInk }]}>
              {dayTitle.format(new Date(key + "T12:00:00+07:00"))}
            </Text>}
            <Text style={locked ? [type.body, { color: c.onInk }] : [type.label, { fontSize: 17, lineHeight: 24, color: c.white }]}>
              {profile.name ? "Chào " + profile.name : "Xin chào"}
            </Text>
          </View>
          {!locked && <NotificationBell ink />}
        </View>
        {locked ? (
          <>
            {(pending || status === "never_coached") && <Text style={[type.screen, styles.welcome, { color: c.white }]}
              accessibilityRole="header">{welcome}</Text>}
            <Barbell done={status === "assignment_required" ? 2 : pending ? 1 : 0} total={3} />
          </>
        ) : (
          <>
            <WeekStrip {...dates} ink counts={counts} />
            {progress ? (
              <>
                <Text style={[type.screen, styles.headline, { color: c.white }]} accessibilityRole="header">{headline}</Text>
                <Barbell done={progress.done} total={progress.total}
                  caption={progress.empty ? undefined : key === today ? "việc hôm nay" : "việc trong ngày"} />
              </>
            ) : query.isPending && (
              // Giữ chỗ lúc tải để nội dung bên dưới không nhảy xuống.
              <View aria-hidden>
                <Text style={[type.screen, styles.headline]}>{" "}</Text>
                <Barbell done={0} total={3} />
              </View>
            )}
          </>
        )}
      </View>
    )}>
      <View style={styles.body}>
        <WaitingContracts />
        <ReadStatus part query={query} loading="Đang tải kế hoạch trong ngày…" />
        {day ? locked ? <Onboarding status={day.eligibility.status} /> : <Overview day={day} /> : <Shortcuts />}
        <ScanShortcut />
        {!locked && <DayControls {...dates} />}
        {!locked && <Text style={type.small}>Xem lịch hoạt động hằng ngày theo giờ Việt Nam.</Text>}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: 24, paddingBottom: 26 },
  greeting: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  welcome: { paddingHorizontal: 20 },
  headline: { paddingHorizontal: 20, paddingTop: 22, textAlign: "center" },
  body: { paddingHorizontal: 16, paddingTop: 16, gap: 20 },
});
