import { muscleLabel, sectionLabel } from "./labels";

export const muscleGroups = ["leg", "glutes", "chest", "back", "shoulder", "arms", "abs", "cardio"].map(muscleLabel);

export const workoutSections: { name: string; hint: string; timed: boolean }[] = [
  { name: "WARM UP", hint: "Làm nóng toàn bộ cơ thể trước khi tập.", timed: true },
  { name: "STRENGTH PREPARATION", hint: "Kích hoạt các nhóm cơ sẽ dùng trong phần tập chính.", timed: false },
  { name: "COMPOUND TRAINING", hint: "Các bài tập sử dụng nhiều nhóm cơ và khớp cùng lúc.", timed: false },
  { name: "ISOLATION TRAINING", hint: "Tập trung vào một nhóm cơ riêng biệt.", timed: false },
  { name: "COOLDOWN / STRETCHING", hint: "Thả lỏng và kéo giãn cơ sau buổi tập.", timed: true },
];

/** Các phần cho HLV hoặc khách chọn khi thêm bài. `timed` là phần chỉ ghi thời lượng. */
export type EntrySection = { key: string; label: string; hint: string; timed: boolean };
export const entrySections: EntrySection[] = workoutSections.map(({ name, hint, timed }) =>
  ({ key: name, label: sectionLabel(name), hint, timed }));

export type PlanEntry = {
  id: string;
  group: string;
  section: string;
  name: string;
  muscle?: string;
  imageUrl?: string | null;
  sets: string;
  reps: string;
  tempo: string;
  duration: string;
  tips: string;
};

export function newEntry(group = "", name = ""): PlanEntry {
  return { id: "", group, name, section: "COMPOUND TRAINING", sets: "3", reps: "10", tempo: "", duration: "", tips: "" };
}

// "Chân + Cơ mông" đọc gọn thành "Chân, mông". Tên buổi tự đặt giữ nguyên.
export const shortMuscle = (group: string) => group.replace(/^Cơ (.)/, (_, first: string) => first.toUpperCase());
export function sessionTitle(group: string) {
  const muscles = group.split(" + ");
  if (!muscles.every(muscle => muscleGroups.includes(muscle))) return group;
  return muscles.map((muscle, index) => index ? shortMuscle(muscle).toLowerCase() : shortMuscle(muscle)).join(", ");
}

export function entryDetails(entry: Pick<PlanEntry, "sets" | "reps" | "tempo" | "duration">) {
  return [
    entry.sets && entry.sets + " sets",
    entry.reps && entry.reps + " reps",
    entry.tempo && "Nhịp " + entry.tempo,
    entry.duration && "Thời lượng " + entry.duration,
  ].filter(Boolean).join(", ");
}

export function groupEntries(entries: PlanEntry[]) {
  const groups = new Map<string, PlanEntry[]>();
  for (const entry of entries) {
    const rows = groups.get(entry.group);
    if (rows) rows.push(entry);
    else groups.set(entry.group, [entry]);
  }
  return Array.from(groups, ([group, rows]) => ({
    group,
    sections: workoutSections.map(({ name }) => ({
      name, label: sectionLabel(name), exercises: rows.filter(row => row.section === name),
    })).filter(section => section.exercises.length > 0),
  }));
}
