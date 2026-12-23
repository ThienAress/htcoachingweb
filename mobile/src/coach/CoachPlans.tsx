import type { CoachPlan, CoachPlanSummary } from "@htcoaching/contracts";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import UserRound from "lucide-react-native/icons/user-round";
import X from "lucide-react-native/icons/x";
import { useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useMember } from "../auth/AuthGate";
import { type, useTheme } from "../theme";
import { Action, Notice, Page } from "../ui/controls";
import { Input } from "../ui/Inputs";
import { Pager, QueryContent } from "../ui/QueryContent";
import { Header, IconButton, ListRow, Sheet } from "../ui/Surfaces";
import { Text } from "../ui/Text";
import { useVietnamToday } from "../ui/useVietnamToday";
import { displayDay } from "../workouts/labels";
import { WorkoutDate } from "../workouts/WorkoutDate";
import { WorkoutTag } from "../workouts/WorkoutTag";
import type { SelectedClient } from "./ClientProfile";
import { useClientRead } from "./clientQueries";
import { ClientPicker } from "./LessonClient";
import { PlanEditor } from "./PlanEditor";
import { PlanReview } from "./PlanReview";
import { newPlan, openPlan, usePlanWork, type PlanDone } from "./planWork";

const states = {
  draft: { label: "Nháp", tone: "draft" }, published: { label: "Đã giao", tone: "assigned" },
  completed: { label: "Hoàn thành", tone: "pass" },
} as const;

function PlanRow({ plan, divider, owner, disabled, open }: {
  plan: CoachPlanSummary; divider: boolean; owner: boolean; disabled: boolean; open: () => void;
}) {
  const { width, fontScale } = useWindowDimensions();
  const inline = width / fontScale >= 380;
  const state = states[plan.status];
  const tag = <WorkoutTag inline={inline} {...state} />;
  const count = plan.exerciseCount + "\u00a0bài";
  return (
    <ListRow divider={divider} title={plan.title} hint={owner ? plan.client.name + ", " + count : count} style={{ minHeight: 80 }}
      label={["Mở " + plan.title, plan.client.name, displayDay(plan.dateKey), state.label.toLowerCase()].join(", ")}
      leading={<WorkoutDate day={plan.dateKey} />} trailing={inline ? tag : undefined} disabled={disabled} onPress={open}>
      {!inline && <View style={{ marginTop: 6 }}>{tag}</View>}
    </ListRow>
  );
}

type ListProps = {
  client?: SelectedClient; close: () => void; backLabel: string; message?: string; page: number; setPage: (page: number) => void;
  search: string; setSearch: (text: string) => void; filter?: SelectedClient; setFilter: (client?: SelectedClient) => void;
  open: (id: string) => void; create: () => void;
};

function PlanList({ client, close, backLabel, message, page, setPage, search, setSearch, filter, setFilter, open, create }: ListProps) {
  const { session } = useMember();
  const c = useTheme();
  const [text, setText] = useState(search);
  const [picking, setPicking] = useState(false);
  const query = useClientRead(["coach-plans", page, search, filter?.id ?? ""],
    () => session.coachPlans.list(page, { search, clientId: filter?.id }));
  function find(value: string) {
    setText(value);
    setSearch(value.trim());
  }
  const none = search || (filter && !client) ? "Không có giáo án phù hợp." : "Chưa có giáo án nào. Bấm Soạn mới để bắt đầu.";
  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={() => query.refetch({ cancelRefetch: false })}>
      <Header title={client ? "Giáo án của " + client.name : "Giáo án"} backLabel={backLabel} onBack={close}
        style={{ flexWrap: "wrap", paddingRight: 20 }} actions={(
          <Action small tone="primary" label="Soạn mới" accessibilityLabel="Soạn giáo án mới" icon={<Plus size={18} color={c.onPrimary} />}
            onPress={create} />
        )} />
      <View style={styles.body}>
        {!!message && <Notice success>{message}</Notice>}
        <View style={{ gap: 12 }}>
          <Input label="Tìm giáo án theo tên" hideLabel placeholder="Tìm giáo án theo tên" value={text} maxLength={100}
            onChangeText={setText} returnKeyType="search" onSubmitEditing={() => find(text)} autoCorrect={false}
            boxStyle={!!text && { paddingRight: 2 }} leading={<Search size={20} color={c.secondary} />} trailing={!!text && (
              <IconButton label="Xóa ô tìm" onPress={() => find("")} style={{ backgroundColor: "transparent" }}>
                <X size={20} color={c.secondary} />
              </IconButton>
            )} />
          {!client && (filter ? (
            <Action small label={filter.name} accessibilityLabel={"Bỏ lọc khách " + filter.name} tone="ink" style={styles.filter}
              icon={<X size={18} color={c.onPicked} />} onPress={() => setFilter(undefined)} />
          ) : (
            <Action small label="Lọc theo khách" style={[styles.filter, { backgroundColor: c.surface }]}
              icon={<UserRound size={18} color={c.text} />} onPress={() => setPicking(true)} />
          ))}
        </View>
        <QueryContent query={query} loading="Đang tải danh sách giáo án…">
          {({ items, total, limit }) => (
            <>
              {items.length ? (
                <Sheet>
                  {items.map((plan, index) => (
                    <PlanRow key={plan.id} plan={plan} divider={index > 0} owner={!client} disabled={query.isFetching} open={() => open(plan.id)} />
                  ))}
                </Sheet>
              ) : <Text style={[type.body, { paddingHorizontal: 4, color: c.text }]} accessibilityLiveRegion="polite">{none}</Text>}
              <Pager page={page} count={Math.max(1, Math.ceil(total / limit))} onPage={setPage} disabled={query.isFetching} />
            </>
          )}
        </QueryContent>
      </View>
      {picking && (
        <ClientPicker title="Xem giáo án của ai?" close={() => setPicking(false)} pick={({ id, name }) => {
          setFilter({ id, name });
          setPicking(false);
        }} />
      )}
    </Page>
  );
}

function OpeningPlan({ id, open, close }: { id: string; open: (plan: CoachPlan) => void; close: () => void }) {
  const { session } = useMember();
  const query = useClientRead(["coach-plan", id], () => session.coachPlans.read(id));
  const { data } = query;
  useEffect(() => { if (data) open(data); });
  return (
    <Page tab edge>
      <Header title="Giáo án" backLabel="Danh sách giáo án" onBack={close} />
      <View style={styles.body}><QueryContent query={query} loading="Đang mở giáo án…">{() => null}</QueryContent></View>
    </Page>
  );
}

/** Giáo án của HLV: mọi khách, hoặc riêng một khách khi mở từ hồ sơ. */
export function CoachPlans({ client, close, backLabel }: { client?: SelectedClient; close: () => void; backLabel: string }) {
  const { work, setWork } = usePlanWork();
  const today = useVietnamToday();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(client);
  const [opening, setOpening] = useState<string>();
  const [message, setMessage] = useState<string>();
  const done: PlanDone = (text, next) => {
    setMessage(text);
    setOpening(next?.open);
    setWork(next?.work);
  };
  if (work?.kind === "edit") return <PlanEditor key={work.id} work={work} notice={message} done={done} />;
  if (work) return <PlanReview key={work.plan.id + work.plan.updatedAt} work={work} notice={message} done={done} />;
  if (opening) {
    return <OpeningPlan id={opening} close={() => setOpening(undefined)} open={plan => done(undefined, { work: openPlan(plan) })} />;
  }
  return (
    <PlanList client={client} close={close} backLabel={backLabel} message={message} page={page} setPage={setPage} search={search}
      setSearch={text => { setPage(1); setSearch(text); }} filter={filter} setFilter={value => { setPage(1); setFilter(value); }}
      open={id => { setMessage(undefined); setOpening(id); }} create={() => done(undefined, { work: newPlan(today, filter) })} />
  );
}

const styles = StyleSheet.create({
  body: { gap: 20, paddingHorizontal: 16, paddingTop: 4 },
  filter: { alignSelf: "flex-start" },
});
