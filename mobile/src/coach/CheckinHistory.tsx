import type { CoachCheckin } from "@htcoaching/contracts";
import ListFilter from "lucide-react-native/icons/list-filter";
import { useState } from "react";
import { Text, View } from "react-native";
import { useMember } from "../auth/AuthGate";
import { color, type } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { CheckinDetail } from "./CheckinDetail";
import { CheckinRow } from "./CheckinRow";
import { FilterSheet, initialFilters } from "./HistoryFilters";
import { useCheckinQuery } from "./queries";
import { checkinTime } from "./time";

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
  const { session: { checkins } } = useMember();
  const [filters, setFilters] = useState(initialFilters);
  const [filtering, setFiltering] = useState(false);
  const [selected, setSelected] = useState<CoachCheckin>();
  const [message, setMessage] = useState("");
  const query = useCheckinQuery(["history", filters], () => checkins.history(filters));
  const { page, search, month, year } = filters;
  const summary = [search, month && "Tháng " + month + "/" + year].filter(Boolean).join(" · ");

  function changePage(next: number) {
    setMessage("");
    setFilters({ ...filters, page: next });
  }

  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch()}>
      <View style={layout.row}>
        <Text style={type.screen} accessibilityRole="header">Lịch sử</Text>
        <Action label="Bộ lọc" accessibilityLabel="Bộ lọc lịch sử" icon={<ListFilter size={18} color={color.text} />}
          onPress={() => setFiltering(true)} />
      </View>
      {summary ? <Text style={layout.accent}>{summary}</Text> : null}
      {message ? <Notice success>{message}</Notice> : null}
      <QueryContent query={query} loading="Đang tải lịch sử check-in…">
        {({ items, pagination }) => (
          <>
            {!items.length && (
              <Text style={type.body}>
                {summary || page > 1 ? "Không có buổi tập phù hợp." : "Chưa có check-in nào."}
              </Text>
            )}
            {byDay(items).map(([day, group]) => (
              <View style={layout.stack} key={day}>
                <View style={layout.row}>
                  <Text style={type.heading} accessibilityRole="header">{day}</Text>
                  <Text style={type.small}>{group.length} buổi</Text>
                </View>
                {group.map(item => {
                  const { hour } = checkinTime(item.time);
                  const description = hour + " · " + item.muscle + " · còn " + item.remainingSessions + " buổi";
                  return (
                    <CheckinRow key={item.id} name={item.name} description={description}
                      label={"Xem check-in của " + item.name + ", " + day + ", " + description}
                      onPress={() => { setMessage(""); setSelected(item); }} />
                  );
                })}
              </View>
            ))}
            <Pager page={page} count={pagination.totalPages} disabled={query.isFetching} onPage={changePage} />
          </>
        )}
      </QueryContent>
      {filtering && <FilterSheet filters={filters} close={() => setFiltering(false)} apply={next => {
        setMessage("");
        setFilters(next);
        setFiltering(false);
      }} />}
      {selected && <CheckinDetail item={selected} close={() => setSelected(undefined)} onSaved={notice => {
        setSelected(undefined);
        setMessage(notice);
      }} />}
    </Page>
  );
}
