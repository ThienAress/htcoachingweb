import type { UseQueryResult } from "@tanstack/react-query";
import { Image, type ImageProps } from "expo-image";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, userMessage } from "../api/client";
import { size, type, useTheme } from "../theme";
import { Action, Loading, Notice } from "./controls";
import { useContentBottom } from "./insets";
import { layout, Pager } from "./QueryContent";
import { Header } from "./Surfaces";
import { Text } from "./Text";

// Chỉ giữ bản đã xem trong RAM của phiên. Lỗi quyền hoặc nội dung bị gỡ phải ẩn bản cũ.
export const sessionRead = { networkMode: "always", gcTime: 5 * 60_000 } as const;

type CatalogImageProps = Pick<ImageProps, "style" | "contentFit" | "accessibilityLabel"> & {
  uri?: string | null;
  fallback?: ReactNode;
};

export function CatalogImage({ uri, fallback, ...props }: CatalogImageProps) {
  const [failed, setFailed] = useState<string>();
  if (!uri || failed === uri) return fallback ?? null;
  return <Image {...props} source={{ uri }} cachePolicy="memory-disk" onError={() => setFailed(uri)} />;
}

export function readable<T>(query: UseQueryResult<T>) {
  if (!query.error || (query.error instanceof ApiError && query.error.status === 0)) return query.data;
}

type ReadStatusProps<T> = {
  query: UseQueryResult<T>;
  loading: string;
  errorTitle?: string;
  offlineHint?: string;
};

export function ReadStatus<T>({ query, loading, errorTitle, offlineHint }: ReadStatusProps<T>) {
  const c = useTheme();
  if (query.isPending) return <Loading label={loading} />;
  if (!query.error) return null;
  if (errorTitle && !readable(query)) {
    const offline = query.error instanceof ApiError && query.error.status === 0;
    return (
      <View style={styles.error}>
        <RotateCcw size={44} color={c.primary} />
        <Text accessibilityRole="header" style={[type.title, { textAlign: "center", marginTop: 8, color: c.text }]}>
          {errorTitle}
        </Text>
        <Text accessibilityRole="alert" style={[type.body, styles.message, { color: c.secondary }]}>
          {offline && offlineHint ? offlineHint : userMessage(query.error)}
        </Text>
        <Action label="Thử lại" tone="primary" busy={query.isFetching} onPress={() => query.refetch()}
          style={{ minWidth: 180, alignSelf: "center", marginTop: 14 }} />
      </View>
    );
  }
  return (
    <View style={layout.stack}>
      <Notice>{readable(query) ? "Đang mất mạng. Bạn đang xem dữ liệu đã tải." : userMessage(query.error)}</Notice>
      <Action label="Thử lại" busy={query.isFetching} onPress={() => query.refetch()} />
    </View>
  );
}

type Result<T> = { items: T[]; total: number; limit: number; page: number };
type CatalogProps<T extends { id: string }> = {
  title: string;
  empty: string;
  errorTitle?: string;
  query: UseQueryResult<Result<T>>;
  onRefresh?: () => void;
  controls?: ReactNode;
  gallery?: { actions?: ReactNode; feature: (item: T) => ReactElement };
  footer?: ReactNode;
  renderItem: (item: T) => ReactElement;
  onPage: (page: number) => void;
};

export function Catalog<T extends { id: string }>({
  title, empty, errorTitle, query, controls, footer, renderItem, onPage, onRefresh, gallery,
}: CatalogProps<T>) {
  const data = readable(query);
  const c = useTheme();
  const paddingBottom = useContentBottom();
  const { width, fontScale } = useWindowDimensions();
  const columns = gallery && Math.min(width, size.content) / fontScale >= 320 ? 2 : 1;
  const tileWidth = (Math.min(width, size.content) - 54) / 2;
  const list = useRef<FlatList<T>>(null);
  function changePage(page: number) {
    list.current?.scrollToOffset({ offset: 0, animated: false });
    onPage(page);
  }
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        ref={list} key={columns} numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.columns : undefined}
        data={gallery ? data?.items.slice(1) ?? [] : data?.items ?? []}
        keyExtractor={item => item.id}
        renderItem={({ item }) => gallery ? (
          <View style={columns > 1 ? { width: tileWidth } : styles.inset}>{renderItem(item)}</View>
        ) : <View style={styles.inset}>{renderItem(item)}</View>}
        contentContainerStyle={[styles.content, gallery && { gap: 20 }, { paddingBottom }]}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshing={query.isRefetching} onRefresh={onRefresh ?? (() => query.refetch())}
        ListHeaderComponent={(
          <>
            <Header title={title} actions={gallery?.actions} />
            {controls}
            {(query.isPending || query.error) && (
              <View style={[styles.inset, styles.status]}><ReadStatus query={query} loading="Đang tải danh sách…" errorTitle={errorTitle} /></View>
            )}
            {data && !data.items.length && (
              <Text style={[type.body, styles.inset, styles.status]} accessibilityLiveRegion="polite">{empty}</Text>
            )}
            {gallery && data?.items[0] && <View style={styles.inset}>{gallery.feature(data.items[0])}</View>}
          </>
        )}
        ListFooterComponent={(data || !gallery) ? (
          <View style={[layout.stack, styles.inset]}>
            {data && !!data.items.length && (gallery || data.total > data.limit) && (
              <Text style={type.small} accessibilityLiveRegion="polite">{data.total} kết quả</Text>
            )}
            {data && <Pager page={data.page} count={Math.max(1, Math.ceil(data.total / data.limit))}
              disabled={query.isFetching} onPage={changePage} />}
            {footer}
          </View>
        ) : undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  error: { alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 24 },
  message: { textAlign: "center", fontSize: 16, lineHeight: 24 },
  inset: { paddingHorizontal: 20 },
  status: { paddingTop: 8 },
  columns: { paddingHorizontal: 20, gap: 14 },
  content: { flexGrow: 1, width: "100%", alignSelf: "center", maxWidth: size.content },
});
