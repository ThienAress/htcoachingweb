import type { CoachClient, CoachLesson } from "@htcoaching/contracts";
import { router } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ClipboardList from "lucide-react-native/icons/clipboard-list";
import FilePenLine from "lucide-react-native/icons/file-pen-line";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Ticket from "lucide-react-native/icons/ticket";
import UserPlus from "lucide-react-native/icons/user-round-plus";
import { useState } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMember } from "../auth/AuthGate";
import { size, type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice, Page } from "../ui/controls";
import { OfflineBlock } from "../ui/LoadFailure";
import { useContentBottom } from "../ui/insets";
import { Pager, QueryContent } from "../ui/QueryContent";
import { SearchBox } from "../ui/SearchBox";
import { Header, IconButton, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { useVietnamToday } from "../ui/useVietnamToday";
import { displayDay, exerciseType } from "../workouts/labels";
import { ClientProfile, type SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { CoachPackages } from "./CoachPackages";
import { CoachPlans } from "./CoachPlans";
import { CoachContracts, type ContractScreenState } from "./contracts/CoachContracts";
import { KeptForm, useClientForm, useKeptForm } from "./formWork";
import { LessonForm } from "./LessonForm";
import { useMeasureWork } from "./measureWork";
import { useOnlineWork } from "./onlineWork";
import { usePlanWork } from "./planWork";
import { searchKey } from "./searchKey";
import { dayHeading, weekdays } from "./time";

type OpenClient = (client: SelectedClient) => void;

function byDay(items: CoachLesson[], today: string) {
  const days: { title: string; lessons: CoachLesson[] }[] = [];
  for (const lesson of items) {
    const title = lesson.dateKey ? dayHeading(displayDay(lesson.dateKey), today) : weekdays[lesson.dayOfWeek]!;
    const last = days.at(-1);
    if (last?.title === title) last.lessons.push(lesson);
    else days.push({ title, lessons: [lesson] });
  }
  return days;
}

type ScheduleProps = {
  page: number; setPage: (page: number) => void; open: OpenClient; close: () => void;
  message?: string; edit: (lesson?: CoachLesson) => void;
};

function Schedule({ page, setPage, open, close, message, edit }: ScheduleProps) {
  const { session } = useMember();
  const c = useTheme();
  const today = useVietnamToday();
  const query = useClientRead(["schedule", page], () => session.coachClients.schedules(page));
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title="Lịch dạy" backLabel="Danh sách khách" onBack={close} style={{ flexWrap: "wrap", paddingRight: 20 }} actions={(
        <Action small tone="primary" label="Đặt buổi" icon={<Plus size={18} color={c.onPrimary} />} onPress={() => edit()} />
      )} />
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
        <QueryContent query={query} loading="Đang tải lịch dạy…">
          {({ items, total, limit }) => (
            <>
              {items.length === 0 && <Text style={[type.body, styles.edge]}>Chưa có buổi dạy sắp tới.</Text>}
              {byDay(items, today).map(({ title, lessons }) => (
                <View key={lessons[0]!.id} style={{ gap: 8 }}>
                  <Text style={[type.heading, styles.edge]} accessibilityRole="header">{title}</Text>
                  <Sheet>
                    {lessons.map((lesson, index) => {
                      const activity = lesson.exerciseType === "Strength" ? "Tập sức mạnh" : exerciseType(lesson.exerciseType);
                      return (
                        <View key={lesson.id} style={styles.lesson}>
                          {index > 0 && <View style={[styles.rule, { backgroundColor: c.border }]} />}
                          <View style={{ flex: 1 }}>
                            <ListRow title={lesson.client.name} trailing={<></>}
                              label={"Xem hồ sơ " + lesson.client.name} leading={<Avatar name={lesson.client.name} />}
                              hint={[lesson.startTime + " đến " + lesson.endTime, activity].filter(Boolean).join(", ")}
                              onPress={() => open(lesson.client)}>
                              {!!lesson.notes && <Text style={type.small}>{lesson.notes}</Text>}
                            </ListRow>
                          </View>
                          <IconButton label={"Đổi hoặc hủy buổi " + lesson.startTime + " của " + lesson.client.name} soft
                            disabled={query.isFetching} onPress={() => edit(lesson)}>
                            <Pencil size={20} color={c.text} />
                          </IconButton>
                        </View>
                      );
                    })}
                  </Sheet>
                </View>
              ))}
              <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} onPage={setPage} disabled={query.isFetching} />
            </>
          )}
        </QueryContent>
      </View>
    </Page>
  );
}

function ClientRow({ item, index, last, disabled, open }: {
  item: CoachClient; index: number; last: boolean; disabled: boolean; open: OpenClient;
}) {
  const c = useTheme();
  const left = "Còn " + item.sessions + " buổi";
  const low = item.sessions === 1;
  return (
    <View style={[{ backgroundColor: c.surface }, index === 0 && styles.first, last && styles.last]}>
      <ListRow divider={index > 0} title={item.name} label={"Xem hồ sơ " + item.name + ", " + left.toLowerCase()} leading={<Avatar name={item.name} />}
        disabled={disabled} onPress={() => open(item)}>
        <Text style={[low ? type.caption : type.small, { color: low ? c.primary : c.secondary }]}>{left}</Text>
      </ListRow>
    </View>
  );
}

type DirectoryProps = {
  search: string; setSearch: (text: string) => void; open: OpenClient; schedule: () => void; plans: () => void;
  packages: () => void; contracts: () => void; add: () => void;
};

function Directory({ search, setSearch, open, schedule, plans, packages, contracts, add }: DirectoryProps) {
  const { session, f1Enabled } = useMember();
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const query = useClientRead(["list"], session.coachClients.list);
  const paddingBottom = useContentBottom();
  const key = searchKey(search);
  const results = query.isSuccess ? query.data.filter(item => searchKey(item.name).includes(key)) : [];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      <FlatList data={results} keyExtractor={item => item.id} contentContainerStyle={[styles.content, { paddingBottom }]}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}
        ListHeaderComponent={(
          <View>
            <Header title="Khách của tôi" back={false} style={styles.header} actions={width / fontScale < 320 ? (
              <IconButton label="Thêm khách" onPress={add} style={{ backgroundColor: c.primary }}><Plus size={24} color={c.onPrimary} /></IconButton>
            ) : (
              <Action small tone="primary" label="Thêm khách" icon={<Plus size={18} color={c.onPrimary} />} onPress={add} />
            )} />
            <View style={styles.shortcuts}>
              <Action label="Lịch dạy" style={[styles.shortcut, { backgroundColor: c.surface }]}
                icon={<CalendarDays size={20} color={c.text} />} onPress={schedule} />
              <Action label="Giáo án" style={[styles.shortcut, { backgroundColor: c.surface }]}
                icon={<ClipboardList size={20} color={c.text} />} onPress={plans} />
              {f1Enabled && <Action label="Khách F1" style={[styles.shortcut, { backgroundColor: c.surface }]}
                icon={<UserPlus size={20} color={c.text} />} onPress={() => router.push("/f1-customers")} />}
              <Action label="Gói tập" style={[styles.shortcut, { backgroundColor: c.surface }]}
                icon={<Ticket size={20} color={c.text} />} onPress={packages} />
              <Action label="Hợp đồng" style={[styles.shortcut, { backgroundColor: c.surface }]}
                icon={<FilePenLine size={20} color={c.text} />} onPress={contracts} />
            </View>
            <View style={styles.search}>
              <SearchBox label="Tìm khách theo tên" value={search} onChange={setSearch} />
              <QueryContent query={query} loading="Đang tải danh sách khách…">
                {() => (key || !results.length) && (
                  <Text style={[type.small, styles.edge]} accessibilityLiveRegion="polite">
                    {results.length ? results.length + " khách" : key ? "Không tìm thấy khách phù hợp." : "Chưa có khách đang phụ trách."}
                  </Text>
                )}
              </QueryContent>
            </View>
          </View>
        )}
        renderItem={({ item, index }) => (
          <ClientRow item={item} index={index} last={index === results.length - 1} disabled={query.isFetching} open={open} />
        )} />
    </SafeAreaView>
  );
}

export function CoachClients() {
  const { clientsEnabled } = useMember();
  const offline = useOffline();
  const { work } = usePlanWork();
  const { work: measuring } = useMeasureWork();
  const { work: composing } = useOnlineWork();
  const [plans, setPlans] = useState<{ open: boolean; client?: SelectedClient }>({ open: !!work });
  const [search, setSearch] = useState("");
  const lesson = useKeptForm("lesson");
  const { form } = useClientForm();
  const [page, setPage] = useState(lesson.opened?.page ?? 0);
  const packageForm = useKeptForm("package");
  const [packages, showPackages] = useState(packageForm.opened?.screen);
  const contractForm = useKeptForm("contract");
  const [contracts, showContracts] = useState<ContractScreenState>();
  const [client, select] = useState((measuring ?? composing ?? (work ? undefined : form))?.client);
  const [message, setMessage] = useState<string>();
  const [editing, setEditing] = useState(false);
  if (!clientsEnabled) return null;
  // Form đang nhập dở được giữ khi mất mạng, chỉ khóa nút lưu.
  if (lesson.opened) return (
    <KeptForm name="lesson">
      <LessonForm lesson={lesson.opened.lesson} close={saved => {
        lesson.close();
        setMessage(saved);
      }} />
    </KeptForm>
  );
  // Khu gói tập và khu hợp đồng tự báo khi mất mạng và giữ biểu mẫu đang nhập.
  if (packageForm.opened || (packages && !client)) return <CoachPackages screen={packages} show={showPackages} openClient={select} />;
  if (contractForm.opened || contracts) return <CoachContracts screen={contracts} show={showContracts} />;
  // Giáo án đang soạn cũng vậy. Danh sách giáo án thì cần mạng như các màn khác.
  if (plans.open && (work || !offline)) return (
    <CoachPlans client={plans.client} close={() => setPlans({ ...plans, open: false })}
      backLabel={plans.client ? "Quay lại hồ sơ" : "Danh sách khách"} />
  );
  // Bảng mục tiêu, thói quen, phiếu đo hoặc bài tập đang soạn cũng giữ lại, nơi nhập tự khóa nút lưu.
  if (offline && !editing && !measuring && !composing && !form) return (
    <Page tab edge>
      <Header title="Khách của tôi" back={false} />
      <OfflineBlock title={client ? "Chưa tải được thông tin khách" : page ? "Chưa tải được lịch dạy" : "Chưa tải được danh sách khách"} />
    </Page>
  );
  if (client) return (
    <ClientProfile client={client} backLabel={packages ? "Quay lại gói tập" : page ? "Lịch dạy" : "Danh sách khách"} initial={plans.client ? "coaching" : undefined}
      onEdit={setEditing} openPlans={() => setPlans({ open: true, client })} close={() => { setPlans({ open: false }); select(undefined); }} />
  );
  function leave(next: number) {
    setMessage(undefined);
    setPage(next);
  }
  if (page) return (
    <Schedule key={page} page={page} setPage={leave} open={select} close={() => leave(0)} message={message}
      edit={item => {
        setMessage(undefined);
        lesson.open({ lesson: item, page });
      }} />
  );
  return <Directory search={search} setSearch={setSearch} open={select} schedule={() => setPage(1)}
    plans={() => setPlans({ open: true })} packages={() => showPackages({})} contracts={() => showContracts({})} add={() => packageForm.open({})} />;
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4 },
  edge: { paddingHorizontal: 4 },
  content: { flexGrow: 1, width: "100%", maxWidth: size.content, alignSelf: "center", paddingHorizontal: 16 },
  header: { paddingHorizontal: 4 },
  shortcuts: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: 4, paddingBottom: 12 },
  shortcut: { flexGrow: 1, flexBasis: 130, paddingHorizontal: 12 },
  search: { gap: 12, paddingBottom: 16, paddingHorizontal: 4 },
  lesson: { flexDirection: "row", alignItems: "center", paddingRight: 12 },
  rule: { position: "absolute", top: 0, left: 16, right: 16, height: 1 },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
});
