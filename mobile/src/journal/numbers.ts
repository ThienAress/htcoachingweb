const grouped = /^\d{1,3}(?:[.,]\d{3})+$/;

export function numberValue(raw: string, integer = false) {
  const text = raw.trim();
  // Số bước hiện dấu chấm hàng nghìn, nên "6.200" là 6200 chứ không phải 6,2.
  const clean = integer && grouped.test(text) ? text.replace(/[.,]/g, "") : text.replace(",", ".");
  if (!clean) return null;
  return /^\d+(?:\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

export const numberText = (value: number | null) => value === null ? "" : String(value).replace(".", ",");

export type Numeric = { label: string; min: number; max: number; integer?: boolean };

export function invalidNumber(value: string, { min, max, integer }: Numeric) {
  const numeric = numberValue(value, integer);
  return numeric !== null &&
    (!Number.isFinite(numeric) || numeric < min || numeric > max || (!!integer && !Number.isInteger(numeric)));
}

const whole = new Intl.NumberFormat("vi-VN");

export function rangeMessage({ min, max, integer }: Numeric) {
  return `Nhập số${integer ? " nguyên" : ""} từ ${whole.format(min)} đến ${whole.format(max)}.`;
}
