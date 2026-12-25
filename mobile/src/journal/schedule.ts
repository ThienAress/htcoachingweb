const names = ["thứ 2", "thứ 3", "thứ 4", "thứ 5", "thứ 6", "thứ 7", "chủ nhật"];

export function scheduleText(daysOfWeek: readonly number[]) {
  const days = [...daysOfWeek].sort((a, b) => a - b);
  const first = days[0];
  const last = days.at(-1);
  if (first === undefined || last === undefined) return "";
  if (days.length === names.length) return "Mỗi ngày";
  const text = days.length > 2 && last - first === days.length - 1
    ? `${names[first]} tới ${names[last]}` : days.map(day => names[day]).join(", ");
  return text.charAt(0).toLocaleUpperCase("vi-VN") + text.slice(1);
}
