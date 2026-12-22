import type { UseQueryResult } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { ApiError, userMessage } from "../api/client";
import { color, radius, space, type } from "../theme";
import { Action, Loading, Notice } from "./controls";
import { layout } from "./QueryContent";

export function TrackingHeader({ title }: { title: string }) {
  return (
    <View style={layout.row}>
      <Text accessibilityRole="header" style={[type.screen, layout.fill]}>{title}</Text>
      <Action label="Quay lại" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} />
    </View>
  );
}

export function PlanLink({ fitness = false }: { fitness?: boolean }) {
  const [failed, setFailed] = useState(false);
  const url = "https://htcoachingweb.io.vn/" + (fitness ? "?plan=fitness-plus" : "") + "#pricing";
  return (
    <>
      <Action label={fitness ? "Xem gói HT Fitness+" : "Xem gói huấn luyện"} tone="primary" onPress={() => {
        setFailed(false);
        void Linking.openURL(url).catch(() => setFailed(true));
      }} />
      {failed && <Notice>Chưa mở được trang gói tập. Vui lòng thử lại.</Notice>}
    </>
  );
}

export function FitnessWelcome() {
  return (
    <View style={layout.card}>
      <Text style={type.heading} accessibilityRole="header">Bắt đầu hành trình tập luyện của bạn</Text>
      <Text style={type.body}>HT Fitness+ giúp bạn tự theo dõi khi muốn chủ động lịch tập.</Text>
      <Text style={type.small}>Tự đánh giá và kiểm tra thể lực an toàn</Text>
      <Text style={type.small}>Lên thực đơn, quét món ăn và ghi nhanh bữa ăn</Text>
      <Text style={type.small}>Ghi sức khỏe, thói quen và số đo tuần của bạn</Text>
      <Text style={type.small}>Theo dõi cân nặng và số đo qua biểu đồ</Text>
      <PlanLink fitness />
    </View>
  );
}

type ResultProps<T> = {
  query: UseQueryResult<T>;
  loading: string;
  children: (value: T) => ReactNode;
};

export function TrackingResult<T>({ query, loading, children }: ResultProps<T>) {
  if (query.isPending) return <Loading label={loading} />;
  const error = query.error instanceof ApiError ? query.error : null;
  const denied = error?.status === 401 || error?.status === 403;
  const needsPlan = error?.status === 403 && error.code.endsWith("_ENTITLEMENT_REQUIRED");
  // Khi làm mới gặp lỗi kết nối, giữ biểu mẫu đang nhập. Thu hồi quyền thì ẩn cả bản đã lưu trong bộ nhớ.
  return (
    <>
      {query.isError && (
        <View style={layout.stack}>
          {needsPlan && <Text style={type.heading} accessibilityRole="header">Chưa có gói huấn luyện</Text>}
          <Notice>{userMessage(query.error)}</Notice>
          {needsPlan && <PlanLink />}
          <Action label="Thử lại" busy={query.isFetching} onPress={() => { void query.refetch(); }} />
        </View>
      )}
      {!denied && query.data !== undefined && children(query.data)}
    </>
  );
}

export function Meter({ label, percent }: { label: string; percent: number | null }) {
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={percent === null ? { text: "Chưa có dữ liệu" } : { min: 0, max: 100, now: percent }}>
      <View style={[styles.fill, { width: `${percent ?? 0}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: space.sm, backgroundColor: color.muted, borderRadius: radius.sm, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: color.primary },
});
