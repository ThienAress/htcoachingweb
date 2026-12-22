const timeZone = "Asia/Ho_Chi_Minh";
const dateParts = { year: "numeric", month: "2-digit", day: "2-digit", timeZone } as const;
const keyFormat = new Intl.DateTimeFormat("en-CA", dateParts);
export const hour = new Intl.DateTimeFormat("vi-VN", { timeZone, hour: "2-digit", minute: "2-digit" });
export const dayTitle = new Intl.DateTimeFormat("vi-VN", { timeZone, weekday: "long", day: "numeric", month: "long" });
export const shortDate = new Intl.DateTimeFormat("vi-VN", dateParts);
export const dateTime = new Intl.DateTimeFormat("vi-VN", {
  ...dateParts, hour: "2-digit", minute: "2-digit",
});
export const fullDate = new Intl.DateTimeFormat("vi-VN", {
  ...dateParts, weekday: "long", month: "long",
});

export function vietnamDateKey(date = new Date()) {
  const parts = Object.fromEntries(keyFormat.formatToParts(date).map(part => [part.type, part.value]));
  return [parts.year, parts.month, parts.day].join("-");
}

export function shiftDateKey(key: string, days: number) {
  const date = new Date(key + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
