import { todayParams } from "@htcoaching/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ApiError, userMessage } from "../src/api/client";
import { useMember } from "../src/auth/AuthGate";
import { MealCapture, type Editor } from "../src/meals/MealCapture";
import { useMealLaunch } from "../src/meals/MealLaunch";
import { MealComments } from "../src/meals/MealComments";
import { MealList, Totals } from "../src/meals/MealList";
import { MealPlan } from "../src/meals/MealPlan";
import type { MealQueue } from "../src/meals/queue";
import type { MealJob } from "../src/meals/storage";
import { color, space, type } from "../src/theme";
import { Action, Loading, Notice, Page } from "../src/ui/controls";
import { fullDate, shiftDateKey, shortDate } from "../src/ui/dates";
import { layout } from "../src/ui/QueryContent";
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
  const day = query.data;
  const offline = query.error instanceof ApiError && query.error.status === 0;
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
    ?? (quick && !refused && editable && !full ? { dateKey, camera: request.kind === "camera" } : undefined);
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

  return (
    <Page tab refreshing={query.isRefetching} onRefresh={reload}>
      <View style={layout.stack}>
        <Text style={type.screen} accessibilityRole="header">Bữa ăn</Text>
        <Text style={type.small}>Chọn ngày để ghi lại bữa ăn và xem nhận xét của huấn luyện viên.</Text>
        <View style={layout.row}>
          <Action label="Thực đơn" onPress={() => router.push("/meal-plans")} />
          <Action label="Tính TDEE" onPress={() => router.push("/tdee")} />
          <Action label="Công thức nấu ăn" onPress={() => router.push("/recipes")} />
        </View>
        <Text style={type.label} accessibilityLiveRegion="polite">
          {fullDate.format(new Date(dateKey + "T12:00:00+07:00"))}
        </Text>
        <View style={layout.row}>
          <Action label="Trước" accessibilityLabel="Ngày trước" onPress={() => change(shiftDateKey(dateKey, -1))} />
          {dateKey === today ? <Text style={layout.accent}>Hôm nay</Text>
            : <Action label="Về hôm nay" onPress={() => change(today)} />}
          <Action label="Sau" accessibilityLabel="Ngày tiếp theo" onPress={() => change(shiftDateKey(dateKey, 1))} />
        </View>
      </View>
      {queue.error ? <Notice>{queue.error}</Notice> : null}
      {refused && !dateError && (!editable || full) && (
        <Notice>{full ? "Ngày này đã đủ 10 bữa nên chưa ghi thêm được."
          : submitting || day?.submittedAt ? "Ngày này đã nộp cho huấn luyện viên nên không ghi thêm được."
            : "Bạn chỉ có thể xem bữa ăn ngày này nên không ghi thêm được."}</Notice>
      )}
      {others.length > 0 && (
        <View style={layout.card}>
          <Text style={type.label}>Ngày còn mục chưa gửi</Text>
          <View style={styles.days}>
            {others.map(key => (
              <Action key={key} label={shortDate.format(new Date(key + "T12:00:00+07:00"))}
                onPress={() => change(key)} />
            ))}
          </View>
        </View>
      )}
      {query.isPending && <Loading label="Đang tải bữa ăn…" />}
      {query.isError && <Notice>{userMessage(query.error)}</Notice>}
      {dateError && !editor && <Notice>{dateError}</Notice>}
      {(query.isError || queue.error) && <Action label="Thử lại" onPress={reload} />}
      {day && (
        <View style={[layout.card, styles.totals]}>
          <Text style={type.heading} accessibilityRole="header">Dinh dưỡng đã ghi</Text>
          <Totals value={day.dailyTotals} />
          <Text style={type.small}>Tổng từ các bữa đã ăn có dữ liệu dinh dưỡng và đã gửi thành công.</Text>
          {day.submittedAt && day.accessMode === "coaching"
            ? <Text style={layout.accent}>Đã nộp dinh dưỡng</Text>
            : !day.canEdit && <Text style={type.label}>Bạn chỉ có thể xem bữa ăn ngày này.</Text>}
        </View>
      )}
      {editable && <Action label="Thêm bữa ăn" icon={<Plus size={20} color={color.surface} />}
        tone="primary" disabled={full} onPress={() => edit({})} />}
      {full && <Text style={type.small}>Bạn đã ghi đủ 10 bữa trong ngày.</Text>}
      {day && <MealPlan key={dateKey} day={day} available={available} full={!editable || full}
        pending={active.length > 0 || !editable} onAdd={planned => edit({ planned })} />}
      {(day || active.length > 0) && (
        <MealList day={day} jobs={active} queue={queue} edit={edit} disabled={!editable} />
      )}
      {day?.accessMode === "coaching" && editable && (
        <View style={layout.stack}>
          {confirm ? (
            <>
              <Text style={type.body}>
                Sau khi nộp, bạn không thể sửa bữa ăn trong ngày. Các bữa đang chờ sẽ được gửi trước khi nộp.
              </Text>
              {problem ? <Notice>{problem}</Notice> : null}
              <Action label="Xác nhận nộp" tone="primary" disabled={!eaten} onPress={submit} />
              <Action label="Huỷ" onPress={() => setConfirm(false)} />
            </>
          ) : (
            <>
              {!eaten && <Text style={type.small}>Xác nhận ít nhất một bữa đã ăn để nộp cho huấn luyện viên.</Text>}
              <Action label="Nộp dinh dưỡng" disabled={!eaten} onPress={() => setConfirm(true)} />
            </>
          )}
        </View>
      )}
      {day?.journalId && day.accessMode === "coaching" && (
        <MealComments key={day.journalId} journalId={day.journalId} />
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
  totals: { backgroundColor: color.subtle, gap: space.md },
  days: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
