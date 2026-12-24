import type { F1CustomerRequest, F1TestPermissionRequest } from "@htcoaching/contracts";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { AssessmentWork } from "./assessmentForm";
import type { DesignWork } from "./designForm";
import type { ReviewWork } from "./stageForm";
import type { GoalsWork } from "./StageGoals";
import type { SurveyWork } from "./surveyForm";

export type NewCustomer = Record<Exclude<keyof F1CustomerRequest, "gender">, string> & { gender: F1CustomerRequest["gender"] | null };
export type Review = { decision?: F1TestPermissionRequest["decision"]; note: string };
type Work = {
  /** Khách đang mở. */
  id?: string;
  form?: NewCustomer;
  /** Lần tạo đã gửi mà chưa rõ kết quả, cùng các khách có từ trước. Mỗi khách đều tính vào hạn mức gói nên phải dò lại trước khi gửi nữa. */
  sent?: { name: string; known: string[] };
  survey?: SurveyWork; assessment?: AssessmentWork; review?: Review;
  /** Đang xem phân tích tự động của khách đang mở. */
  report?: boolean;
  /** Đang xem dự đoán kết quả của khách đang mở. */
  prediction?: boolean;
  /** Đang xem các giai đoạn đã đánh giá của khách đang mở. */
  stages?: boolean;
  /** Phiếu đánh giá cuối giai đoạn và phiếu mục tiêu đang nhập dở. */
  stageReview?: ReviewWork; stageGoals?: GoalsWork;
  /** Giai đoạn HLV đang tự thiết kế. */
  design?: DesignWork;
  /** Đang xem ảnh tư thế của khách đang mở. */
  photos?: boolean;
  /** Đang mở báo cáo tổng quát. */
  summary?: boolean;
  /** Đang xem ảnh của một giai đoạn. */
  stagePhotos?: number;
};
type Store = { work: Work; setWork: (part: Partial<Work>) => void };
const F1WorkContext = createContext<Store | null>(null);

/** Khảo sát làm ngay trước mặt khách và hay phải khóa máy giữa chừng, nên giữ trong bộ nhớ của phiên, không ghi xuống máy. */
export function F1WorkProvider({ children }: { children: ReactNode }) {
  const [work, set] = useState<Work>({});
  return (
    <F1WorkContext.Provider value={{ work, setWork: part => set(old => ({ ...old, ...part })) }}>{children}</F1WorkContext.Provider>
  );
}

export function useF1Work() {
  const store = useContext(F1WorkContext);
  if (!store) throw new Error("Thiếu F1WorkProvider");
  return store;
}
