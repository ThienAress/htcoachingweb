import { todayParams, type CoachMealSummary } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import type { MealFilters } from "../api/coachMeals";
import { useMember } from "../auth/AuthGate";
import { Field } from "../meals/fields";
import { color, size, space, type } from "../theme";
import { Action, Page } from "../ui/controls";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { MealDetail } from "./MealDetail";
import { useMealAccessError } from "./mealAccess";
import { maskTime } from "./time";

const displayDay = (day: string) => day.split("-").reverse().join("/");

function MealCard({ item, open }: { item: CoachMealSummary; open: () => void }) {
  const status = item.isRead === null ? "" : item.isRead ? "Đã xem" : "Chưa xem";
  const meals = item.meals.join(" · ");
  const title = "Xem bữa ăn của " + item.clientName + " ngày " + displayDay(item.dateKey);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, status, meals].filter(Boolean).join(", ")}
      onPress={open} style={({ pressed }) => [layout.card, styles.card, pressed && styles.pressed]}>
      <View style={styles.content}>
        <Text style={type.label}>{item.clientName}</Text>
        <Text style={type.body}>{meals}</Text>
        {!!status && <Text style={item.isRead ? type.small : layout.accent}>{status}</Text>}
      </View>
      <ChevronRight size={20} color={color.secondary} />
    </Pressable>
  );
}

type ListProps = {
  page: number;
  filters: MealFilters;
  filter: (next: MealFilters) => void;
  setPage: (page: number) => void;
  open: (id: string) => void;
};

function MealList({ page, filters, filter, setPage, open }: ListProps) {
  const { profile, session } = useMember();
  const [input, setInput] = useState(filters.dateKey ? displayDay(filters.dateKey) : "");
  const dateKey = input.split("/").reverse().join("-");
  const valid = todayParams.safeParse({ dateKey }).success;
  const query = useQuery({
    queryKey: ["coach-meals", profile.id, "list", page, filters],
    queryFn: () => session.coachMeals.feed(page, filters),
    networkMode: "always",
  });
  useMealAccessError(query.error);
  const client = filters.clientId && !query.isError ? query.data?.items[0]?.clientName : undefined;
  const filtered = !!(filters.clientId || filters.dateKey);
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <Text style={type.screen} accessibilityRole="header">Bữa ăn khách</Text>
      <View style={layout.stack}>
        <Field label="Ngày (ngày/tháng/năm)" value={input} placeholder="Tất cả các ngày"
          keyboardType="number-pad" maxLength={10} onChangeText={text => setInput(maskTime(text, "/"))} />
        <View style={layout.row}>
          <Action label="Lọc theo ngày" disabled={!valid || dateKey === filters.dateKey}
            onPress={() => filter({ ...filters, dateKey })} />
          {(filtered || !!input) && <Action label="Xoá bộ lọc" onPress={() => { setInput(""); filter({}); }} />}
        </View>
        {filters.clientId && <Text style={layout.accent}>{client || "Đang lọc theo khách"}</Text>}
      </View>
      <QueryContent query={query} loading="Đang tải bữa ăn khách…">
        {({ items, total, limit }) => (
          <>
            {!items.length && (
              <Text style={type.body}>{filtered || page > 1 ? "Không có báo cáo phù hợp." : "Chưa có báo cáo bữa ăn."}</Text>
            )}
            {items.map((item, index) => (
              <View key={item.id} style={layout.stack}>
                {item.dateKey !== items[index - 1]?.dateKey &&
                  <Text style={type.heading} accessibilityRole="header">{displayDay(item.dateKey)}</Text>}
                <MealCard item={item} open={() => open(item.id)} />
              </View>
            ))}
            <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} onPage={setPage} disabled={query.isFetching} />
          </>
        )}
      </QueryContent>
    </Page>
  );
}

export function MealFeed() {
  const { profile, mealFeedEnabled } = useMember();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<MealFilters>({});
  const [selected, setSelected] = useState<string>();
  useEffect(() => {
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void cache.invalidateQueries({ queryKey: ["coach-meals", profile.id] });
    });
    return () => listener.remove();
  }, [cache, profile.id]);
  function filter(next: MealFilters) {
    setFilters(next);
    setPage(1);
    setSelected(undefined);
  }
  if (!mealFeedEnabled) return null;
  if (selected) return (
    <MealDetail key={selected} journalId={selected} close={() => setSelected(undefined)}
      byClient={clientId => filter({ clientId })} />
  );
  return <MealList page={page} filters={filters} filter={filter} setPage={setPage} open={setSelected} />;
}

const styles = StyleSheet.create({
  card: { minHeight: size.touch, flexDirection: "row", alignItems: "center" },
  content: { flex: 1, gap: space.xs },
  pressed: { backgroundColor: color.muted },
});
