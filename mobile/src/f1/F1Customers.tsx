import type { F1CustomerItem } from "@htcoaching/contracts";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import Trash from "lucide-react-native/icons/trash-2";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMember } from "../auth/AuthGate";
import { searchKey } from "../coach/searchKey";
import { size, type, useTheme } from "../theme";
import { Avatar } from "../ui/Avatar";
import { Action, Notice, Page } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { useContentBottom } from "../ui/insets";
import { QueryContent } from "../ui/QueryContent";
import { Header, IconButton, ListRow } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useOffline } from "../ui/useOffline";
import { WorkoutTag } from "../workouts/WorkoutTag";
import { Assessment } from "./Assessment";
import { CreateForm, emptyCustomer } from "./CreateForm";
import { Deleted } from "./Deleted";
import { Detail } from "./Detail";
import { readiness, stages } from "./labels";
import { Photos } from "./Photos";
import { useF1List } from "./queries";
import { StageDesign } from "./StageDesign";
import { Prediction } from "./Prediction";
import { Report } from "./Report";
import { StageGoals } from "./StageGoals";
import { StagePhotos } from "./StagePhotos";
import { Summary } from "./Summary";
import { StageReview } from "./StageReview";
import { Stages } from "./Stages";
import { Survey } from "./Survey";
import { useF1Work } from "./work";

function CustomerRow({ item, index, last, open }: { item: F1CustomerItem; index: number; last: boolean; open: () => void }) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const inline = width / fontScale >= 380;
  const { label, tone } = readiness[item.readiness];
  const stage = stages[item.stage].toLowerCase();
  const waiting = item.stage === "done" || item.stage === "archived" ? stage : "chờ " + stage;
  const tag = <WorkoutTag inline={inline} label={label} tone={tone} />;
  return (
    <View style={[{ backgroundColor: c.surface }, index === 0 && styles.first, last && styles.last]}>
      <ListRow divider={index > 0} title={item.name} hint={item.code + ", " + waiting} onPress={open}
        label={["Mở " + item.name, waiting, label.toLowerCase()].join(", ")}
        leading={<Avatar name={item.name} />} trailing={inline ? tag : undefined}>
        {!inline && <View style={{ marginTop: 6 }}>{tag}</View>}
      </ListRow>
    </View>
  );
}

function List({ leave, message, search, setSearch, openDeleted }: {
  leave: () => void; message?: string; search: string; setSearch: (text: string) => void; openDeleted: () => void;
}) {
  const c = useTheme();
  const { setWork } = useF1Work();
  const query = useF1List();
  const paddingBottom = useContentBottom();
  const key = searchKey(search);
  const results = query.isSuccess ? query.data.filter(({ name, code }) => searchKey(name + " " + code).includes(key)) : [];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      <FlatList data={results} keyExtractor={item => item.id} contentContainerStyle={[styles.content, { paddingBottom }]}
        keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); }}
        ListHeaderComponent={(
          <View style={styles.head}>
            <Header title="Khách F1" backLabel="Khách của tôi" onBack={leave} style={styles.header} actions={(
              <IconButton label="Khách đã xóa" onPress={openDeleted} style={{ backgroundColor: "transparent" }}>
                <Trash size={22} color={c.text} />
              </IconButton>
            )} />
            {!!message && <Notice success>{message}</Notice>}
            <Action big tone="primary" label="Thêm khách" icon={<Plus size={20} color={c.onPrimary} />}
              onPress={() => setWork({ form: emptyCustomer })} />
            <Input label="Tìm khách theo tên hoặc mã" hideLabel placeholder="Tìm theo tên hoặc mã" value={search} maxLength={100}
              onChangeText={setSearch} returnKeyType="search" autoCorrect={false} boxStyle={!!search && { paddingRight: 2 }}
              leading={<Search size={20} color={c.secondary} />} trailing={!!search && (
                <IconButton label="Xóa ô tìm" onPress={() => setSearch("")} style={{ backgroundColor: "transparent" }}>
                  <X size={20} color={c.secondary} />
                </IconButton>
              )} />
            <QueryContent query={query} loading="Đang tải khách F1…">
              {() => (key || !results.length) && (
                <Text style={type.small} accessibilityLiveRegion="polite">
                  {results.length ? results.length + " khách" : key ? "Không tìm thấy khách phù hợp."
                    : "Chưa có khách F1 nào. Bấm Thêm khách để bắt đầu khảo sát khách đầu tiên."}
                </Text>
              )}
            </QueryContent>
          </View>
        )}
        renderItem={({ item, index }) => (
          <CustomerRow item={item} index={index} last={index === results.length - 1} open={() => setWork({ id: item.id })} />
        )} />
    </SafeAreaView>
  );
}

export function F1Customers({ leave }: { leave: () => void }) {
  const { f1Enabled } = useMember();
  const { work, setWork } = useF1Work();
  const offline = useOffline();
  const [search, setSearch] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [message, setMessage] = useState<string>();
  if (!f1Enabled) return null;
  const say = (text?: string) => {
    setMessage(text);
    setDeleted(false);
  };
  // Khảo sát và form đang nhập được giữ khi mất mạng, chỉ khóa nút lưu.
  if (work.survey) return (
    <Survey work={work.survey} close={text => {
      setWork({ survey: undefined });
      say(text);
    }} />
  );
  if (work.assessment) return (
    <Assessment work={work.assessment} close={text => {
      setWork({ assessment: undefined });
      say(text);
    }} />
  );
  if (work.stageReview) return (
    <StageReview work={work.stageReview} close={text => {
      setWork({ stageReview: undefined });
      say(text);
    }} />
  );
  if (work.stageGoals) return (
    <StageGoals work={work.stageGoals} close={text => {
      setWork({ stageGoals: undefined });
      say(text);
    }} />
  );
  if (work.design) return (
    <StageDesign work={work.design} close={text => {
      setWork({ design: undefined });
      say(text);
    }} />
  );
  if (work.form) return (
    <CreateForm values={work.form} close={() => setWork({ form: undefined, sent: undefined })} created={({ id, name }, again) => {
      setWork({ form: undefined, sent: undefined, id });
      say(again ? name + " đã được tạo ở lần gửi trước. Hãy kiểm tra lại thông tin." : "Đã tạo khách " + name + ".");
    }} />
  );
  if (offline) return (
    <Page tab edge>
      <Header title="Khách F1" backLabel="Khách của tôi" onBack={leave} />
      <View style={{ paddingHorizontal: 16 }}><Notice>Đang mất mạng. Hãy kết nối lại để xem khách F1.</Notice></View>
    </Page>
  );
  if (work.id && work.photos) return <Photos id={work.id} close={() => setWork({ photos: undefined })} />;
  if (work.id && work.stagePhotos) return (
    <StagePhotos id={work.id} stage={work.stagePhotos} close={() => {
      setWork({ stagePhotos: undefined });
      say();
    }} />
  );
  if (work.id && work.summary) return <Summary id={work.id} close={() => setWork({ summary: undefined })} />;
  if (work.id && work.stages) return (
    <Stages id={work.id} message={message} close={() => {
      setWork({ stages: undefined });
      say();
    }} />
  );
  if (work.id && work.prediction) return (
    <Prediction id={work.id} message={message} say={say} leave={next => {
      say();
      setWork({ prediction: undefined, ...next });
    }} />
  );
  if (work.id && work.report) return <Report id={work.id} close={() => setWork({ report: undefined })} />;
  if (work.id) return (
    <Detail key={work.id} id={work.id} message={message} say={say} close={text => {
      setWork({ id: undefined, review: undefined });
      say(text);
    }} />
  );
  if (deleted) return <Deleted close={() => setDeleted(false)} restored={({ name }) => say("Đã khôi phục " + name + ".")} />;
  return (
    <List leave={leave} message={message} search={search} setSearch={setSearch} openDeleted={() => {
      setMessage(undefined);
      setDeleted(true);
    }} />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: "100%", maxWidth: size.content, alignSelf: "center", paddingHorizontal: 16 },
  header: { marginHorizontal: -16, paddingBottom: 0 },
  head: { gap: 12, paddingBottom: 16 },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
});
