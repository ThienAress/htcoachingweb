import { todayParams } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { ApiError, userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { MealCapture, type Editor } from "../src/meals/MealCapture";
import { useMealLaunch } from "../src/meals/MealLaunch";
import { MealComments } from "../src/meals/MealComments";
import { DayPicker, FirstMeal, MealHeader, SubmitDay } from "../src/meals/MealDayParts";
import { MealLoading, OfflineMeals } from "../src/meals/MealStatus";
import { MealList } from "../src/meals/MealList";
import { MealPlan, PlannedRows } from "../src/meals/MealPlan";
import type { MealQueue } from "../src/meals/queue";
import type { MealJob } from "../src/meals/storage";
import { useWeekCounts } from "../src/today/useWeekCounts";
import { NutritionSummary } from "../src/ui/Nutrition";
import { Sheet } from "../src/ui/Surfaces";
import { Text } from "../src/ui/Text";
import { WeekStrip } from "../src/ui/WeekStrip";
import { dark, type } from "../src/theme";
import { Action, Notice, Page } from "../src/ui/controls";
import { shiftDateKey, shortDate } from "../src/ui/dates";
import { layout } from "../src/ui/QueryContent";
import { useOffline } from "../src/ui/useOffline";
import { useVietnamToday } from "../src/ui/useVietnamToday";

function MealDayScreen({ queue, initial }: { queue: MealQueue; initial?: string }) {
  const today = useVietnamToday();
  const [openedOn] = useState(today);
  const { session, profile } = useMember();
  const cache = useQueryClient();
  const [editor, setEditor] = useState<(Editor & { dateKey: string })>();
  const dateKey = editor?.dateKey ?? initial ?? today;
  const edit = (target: Editor) => setEditor({ ...target, dateKey });
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState("");
  const jobs = useSyncExternalStore(queue.subscribe, queue.snapshot);
  const active = jobs.filter(job => job.dateKey === dateKey);
  const local = active.filter((job): job is MealJob => job.kind === "meal");
  const others = [...new Set(jobs.filter(job => job.dateKey !== dateKey).map(job => job.dateKey))];
  const submitting = active.some(job => job.kind === "submit");
  const query = useQuery({
    queryKey: ["meals", profile.id, dateKey],
    queryFn: () => session.meals.day(dateKey),
    networkMode: "always",
  });
  const disconnected = useOffline();
  const denied = query.error instanceof ApiError && query.error.status === 403;
  const day = denied ? undefined : query.data;
  const networkError = query.error instanceof ApiError && query.error.status === 0;
  const offline = networkError || (disconnected && !!day);
  // Qua nửa đêm, quyền ghi trả về khi mở ngày có thể đã hết hạn.
  const dateError = (offline || openedOn !== today) && (dateKey > today || dateKey < shiftDateKey(today, -7))
    ? "Chỉ có thể ghi bữa ăn cho hôm nay và 7 ngày trước đó." : undefined;
  const editable = (day?.canEdit ?? offline) && !dateError && !submitting && !queue.error;
  const entries = day?.entries.filter(entry => !local.some(row => row.id === entry.entryId)) ?? [];
  const full = entries.length + local.length >= 10;
  const eaten = entries.some(entry => entry.status === "eaten") || local.some(job => job.body.status === "eaten");
  const available = day?.assignment?.meals.filter(meal =>
    !entries.some(entry => entry.plannedMealKey === meal.key) &&
    !local.some(job => job.body.mode === "follow_plan" && job.body.plannedMealKey === meal.key)) ?? [];

  const launch = useMealLaunch();
  const request = launch?.request;
  const quick = request && request.kind !== "scan" && (request.dateKey || today) === dateKey;
  const refused = quick && request.refused;
  const capture = editor
    ?? (quick && !refused && editable && !full ? { dateKey, camera: request.kind === "camera", draft: request.draft } : undefined);
  const refuse = launch?.refuse;
  const refusing = !!quick && !refused && !queue.error && (!!day || submitting || !!dateError) && (!editable || full);
  useEffect(() => {
    if (refusing) refuse?.();
  }, [refusing, refuse]);
  function closeEditor() {
    if (quick) launch?.clear();
    setEditor(undefined);
  }

  function change(next: string) {
    router.setParams({ dateKey: next === today ? "" : next });
    setConfirm(false);
    setProblem("");
    closeEditor();
  }
  function reload() {
    void query.refetch();
    void cache.invalidateQueries({ queryKey: ["comments", profile.id] });
    if (queue.error) session.device?.start(profile.id, session.meals);
  }
  function submit() {
    try {
      queue.submit(dateKey);
      setConfirm(false);
      setProblem("");
    } catch (error) {
      setProblem(userMessage(error, "Chưa lưu được yêu cầu nộp trên máy. Vui lòng thử lại."));
    }
  }

  const dates = { dateKey, today, onChange: change };
  const counts = useWeekCounts(profile.id);
  const hasMeals = entries.length + local.length > 0;
  const empty = !hasMeals && editable;
  const loading = query.isPending && !active.length && !others.length && !queue.error;
  const [choosing, setChoosing] = useState(false);
  const partial = local.length > 0 || entries.some(entry => entry.status === "eaten" && !entry.actualTotals);
  const mealList = (hasMeals || submitting) && (
    <MealList day={day} jobs={active} queue={queue} edit={edit} disabled={!editable} offline={offline} />
  );
  function followPlan() {
    if (available.length) edit({ planned: available[0] });
    else router.push("/meal-plans");
  }

  return (
    <Page tab edge refreshing={query.isRefetching} onRefresh={reload}
      heroColor={dark.warningBg} hero={offline && <OfflineMeals updatedAt={query.dataUpdatedAt} />}>
      <MealHeader calendar={() => setChoosing(true)} />
      <WeekStrip {...dates} counts={counts} />
      {choosing && <DayPicker {...dates} close={() => setChoosing(false)} />}
      {loading ? (
        <View style={styles.body}><MealLoading /></View>
      ) : (
        <View style={[styles.body, empty && { paddingTop: 24 }, offline && { paddingTop: 20 }]}>
          {queue.error ? <Notice>{queue.error}</Notice> : null}
          {refused && !dateError && (!editable || full) && (
            <Notice tone="warning">{full ? "Ngày này đã đủ 10 bữa nên chưa ghi thêm được."
              : submitting || day?.submittedAt ? "Ngày này đã nộp cho huấn luyện viên nên không ghi thêm được."
                : "Bạn chỉ có thể xem bữa ăn ngày này nên không ghi thêm được."}</Notice>
          )}
          {others.length > 0 && (
            <Sheet style={{ padding: 16, gap: 12 }}>
              <Text style={type.label}>Ngày còn mục chưa gửi</Text>
              <View style={styles.days}>
                {others.map(key => (
                  <Action key={key} label={shortDate.format(new Date(key + "T12:00:00+07:00"))}
                    onPress={() => change(key)} />
                ))}
              </View>
            </Sheet>
          )}
          {offline && mealList}
          {query.isError && !networkError && <Notice>{userMessage(query.error)}</Notice>}
          {dateError && !editor && <Notice>{dateError}</Notice>}
          {(query.isError || queue.error) && <Action label="Thử lại" busy={query.isFetching} onPress={reload} />}
          {empty && <FirstMeal camera={() => edit({ camera: true })} plan={followPlan}
            today={dateKey === today} coaching={day?.accessMode === "coaching"} known={!!day} />}
          {day && hasMeals && (
            <View style={{ marginHorizontal: -4, gap: 8 }}>
              <NutritionSummary value={day.dailyTotals} target={day.assignment?.totals} />
              {partial && <Text style={[type.small, { marginHorizontal: 4 }]}>
                Chỉ tính các bữa đã gửi và có dữ liệu dinh dưỡng.
              </Text>}
            </View>
          )}
          {day?.submittedAt && day.accessMode === "coaching"
            ? <Text style={layout.accent}>Đã nộp dinh dưỡng</Text>
            : day && !day.canEdit && <Text style={type.label}>Bạn chỉ có thể xem bữa ăn ngày này.</Text>}
          {!offline && mealList}
          {day && <PlannedRows day={day} available={available} full={!editable || full}
            onAdd={planned => edit({ planned })} />}
          {day && !hasMeals && !editable && <Text style={type.body}>Bạn chưa ghi bữa nào trong ngày.</Text>}
          {editable && <Action label="Thêm bữa ăn" tone={hasMeals ? "secondary" : "link"} disabled={full}
            style={!hasMeals && { marginTop: -16 }} onPress={() => edit({})} />}
          {full && <Text style={[type.small, { marginTop: -12 }]}>Bạn đã ghi đủ 10 bữa trong ngày.</Text>}
          {day?.accessMode === "coaching" && editable && hasMeals && (
            <SubmitDay confirm={confirm} today={dateKey === today} eaten={eaten} problem={problem}
              onConfirm={setConfirm} onSubmit={submit} />
          )}
          {day?.journalId && day.accessMode === "coaching" && (
            <MealComments key={day.journalId} journalId={day.journalId} />
          )}
          {day && <MealPlan key={dateKey} day={day} pending={active.length > 0 || !editable} />}
        </View>
      )}
      {capture && <MealCapture {...capture} queue={queue} available={available} dateError={dateError}
        close={closeEditor} />}
    </Page>
  );
}

export default function Meals() {
  const { session } = useMember();
  const { dateKey } = useLocalSearchParams<{ dateKey?: string }>();
  const initial = todayParams.safeParse({ dateKey }).success ? dateKey : undefined;
  if (!session.device) return <Page tab><Notice>Không mở được kho bữa ăn. Hãy khởi động lại ứng dụng.</Notice></Page>;
  return <MealDayScreen key={initial ?? "today"} initial={initial} queue={session.device.queue} />;
}

const styles = StyleSheet.create({
  body: { gap: 24, paddingHorizontal: 20, paddingTop: 16 },
  days: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
