import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { userMessage } from "../api/client";
import { color, radius, space, type } from "../theme";
import { Action, Loading, Notice } from "./controls";

type ResultProps<T> = {
  query: UseQueryResult<T>;
  loading: string;
  children: (value: T) => ReactNode;
};

export function QueryContent<T>({ query, loading, children }: ResultProps<T>) {
  if (query.isPending) return <Loading label={loading} />;
  if (query.isError) {
    return (
      <>
        <Notice>{userMessage(query.error)}</Notice>
        <Action label="Thử lại" busy={query.isFetching} onPress={() => { void query.refetch(); }} />
      </>
    );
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
    gap: space.sm, padding: space.lg, borderRadius: radius.lg,
    borderWidth: 1, borderColor: color.border, backgroundColor: color.surface,
  },
  stack: { gap: space.md },
  accent: { ...type.label, color: color.primary },
  fill: { flex: 1 },
});
