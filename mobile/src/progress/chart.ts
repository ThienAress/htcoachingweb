export type Reading = { dateKey: string; value: number | null };

export function chartModel(readings: Reading[], width: number, levels?: number[]) {
  const sorted = [...readings].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const values = sorted.flatMap(row => row.value === null ? [] : [row.value]);
  const first = sorted[0];
  const last = sorted.at(-1);
  if (!first || !last || !values.length) return null;
  const minimum = Math.min(...(levels ?? values));
  const maximum = Math.max(...(levels ?? values));
  const padding = levels ? 0 : Math.max(0.5, (maximum - minimum) * 0.15);
  const low = Math.max(0, minimum - padding);
  const high = maximum + padding;
  const y = (value: number) => 12 + (high - value) / (high - low) * 136;
  const from = Date.parse(first.dateKey);
  const duration = Date.parse(last.dateKey) - from;
  const points = [];
  let path = "";
  let connect = false;
  for (const { dateKey, value } of sorted) {
    if (value === null) {
      connect = false;
      continue;
    }
    const x = duration ? 8 + (Date.parse(dateKey) - from) / duration * (width - 16) : width / 2;
    const vertical = y(value);
    path += (connect ? " L" : "M") + x.toFixed(2) + " " + vertical.toFixed(2);
    points.push({ dateKey, value, x, y: vertical });
    connect = true;
  }
  const ticks = levels ?? [low, (low + high) / 2, high];
  return { path, points, y, ticks, firstDate: first.dateKey, lastDate: last.dateKey };
}

export const dayLabel = (key: string) => key.split("-").reverse().join("/");
const decimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const whole = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const hours = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
export const numberLabel = (value: number) => decimal.format(value);

export function withUnit(value: number, unit: string) {
  const amount = unit === "giờ" ? hours.format(value)
    : unit === "ml" || unit === "bước" ? whole.format(value) : decimal.format(value);
  return unit === "%" ? amount + "%" : (amount + " " + unit).trim();
}

export function deltaLabel(delta: number, unit: string) {
  const prefix = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return prefix + withUnit(Math.abs(delta), unit === "%" ? "điểm %" : unit);
}
