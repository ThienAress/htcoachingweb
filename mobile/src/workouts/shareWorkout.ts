import { printToFileAsync } from "expo-print";
import { isAvailableAsync } from "expo-sharing";
import { shareFile } from "../ui/shareFile";
import type { PlanEntry } from "./planner";
import { workoutHtml } from "./workoutPdf";

export async function shareWorkout(entries: PlanEntry[]) {
  if (!entries.length || !(await isAvailableAsync())) return false;
  const { uri } = await printToFileAsync({ html: workoutHtml(entries), width: 595, height: 842 });
  await shareFile(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Lưu hoặc chia sẻ lịch tập" });
  return true;
}
