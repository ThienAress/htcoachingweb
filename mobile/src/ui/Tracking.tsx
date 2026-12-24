import type { UseQueryResult } from "@tanstack/react-query";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError } from "../api/client";
import { space, type, useTheme } from "../theme";
import { Action, Loading } from "./controls";
import { LoadFailure } from "./LoadFailure";
import { layout } from "./QueryContent";
import { Text } from "./Text";

export function TrackingHeader({ title }: { title: string }) {
  return (
    <View style={layout.row}>
      <Text accessibilityRole="header" style={[type.screen, layout.fill]}>{title}</Text>
      <Action label="Quay lại" onPress={() => router.canGoBack() ? router.back() : router.replace("/")} />
    </View>
  );
}

type ResultProps<T> = {
  query: UseQueryResult<T>;
  loading: string;
  /** Phần còn lại của màn vẫn dùng được khi phần này chưa tải xong. */
  part?: boolean;
  children: (value: T) => ReactNode;
};

export function TrackingResult<T>({ query, loading, part, children }: ResultProps<T>) {
  if (query.isPending) return <Loading label={loading} />;
  const error = query.error instanceof ApiError ? query.error : null;
  const denied = error?.status === 401 || error?.status === 403;
  const needsPlan = error?.status === 403 && error.code.endsWith("_ENTITLEMENT_REQUIRED");
  const shown = !denied && query.data !== undefined;
  // Khi làm mới gặp lỗi kết nối, giữ biểu mẫu đang nhập. Thu hồi quyền thì ẩn cả bản đã lưu trong bộ nhớ.
  return (
    <>
      {query.isError && (
        <LoadFailure error={query.error} loading={loading} title={needsPlan ? "Chưa có gói huấn luyện" : undefined} part={part}
          loadedAt={shown ? query.dataUpdatedAt : undefined} busy={query.isFetching} retry={() => { void query.refetch(); }} />
      )}
      {shown && children(query.data!)}
    </>
  );
}

export function Meter({ label, percent }: { label: string; percent: number | null }) {
  const c = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: c.muted }]} accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={percent === null ? { text: "Chưa có dữ liệu" } : { min: 0, max: 100, now: percent }}>
      <View style={[styles.fill, { width: `${percent ?? 0}%`, backgroundColor: c.brand }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: space.sm, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
});
