import type { CoachCheckin } from "@htcoaching/contracts";
import Funnel from "lucide-react-native/icons/funnel";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { font, type, useTheme } from "../theme";
import { Notice, Page } from "../ui/controls";
import { Pager, QueryContent } from "../ui/QueryContent";
import { Header, IconButton, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { CheckinDetail } from "./CheckinDetail";
import { FilterSheet, initialFilters } from "./HistoryFilters";
import { useCheckinQuery } from "./queries";
import { checkinTime, dayHeading } from "./time";

function byDay(items: CoachCheckin[]) {
  const days = new Map<string, CoachCheckin[]>();
  for (const item of items) {
    const { day } = checkinTime(item.time);
    const group = days.get(day) ?? [];
    group.push(item);
    days.set(day, group);
  }
  return Array.from(days);
}

export function CheckinHistory() {
  const c = useTheme();
  const today = useVietnamToday();
  const { session: { checkins } } = useMember();
  const [filters, setFilters] = useState(initialFilters);
  const [filtering, setFiltering] = useState(false);
  const [selected, setSelected] = useState<CoachCheckin>();
  const [message, setMessage] = useState("");
  const query = useCheckinQuery(["history", filters], () => checkins.history(filters));
  const { page, search, month, year } = filters;
  const summary = [search, month && "tháng " + month + "/" + year].filter(Boolean).join(", ");

  function changePage(next: number) {
    setMessage("");
    setFilters({ ...filters, page: next });
  }

  return (
    <>
      <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
        <Header title="Lịch sử" back={false} actions={(
          <IconButton label="Bộ lọc lịch sử" selected={!!summary} onPress={() => setFiltering(true)}>
            <Funnel size={22} color={summary ? c.primary : c.text} />
          </IconButton>
        )} />
        <View style={styles.body}>
          {summary ? <Text style={[type.label, styles.edge, { color: c.primary }]}>Đang lọc: {summary}</Text> : null}
          {message ? <Notice success>{message}</Notice> : null}
          <QueryContent query={query} loading="Đang tải lịch sử check-in…">
            {({ items, pagination }) => (
              <>
                {!items.length && (
                  <Text style={[type.body, styles.edge]}>
                    {summary || page > 1 ? "Không có buổi tập phù hợp." : "Chưa có check-in nào."}
                  </Text>
                )}
                {byDay(items).map(([day, group]) => (
                  <View style={{ gap: 8 }} key={day}>
                    <View style={[styles.title, styles.edge]}>
                      <Text style={type.heading} accessibilityRole="header">{dayHeading(day, today)}</Text>
                      <Text style={type.small}>{group.length} buổi</Text>
                    </View>
                    <Sheet>
                      {group.map((item, index) => {
                        const { hour } = checkinTime(item.time);
                        return (
                          <ListRow key={item.id} divider={index > 0} title={item.name} hint={item.muscle}
                            leading={<Text style={[styles.hour, { color: c.text }]}>{hour}</Text>}
                            trailing={(
                              <View style={styles.left}>
                                <Text style={type.small}>còn {item.remainingSessions}</Text>
                                <ChevronRight size={20} color={c.secondary} />
                              </View>
                            )}
                            label={"Xem check-in của " + item.name + ", " + day + ", " + hour + ", " + item.muscle +
                              ", còn " + item.remainingSessions + " buổi"}
                            onPress={() => { setMessage(""); setSelected(item); }} />
                        );
                      })}
                    </Sheet>
                  </View>
                ))}
                <Pager page={page} count={pagination.totalPages} disabled={query.isFetching} onPage={changePage} />
              </>
            )}
          </QueryContent>
        </View>
      </Page>
      {filtering && <FilterSheet filters={filters} close={() => setFiltering(false)} apply={next => {
        setMessage("");
        setFilters(next);
        setFiltering(false);
      }} />}
      {selected && <CheckinDetail item={selected} close={() => setSelected(undefined)} onSaved={notice => {
        setSelected(undefined);
        setMessage(notice);
      }} />}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4 },
  edge: { paddingHorizontal: 4 },
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  hour: { fontFamily: font.display, fontSize: 18, lineHeight: 26, minWidth: 50 },
  left: { flexDirection: "row", alignItems: "center", gap: 10 },
});
