import CoachingDay from "../models/CoachingDay.js";

// Web dùng ô `weight` cho thời gian nghỉ và coi giá trị cũ "Tạ vừa sức" là 60 giây.
export const restOf = weight => !weight || weight === "Tạ vừa sức" ? "60s" : weight;

/** Danh sách ngày, mới nhất trước. App của HLV và của khách cùng dùng, chỉ khác bộ lọc. */
export async function onlineWorkoutPage(filter, { page = 1, limit = 20 }) {
  const [days, total] = await Promise.all([
    CoachingDay.find(filter).select("dateString title clientStatus exercises.completed")
      .sort({ date: -1, _id: -1 }).skip((page - 1) * limit).limit(Number(limit)).lean(),
    CoachingDay.countDocuments(filter),
  ]);
  return {
    page: Number(page), limit: Number(limit), total,
    items: days.map(({ dateString, title, clientStatus, exercises = [] }) => ({
      dateKey: dateString, title, completed: clientStatus === "completed", exerciseCount: exercises.length,
      completedCount: exercises.filter(item => item.completed).length,
    })),
  };
}

/** Bài tập của ngày đã qua `serializeCoachingPlanMedia`, nên video của khách đã là đường dẫn ký tạm. */
export const onlineExercise = item => ({
  id: String(item._id), name: item.name, sets: item.sets ?? 0, reps: item.reps || "", rest: restOf(item.weight),
  videoUrl: item.videoUrl || "", videoUrl2: item.videoUrl2 || "", completed: Boolean(item.completed),
  feedback: item.clientFeedbackNote || "",
  feedbackVideoUrl: item.clientFeedbackVideo?.startsWith("https://") ? item.clientFeedbackVideo : null,
});
