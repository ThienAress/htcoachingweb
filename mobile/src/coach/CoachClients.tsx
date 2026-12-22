import type { CoachLesson } from "@htcoaching/contracts";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMember } from "../auth/AuthGate";
import { Field } from "../meals/fields";
import { color, space, type } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { layout, Pager, QueryContent } from "../ui/QueryContent";
import { useContentBottom } from "../ui/insets";
import { useOffline } from "../ui/useOffline";
import { displayDay, exerciseType } from "../workouts/labels";
import { ClientProfile } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { weekdays } from "./time";

const searchKey = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d").trim().replace(/\s+/g, " ");

type OpenClient = (clientId: string) => void;

function Lesson({ lesson, open }: { lesson: CoachLesson; open: OpenClient }) {
  const date = lesson.dateKey ? displayDay(lesson.dateKey) : weekdays[lesson.dayOfWeek];
  const activity = lesson.exerciseType === "Strength" ? "Tập sức mạnh" : exerciseType(lesson.exerciseType);
  return (
    <View style={layout.card}>
      <Text style={layout.accent}>{date} · {lesson.startTime} – {lesson.endTime}</Text>
      <Text style={type.heading}>{lesson.client.name}</Text>
      <Text style={type.body}>{activity}</Text>
      {!!lesson.notes && <Text style={type.small}>{lesson.notes}</Text>}
      <Action label="Xem hồ sơ" accessibilityLabel={"Xem hồ sơ " + lesson.client.name} onPress={() => open(lesson.client.id)} />
    </View>
  );
}

type ScheduleProps = { page: number; setPage: (page: number) => void; open: OpenClient; close: () => void };

function Schedule({ page, setPage, open, close }: ScheduleProps) {
  const { session } = useMember();
  const query = useClientRead(["schedule", page], () => session.coachClients.schedules(page));
  return (
    <Page tab refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <View style={layout.row}>
        <Text style={type.screen} accessibilityRole="header">Lịch dạy</Text>
        <Action label="Danh sách khách" onPress={close} />
      </View>
      <QueryContent query={query} loading="Đang tải lịch dạy…">
        {({ items, total, limit }) => (
          <>
            {items.length === 0 && <Text style={type.body}>Chưa có buổi dạy sắp tới.</Text>}
            {items.map(lesson => <Lesson key={lesson.id} lesson={lesson} open={open} />)}
            <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} onPage={setPage} disabled={query.isFetching} />
          </>
        )}
      </QueryContent>
    </Page>
  );
}

type DirectoryProps = { search: string; setSearch: (text: string) => void; open: OpenClient; schedule: () => void };

function Directory({ search, setSearch, open, schedule }: DirectoryProps) {
  const { session } = useMember();
  const query = useClientRead(["list"], session.coachClients.list);
  const paddingBottom = useContentBottom();
  const key = searchKey(search);
  const results = query.isSuccess ? query.data.filter(item => searchKey(item.name).includes(key)) : [];
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <FlatList data={results} keyExtractor={item => item.id} contentContainerStyle={[styles.content, { paddingBottom }]}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}
        ListHeaderComponent={(
          <View style={layout.stack}>
            <View style={layout.row}>
              <Text style={type.screen} accessibilityRole="header">Khách của tôi</Text>
              <Action label="Lịch dạy" onPress={schedule} />
            </View>
            <Field label="Tìm khách theo tên" value={search} maxLength={100} onChangeText={setSearch}
              returnKeyType="search" autoCorrect={false} />
            {!!search && <Action label="Xóa ô tìm" onPress={() => setSearch("")} />}
            <QueryContent query={query} loading="Đang tải danh sách khách…">
              {() => <Text style={type.small} accessibilityLiveRegion="polite">
                {results.length ? results.length + " khách" : key ? "Không tìm thấy khách phù hợp." : "Chưa có khách đang phụ trách."}
              </Text>}
            </QueryContent>
          </View>
        )}
        renderItem={({ item }) => (
          <Action label={item.name} accessibilityLabel={"Xem hồ sơ " + item.name}
            disabled={query.isFetching} onPress={() => open(item.id)} />
        )} />
    </SafeAreaView>
  );
}

export function CoachClients() {
  const { clientsEnabled } = useMember();
  const offline = useOffline();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [clientId, select] = useState<string>();
  if (!clientsEnabled) return null;
  if (offline) return <Page tab><Notice>Đang mất mạng. Hãy kết nối lại để xem thông tin khách.</Notice></Page>;
  if (clientId) return (
    <ClientProfile clientId={clientId} close={() => select(undefined)} backLabel={page ? "Lịch dạy" : "Danh sách khách"} />
  );
  if (page) return <Schedule key={page} page={page} setPage={setPage} open={select} close={() => setPage(0)} />;
  return <Directory search={search} setSearch={setSearch} open={select} schedule={() => setPage(1)} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  content: { flexGrow: 1, width: "100%", maxWidth: 620, alignSelf: "center", padding: space.xl, gap: space.md },
});
