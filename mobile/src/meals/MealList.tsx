import type { MealDay, MealEntry, MealTotals } from "@htcoaching/contracts";
import { Image } from "expo-image";
import CheckCircle from "lucide-react-native/icons/circle-check";
import Clock from "lucide-react-native/icons/clock";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { userMessage } from "../api/client";
import { color, radius, size, space, type } from "../theme";
import { Action, Notice } from "../ui/controls";
import { layout } from "../ui/QueryContent";
import type { Editor } from "./MealCapture";
import { MealPhoto } from "./MealPhoto";
import type { MealQueue } from "./queue";
import type { Job, MealJob } from "./storage";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const labels = { eaten: "Đã ăn", skipped: "Bỏ bữa", changed: "Đã điều chỉnh" };

export function Totals({ value }: { value: MealTotals }) {
  return (
    <View style={styles.totals}>
      <Text style={layout.accent}>{number.format(value.calories)} kcal</Text>
      <Text style={type.small}>Đạm {number.format(value.protein)} g</Text>
      <Text style={type.small}>Tinh bột {number.format(value.carb)} g</Text>
      <Text style={type.small}>Béo {number.format(value.fat)} g</Text>
    </View>
  );
}

type Props = {
  day?: MealDay;
  jobs: Job[];
  queue: MealQueue;
  edit: (target: Editor) => void;
  disabled: boolean;
};

function SentMeal({ entry, edit }: { entry: MealEntry; edit?: () => void }) {
  const name = entry.mealName || entry.label;
  return (
    <View style={layout.card}>
      <View style={layout.row}>
        <Text style={[type.heading, layout.fill]}>{name}</Text>
        <View style={[styles.badge, styles.sent]}>
          <CheckCircle color={color.success} size={16} />
          <Text style={[type.caption, styles.success]}>Đã gửi</Text>
        </View>
      </View>
      <Text style={type.small}>{entry.mode === "recipe" ? "Công thức · " : ""}{labels[entry.status]}</Text>
      {entry.description ? <Text style={type.body}>{entry.description}</Text> : null}
      {entry.actualFoods.map(item => (
        <Text style={type.body} key={item.foodId}>{item.label} · {item.amountGrams} g</Text>
      ))}
      {entry.note ? <Text style={type.small}>{entry.note}</Text> : null}
      {entry.photoId && <MealPhoto key={entry.photoId} id={entry.photoId} label={name} />}
      {entry.status === "eaten" && entry.actualTotals && <Totals value={entry.actualTotals} />}
      {edit && <Action label="Sửa bữa ăn" accessibilityLabel={"Sửa " + name} onPress={edit} />}
    </View>
  );
}

function LocalMeal({ job, queue, edit }: { job: Job; queue: MealQueue; edit?: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const pending = job.state === "waiting";
  const sending = job.state === "sending";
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
    <View style={layout.card}>
      <View style={layout.row}>
        <Text style={[type.heading, layout.fill]}>{title}</Text>
        <View style={styles.badge}>
          <Clock color={color.primary} size={16} />
          <Text style={[type.caption, styles.orange]} accessibilityLiveRegion="polite">
            {sending ? "Đang gửi" : pending ? "Đang chờ gửi" : "Chưa gửi được"}
          </Text>
        </View>
      </View>
      {job.kind === "meal" && (
        <>
          {job.body.mode === "manual" && <Text style={type.body}>{job.body.description}</Text>}
          {job.body.mode === "follow_plan" && <Text style={type.body}>{labels[job.body.status]}</Text>}
          {job.body.note ? <Text style={type.small}>{job.body.note}</Text> : null}
          {preview ? <Image style={styles.photo} source={{ uri: preview }} accessible
            accessibilityLabel={"Ảnh " + title + " trên máy"} cachePolicy="none" /> : null}
        </>
      )}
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
            ? "Bỏ bữa này trên máy và huỷ yêu cầu nộp đang chờ của ngày này?"
            : "Huỷ yêu cầu nộp đang chờ?"}</Text>
          <View style={layout.row}>
            <Action label="Giữ lại" onPress={() => setConfirm(false)} />
            <Action label="Xác nhận bỏ" tone="danger" onPress={() => act(true)} />
          </View>
        </>
      ) : <Action label={job.kind === "meal" ? "Bỏ khỏi hàng đợi" : "Huỷ nộp"} tone="danger"
        accessibilityLabel={"Bỏ khỏi hàng đợi " + title} onPress={() => setConfirm(true)} />)}
    </View>
  );
}

export function MealList({ day, jobs, queue, edit, disabled }: Props) {
  const meals = jobs.filter((job): job is MealJob => job.kind === "meal");
  const logged = day?.entries.filter(entry => !meals.some(job => job.id === entry.entryId)) ?? [];
  const submission = jobs.find(job => job.kind === "submit");
  return (
    <View style={layout.stack}>
      <View style={layout.row}>
        <Text style={type.heading} accessibilityRole="header">Bữa đã ghi</Text>
        <Text style={type.small}>{meals.length + logged.length}/10 bữa</Text>
      </View>
      {!meals.length && !logged.length && day && <Text style={type.body}>Bạn chưa ghi bữa nào trong ngày.</Text>}
      {meals.map(job => {
        const body = job.body;
        const planned = body.mode === "follow_plan"
          ? day?.assignment?.meals.find(item => item.key === body.plannedMealKey) : undefined;
        return <LocalMeal key={job.id} job={job} queue={queue}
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
  photo: { height: size.thumb, width: size.thumb, borderRadius: radius.md },
  badge: {
    flexDirection: "row", alignItems: "center", gap: space.xs, backgroundColor: color.subtle,
    paddingVertical: space.xs, paddingHorizontal: space.sm, borderRadius: radius.lg,
  },
  sent: { backgroundColor: color.successBg },
  success: { color: color.success },
  orange: { color: color.primary },
});
