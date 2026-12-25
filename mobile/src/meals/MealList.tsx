import type { MealDay, MealEntry, MealTotals } from "@htcoaching/contracts";
import { Image } from "expo-image";
import CheckCircle from "lucide-react-native/icons/circle-check";
import Trash2 from "lucide-react-native/icons/trash-2";
import { IconButton } from "../ui/Surfaces";
import Pencil from "lucide-react-native/icons/pencil";
import Clock from "lucide-react-native/icons/clock";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { userMessage } from "../api/client";
import { hour } from "../ui/dates";
import { amount } from "../ui/Nutrition";
import { MealRow } from "./MealRow";
import { space, type, useTheme } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import type { Editor } from "./MealCapture";
import { MealPhoto } from "./MealPhoto";
import type { MealQueue } from "./queue";
import type { Job, MealJob } from "./storage";
import { Text } from "../ui/Text";

const labels = { eaten: "Đã ăn", skipped: "Bỏ bữa", changed: "Đã điều chỉnh" };

export function Totals({ value }: { value: MealTotals }) {
  return (
    <View style={styles.totals}>
      <Text style={layout.accent}>{amount(value.calories)} kcal</Text>
      <Text style={type.small}>Đạm {amount(value.protein)} g</Text>
      <Text style={type.small}>Tinh bột {amount(value.carb)} g</Text>
      <Text style={type.small}>Béo {amount(value.fat)} g</Text>
    </View>
  );
}

type Props = {
  day?: MealDay;
  jobs: Job[];
  queue: MealQueue;
  edit: (target: Editor) => void;
  disabled: boolean;
  offline?: boolean;
};

function SentMeal({ entry, edit }: { entry: MealEntry; edit?: () => void }) {
  const c = useTheme();
  const name = entry.mealName || entry.label;
  const eaten = entry.status === "eaten" ? entry.actualTotals : null;
  const detail = (
    <>
      <View style={layout.row}>
        <Text style={[type.label, { fontSize: 17, lineHeight: 24 }]}>{name}</Text>
        {entry.recordedAt && <Text style={type.small}>{hour.format(new Date(entry.recordedAt))}</Text>}
      </View>
      {entry.description ? <Text style={[type.body, { color: c.secondary }]}>{entry.description}</Text> : null}
      {entry.actualFoods.map(item => (
        <Text style={[type.body, { color: c.secondary }]} key={item.foodId}>
          {item.label}: {amount(item.amountGrams)} g
        </Text>
      ))}
      {entry.note ? <Text style={type.small}>{entry.note}</Text> : null}
      <View style={styles.meta}>
        {eaten && <Text style={[type.label, { fontSize: 15 }]}>{amount(eaten.calories)} kcal</Text>}
        <View style={[styles.badge, { backgroundColor: c.successBg }]}>
          <CheckCircle color={c.success} size={14} />
          <Text style={[type.caption, { color: c.success, flexShrink: 1 }]}>Đã gửi</Text>
        </View>
        {entry.mode === "recipe" && <Text style={type.small}>Công thức</Text>}
        {entry.status !== "eaten" && <Text style={type.small}>{labels[entry.status]}</Text>}
        {edit && <Pencil size={16} color={c.secondary} />}
      </View>
      {eaten && <Text style={type.small}>
        Đạm {amount(eaten.protein)} g, tinh bột {amount(eaten.carb)} g, béo {amount(eaten.fat)} g
      </Text>}
    </>
  );
  return (
    <MealRow photo={entry.photoId && <MealPhoto tile key={entry.photoId} id={entry.photoId} label={name} />}>
      {edit ? (
        <Pressable accessibilityRole="button" accessibilityLabel={"Sửa " + name} onPress={edit}
          style={{ minHeight: 104, justifyContent: "center" }}>
          {detail}
        </Pressable>
      ) : detail}
    </MealRow>
  );
}

function LocalMeal({ job, queue, edit, offline }: {
  job: Job; queue: MealQueue; edit?: () => void; offline?: boolean;
}) {
  const c = useTheme();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const pending = job.state === "waiting";
  const sending = job.state === "sending";
  const waiting = offline ? "Chờ gửi" : "Đang chờ gửi";
  const title = job.kind === "meal" ? job.label : "Nộp dinh dưỡng";
  const preview = job.kind === "meal" && queue.photo(job);
  async function act(remove: boolean) {
    setError("");
    try {
      if (remove) queue.discard(job.id);
      else await queue.retry(job.id);
    } catch (reason) {
      setError(userMessage(reason, "Chưa cập nhật được bữa trên máy. Hãy thử lại."));
    }
  }
  return (
    <View style={layout.stack}>
      <MealRow photo={preview && <Image style={styles.photo} source={{ uri: preview }} accessible
        accessibilityLabel={"Ảnh " + title + " trên máy"} cachePolicy="none" contentFit="cover" />}>
        <View style={{ gap: 4 }}>
          <Text style={type.heading}>{title}</Text>
          {job.kind === "meal" && (
            <>
              {job.body.mode === "manual" && <Text style={[type.body, { color: c.secondary }]}>{job.body.description}</Text>}
              {job.body.mode === "follow_plan" && <Text style={type.body}>{labels[job.body.status]}</Text>}
              {job.body.note ? <Text style={type.small}>{job.body.note}</Text> : null}
            </>
          )}
          <View style={layout.row}>
            <View style={[styles.badge, { backgroundColor: c.warningBg }]}>
              <Clock color={c.warning} size={14} />
              <Text style={[type.caption, { color: c.warning, flexShrink: 1 }]} accessibilityLiveRegion="polite">
                {sending ? "Đang gửi" : pending ? waiting : "Chưa gửi được"}
              </Text>
            </View>
            {job.kind === "meal" && !sending && !confirm && (
              <IconButton label={"Bỏ khỏi hàng đợi " + title} soft style={{ marginBottom: -18 }}
                onPress={() => setConfirm(true)}>
                <Trash2 color={c.danger} size={18} />
              </IconButton>
            )}
          </View>
        </View>
      </MealRow>
      {job.message && <Notice>{job.message}</Notice>}
      {error ? <Notice>{error}</Notice> : null}
      {!sending && !pending && (
        <View style={layout.row}>
          <Action label="Thử lại" onPress={() => act(false)} />
          {edit && <Action label="Sửa" accessibilityLabel={"Sửa " + title} onPress={edit} />}
        </View>
      )}
      {!sending && (confirm ? (
        <>
          <Text style={type.small}>{job.kind === "meal"
            ? "Bỏ bữa này trên máy và hủy yêu cầu nộp đang chờ của ngày này?"
            : "Hủy yêu cầu nộp đang chờ?"}</Text>
          <View style={layout.row}>
            <Action label="Giữ lại" onPress={() => setConfirm(false)} />
            <Action label="Xác nhận bỏ" tone="danger" onPress={() => act(true)} />
          </View>
        </>
      ) : job.kind === "submit" && <Action label="Hủy nộp" tone="danger"
        accessibilityLabel={"Bỏ khỏi hàng đợi " + title} onPress={() => setConfirm(true)} />)}
    </View>
  );
}

export function MealList({ day, jobs, queue, edit, disabled, offline }: Props) {
  const meals = jobs.filter((job): job is MealJob => job.kind === "meal");
  const logged = day?.entries.filter(entry => !meals.some(job => job.id === entry.entryId)) ?? [];
  const submission = jobs.find(job => job.kind === "submit");
  return (
    <View style={{ gap: 24 }}>
      {meals.map(job => {
        const body = job.body;
        const planned = body.mode === "follow_plan"
          ? day?.assignment?.meals.find(item => item.key === body.plannedMealKey) : undefined;
        return <LocalMeal key={job.id} job={job} queue={queue} offline={offline}
          edit={() => edit({ pending: job, planned })} />;
      })}
      {logged.map(entry => {
        const planned = day?.assignment?.meals.find(item => item.key === entry.plannedMealKey);
        const editable = !disabled && entry.editCount < 1 && (entry.mode !== "follow_plan" || planned);
        return <SentMeal key={entry.entryId} entry={entry}
          edit={editable ? () => edit({ entry, planned }) : undefined} />;
      })}
      {submission && <LocalMeal job={submission} queue={queue} />}
    </View>
  );
}

const styles = StyleSheet.create({
  totals: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.xs, alignItems: "baseline" },
  photo: { height: 104, width: 104, borderRadius: 18 },
  meta: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 4 },
  badge: {
    flexDirection: "row", alignItems: "center", gap: space.xs, maxWidth: "100%",
    paddingVertical: space.xs, paddingHorizontal: space.sm, borderRadius: 16,
  },
});
