import { shiftDateKey } from "../ui/dates";

export const monday = (day: string) => shiftDateKey(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
export const trainerLabel = (name: string) => name && !/^HLV\b/i.test(name) ? "HLV " + name : name;
export const displayDay = (dateKey: string) => dateKey.split("-").reverse().join("/");
export const planStatus = { published: "Đã giao", completed: "Đã hoàn thành" };
const sections: Record<string, string> = {
  MAIN: "Bài tập chính", STRENGTH: "Tập sức mạnh (Strength)", "STRENGTH TRAINING": "Tập sức mạnh (Strength)",
  "WARM UP": "Khởi động", "STRENGTH PREPARATION": "Chuẩn bị sức mạnh",
  "ISOLATION TRAINING": "Bài tập cô lập", "COMPOUND TRAINING": "Bài tập đa khớp",
  "COOLDOWN / STRETCHING": "Thả lỏng và giãn cơ",
};
const muscles: Record<string, string> = {
  chest: "Cơ ngực", legs: "Chân", leg: "Chân", back: "Cơ lưng", calves: "Cơ bắp chân",
  shoulders: "Cơ vai", shoulder: "Cơ vai", forearms: "Cơ cẳng tay", cardio: "Tim mạch",
  "abs / waist": "Cơ bụng / Eo", "biceps / triceps": "Cơ tay trước / Tay sau", arms: "Cơ tay",
  "thighs / hamstrings": "Cơ đùi trước / Đùi sau", glutes: "Cơ mông", abs: "Cơ bụng", core: "Cơ trung tâm",
};
export const sectionLabel = (value: string) => sections[value.toUpperCase()] ?? value;
export const muscleLabel = (value: string) => muscles[value.toLowerCase()] ?? value;
export const exerciseType = (value: string) => ({
  Boxing: "Quyền Anh (Boxing)", Gym: "Tập thể hình", Stretching: "Giãn cơ", Cardio: "Tim mạch (Cardio)",
} as Record<string, string>)[value] ?? value;
