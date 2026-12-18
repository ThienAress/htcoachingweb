export function numberValue(raw: string) {
  const clean = raw.trim().replace(",", ".");
  if (!clean) return null;
  return /^\d+(?:\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

export type Numeric = { label: string; min: number; max: number; integer?: boolean };

export function invalidNumber(value: string, { min, max, integer }: Numeric) {
  const numeric = numberValue(value);
  return numeric !== null &&
    (!Number.isFinite(numeric) || numeric < min || numeric > max || (!!integer && !Number.isInteger(numeric)));
}
