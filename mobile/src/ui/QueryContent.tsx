import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { color, space, type } from "../theme";
import { Action, Loading } from "./controls";
import { LoadFailure } from "./LoadFailure";
import { Text } from "./Text";

type ResultProps<T> = {
  query: UseQueryResult<T>;
  loading: string;
  /** Phần còn lại của màn vẫn dùng được khi phần này chưa tải xong. */
  part?: boolean;
  children: (value: T) => ReactNode;
};

export function QueryContent<T>({ query, loading, part, children }: ResultProps<T>) {
  if (query.isPending) return <Loading label={loading} />;
  if (query.isError) {
    return <LoadFailure error={query.error} loading={loading} part={part} busy={query.isFetching} retry={() => { void query.refetch(); }} />;
  }
  return children(query.data);
}

type PageProps = {
  page: number;
  count: number;
  onPage: (page: number) => void;
  disabled?: boolean;
};

export function Pager({ page, count, onPage, disabled }: PageProps) {
  if (count <= 1 && page === 1) return null;
  return (
    <View style={layout.row}>
      <Action label="Trước" accessibilityLabel="Trang trước" disabled={disabled || page <= 1}
        onPress={() => onPage(page - 1)} />
      <Text style={type.small} accessibilityLiveRegion="polite">Trang {page} / {count}</Text>
      <Action label="Sau" accessibilityLabel="Trang sau" disabled={disabled || page >= count}
        onPress={() => onPage(page + 1)} />
    </View>
  );
}

export const layout = StyleSheet.create({
  row: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, justifyContent: "space-between",
  },
  card: {
    gap: space.sm, padding: space.lg, borderRadius: 20, backgroundColor: color.surface,
  },
  stack: { gap: space.md },
  accent: { ...type.label, color: color.primary },
  fill: { flex: 1 },
});
