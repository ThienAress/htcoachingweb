import { todayParams, type CoachMealSummary } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import { useEffect, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import type { MealFilters } from "../api/coachMeals";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Page } from "../ui/controls";
import { Chip, Input } from "../ui/Inputs";
import { Pager, QueryContent } from "../ui/QueryContent";
import { BottomSheet, Header, IconButton } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { displayDay } from "../workouts/labels";
import { MealCard } from "./MealCard";
import { MealDetail } from "./MealDetail";
import { useMealAccessError } from "./mealAccess";
import { SheetTitle } from "./SheetTitle";
import { maskTime } from "./time";

function DaySheet({ dateKey, apply, close }: { dateKey?: string; apply: (day: string) => void; close: () => void }) {
  const [input, setInput] = useState(dateKey ? displayDay(dateKey) : "");
  const day = input.split("/").reverse().join("-");
  const valid = todayParams.safeParse({ dateKey: day }).success;
  return (
    <BottomSheet label="Xem bữa ăn theo ngày" close={close}>
      <SheetTitle title="Xem theo ngày" closeLabel="Đóng chọn ngày" onClose={close} />
      <Input label="Ngày" accessibilityLabel="Ngày (ngày/tháng/năm)" value={input} placeholder="ngày/tháng/năm"
        keyboardType="number-pad" maxLength={10} onChangeText={text => setInput(maskTime(text, "/"))} />
      <Action big label="Lọc theo ngày" tone="primary" disabled={!valid || day === dateKey} onPress={() => apply(day)} />
    </BottomSheet>
  );
}

type ListProps = {
  page: number;
  filters: MealFilters;
  filter: (next: MealFilters) => void;
  setPage: (page: number) => void;
  open: (item: CoachMealSummary) => void;
};

function MealList({ page, filters, filter, setPage, open }: ListProps) {
  const { profile, session } = useMember();
  const c = useTheme();
  const today = useVietnamToday();
  const [choosing, setChoosing] = useState(false);
  const { clientId, dateKey, unread } = filters;
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["coach-meals", profile.id, "list", page, filters],
    queryFn: () => session.coachMeals.feed(page, filters),
    networkMode: "always",
  });
  useMealAccessError(query.error);
  const data = query.isError ? undefined : query.data;
  const waiting = clientId || dateKey ? undefined : data?.unread;
  useEffect(() => {
    if (waiting !== undefined) cache.setQueryData(["coach-meals", profile.id, "unread"], waiting);
  }, [cache, profile.id, waiting]);
  const summary = [
    clientId && (data?.items[0]?.clientName ?? "một khách"), dateKey && "ngày " + displayDay(dateKey),
  ].filter(Boolean).join(", ");
  const empty = summary || page > 1 ? "Không có báo cáo phù hợp."
    : unread ? "Bạn đã xem hết báo cáo bữa ăn." : "Chưa có báo cáo bữa ăn.";
  return (
    <>
      <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
        <Header title="Bữa ăn khách" back={false} actions={(
          <IconButton label="Chọn ngày" selected={!!dateKey} onPress={() => setChoosing(true)}>
            <CalendarDays size={22} color={dateKey ? c.primary : c.text} />
          </IconButton>
        )} />
        <View style={styles.body}>
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Lọc báo cáo">
            <Chip label={"Chưa xem" + (data ? ", " + data.unread : "")} selected={!!unread}
              onPress={() => filter({ ...filters, unread: true })} />
            <Chip label="Tất cả" selected={!unread} onPress={() => filter({ clientId, dateKey })} />
          </View>
          {!!summary && (
            <View style={styles.filter}>
              <Text style={[type.label, styles.summary, { color: c.primary }]}>Đang xem {summary}</Text>
              <Action small label="Xoá bộ lọc" style={{ backgroundColor: c.surface }} onPress={() => filter({})} />
            </View>
          )}
          <QueryContent query={query} loading="Đang tải bữa ăn khách…">
            {({ items, total, limit }) => (
              <>
                {!items.length && <Text style={[type.body, { paddingHorizontal: 4 }]}>{empty}</Text>}
                {items.map(item => <MealCard key={item.id} item={item} today={today} open={() => open(item)} />)}
                <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} onPage={setPage} disabled={query.isFetching} />
              </>
            )}
          </QueryContent>
        </View>
      </Page>
      {choosing && <DaySheet dateKey={dateKey} close={() => setChoosing(false)} apply={day => {
        setChoosing(false);
        filter({ ...filters, dateKey: day });
      }} />}
    </>
  );
}

export function MealFeed() {
  const { profile, mealFeedEnabled } = useMember();
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<MealFilters>({});
  const [selected, setSelected] = useState<CoachMealSummary>();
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
    <MealDetail key={selected.id} report={selected} close={() => setSelected(undefined)}
      byClient={clientId => filter({ clientId })} />
  );
  return <MealList page={page} filters={filters} filter={filter} setPage={setPage} open={setSelected} />;
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingHorizontal: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 4 },
  filter: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  summary: { flexShrink: 1 },
});
