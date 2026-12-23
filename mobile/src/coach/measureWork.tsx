import type { CoachAssessmentSheet } from "@htcoaching/contracts";
import { randomUUID } from "expo-crypto";
import { createContext, useContext, useState, type ReactNode } from "react";
import { invalidNumber, numberText, numberValue } from "../journal/numbers";
import { regions, type Region } from "../progress/BodyRegions";
import type { SelectedClient } from "./ClientProfile";

export type Kind = "lean" | "fat";
export const measureFields = {
  lean: { name: "Khối nạc", kg: "leanKg", percent: "leanReferencePercent" },
  fat: { name: "Khối mỡ", kg: "fatKg", percent: "fatReferencePercent" },
} as const;
type Field = keyof CoachAssessmentSheet["segments"][Region];
/** Máy chủ không đặt trần. Trần ở đây chỉ để bắt lỗi gõ nhầm, rộng hơn mọi phiếu đo thật. */
export const measureLimits = {
  kg: { label: "Khối lượng", min: 0, max: 300 }, percent: { label: "Mức tham chiếu", min: 0, max: 1000 },
} as const;

export type MeasureValues = Omit<CoachAssessmentSheet, "segments"> & {
  segments: Record<Region, Record<Field, string>>; reason: string;
};
export type MeasureWork = { client: SelectedClient; week: string; revision: number; values: MeasureValues };

function eachRegion<T>(value: (region: Region) => T) {
  return Object.fromEntries(regions.map(([region]) => [region, value(region)])) as Record<Region, T>;
}

export function measureValues(sheet: CoachAssessmentSheet | null): MeasureValues {
  const text = (region: Region, field: Field) => numberText(sheet?.segments[region][field] ?? null);
  return {
    measuredDateKey: sheet?.measuredDateKey ?? null, deviceLabel: sheet?.deviceLabel ?? "",
    referenceBasis: sheet?.referenceBasis ?? "unspecified", note: sheet?.note ?? "", reason: "",
    segments: eachRegion(region => ({
      leanKg: text(region, "leanKg"), leanReferencePercent: text(region, "leanReferencePercent"),
      fatKg: text(region, "fatKg"), fatReferencePercent: text(region, "fatReferencePercent"),
    })),
  };
}

export function measureSheet({ segments, measuredDateKey, deviceLabel, referenceBasis, note }: MeasureValues): CoachAssessmentSheet {
  return {
    measuredDateKey, deviceLabel: deviceLabel.trim(), referenceBasis, note: note.trim(),
    segments: eachRegion(region => ({
      leanKg: numberValue(segments[region].leanKg), leanReferencePercent: numberValue(segments[region].leanReferencePercent),
      fatKg: numberValue(segments[region].fatKg), fatReferencePercent: numberValue(segments[region].fatReferencePercent),
    })),
  };
}

/** Lý do chỉ đi kèm thay đổi khác, nên một mình nó chưa tính là đã sửa. */
export const sameMeasures = (a: MeasureValues, b: MeasureValues) =>
  JSON.stringify({ ...a, reason: "" }) === JSON.stringify({ ...b, reason: "" });

export const wrongMeasure = ({ segments }: MeasureValues, region: Region, kind: Kind) =>
  invalidNumber(segments[region][measureFields[kind].kg], measureLimits.kg) ||
  invalidNumber(segments[region][measureFields[kind].percent], measureLimits.percent);

/** Tên các vùng còn thiếu khối lượng, theo từng loại. */
export function missingMass({ segments }: MeasureValues) {
  const empty = (kind: Kind) => regions.filter(([region]) => !segments[region][measureFields[kind].kg].trim())
    .map(([, label]) => label.toLowerCase());
  return { lean: empty("lean"), fat: empty("fat") };
}

type Store = {
  work?: MeasureWork; setWork: (work?: MeasureWork) => void;
  /** Cùng nội dung thì cùng một mã yêu cầu, để bấm lại sau khi mất mạng không lưu hai lần. */
  requestId: (body: string) => string;
};
const MeasureWorkContext = createContext<Store | null>(null);

/** Phiếu đo có tới 20 ô nên giữ trong bộ nhớ của phiên đăng nhập như giáo án đang soạn, không ghi xuống máy. */
export function MeasureWorkProvider({ children }: { children: ReactNode }) {
  const [work, setWork] = useState<MeasureWork>();
  const [requests] = useState(() => new Map<string, string>());
  function requestId(body: string) {
    const id = requests.get(body) ?? randomUUID();
    requests.set(body, id);
    return id;
  }
  return <MeasureWorkContext.Provider value={{ work, setWork, requestId }}>{children}</MeasureWorkContext.Provider>;
}

export function useMeasureWork() {
  const store = useContext(MeasureWorkContext);
  if (!store) throw new Error("Thiếu MeasureWorkProvider");
  return store;
}
