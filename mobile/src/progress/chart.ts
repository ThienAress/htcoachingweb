export type Reading = { dateKey: string; value: number | null };
type Point = { dateKey: string; value: number; x: number; y: number };

/** Các vạch chia tròn số nằm trong khung, ví dụ 64, 65, 66. */
function niceTicks(low: number, high: number) {
  const rough = (high - low) / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = unit * ([1, 2, 5].find(factor => factor * unit >= rough) ?? 10);
  const ticks: number[] = [];
  for (let index = Math.ceil(low / step); index * step <= high; index += 1) ticks.push(Number((index * step).toFixed(6)));
  return ticks;
}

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
  const points: Point[] = [];
  const segments: Point[][] = [];
  let connect = false;
  for (const { dateKey, value } of sorted) {
    if (value === null) {
      connect = false;
      continue;
    }
    const x = duration ? 8 + (Date.parse(dateKey) - from) / duration * (width - 16) : width / 2;
    const point = { dateKey, value, x, y: y(value) };
    points.push(point);
    if (connect) segments.at(-1)?.push(point);
    else segments.push([point]);
    connect = true;
  }
  const line = (segment: Point[]) => segment.map(point => point.x.toFixed(2) + " " + point.y.toFixed(2)).join(" L");
  const path = segments.map(segment => "M" + line(segment)).join("");
  const area = segments.filter(segment => segment.length > 1).map(segment =>
    `M${segment[0]?.x.toFixed(2)} 160 L${line(segment)} L${segment.at(-1)?.x.toFixed(2)} 160Z`).join("");
  const lonely = segments.flatMap(segment => segment.length === 1 ? segment : []);
  return {
    path, area, lonely, points, y, ticks: levels ?? niceTicks(low, high), firstDate: first.dateKey, lastDate: last.dateKey,
  };
}

export const dayLabel = (key: string) => key.split("-").reverse().join("/");
const decimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 });
const whole = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const hours = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const tenths = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Số viết lớn ở đầu mục luôn có một số lẻ với cân nặng và vòng đo, để không nhảy bề rộng khi đổi mục. */
export const headLabel = (value: number, unit: string) =>
  unit === "kg" || unit === "cm" ? tenths.format(value) : amountLabel(value, unit);
export const numberLabel = (value: number) => decimal.format(value);

export function amountLabel(value: number, unit: string) {
  return unit === "giờ" || unit === "lít" ? hours.format(value)
    : unit === "ml" || unit === "bước" ? whole.format(value) : decimal.format(value);
}

export function withUnit(value: number, unit: string) {
  const amount = amountLabel(value, unit);
  return unit === "%" ? amount + "%" : (amount + " " + unit).trim();
}

export function changeLabel(delta: number, unit: string) {
  if (!delta) return "Không đổi";
  return (delta > 0 ? "Tăng " : "Giảm ") + withUnit(Math.abs(delta), unit === "%" ? "điểm" : unit);
}
