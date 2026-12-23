import { createContext, useContext, useState, type ReactNode } from "react";
import type { Work } from "./form";

type Store = { work?: Work; setWork: (work?: Work) => void };
const AssessWorkContext = createContext<Store | null>(null);

/** Bài đi bộ mất khoảng 15 phút với máy khóa màn hình, nên phần đang nhập nằm trong bộ nhớ của phiên, không ghi xuống máy. */
export function AssessWorkProvider({ children }: { children: ReactNode }) {
  const [work, setWork] = useState<Work>();
  return <AssessWorkContext.Provider value={{ work, setWork }}>{children}</AssessWorkContext.Provider>;
}

export function useAssessWork() {
  const store = useContext(AssessWorkContext);
  if (!store) throw new Error("Thiếu AssessWorkProvider");
  return store;
}
