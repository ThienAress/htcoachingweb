import { createContext, useContext } from "react";
import type { Session } from "../auth/session";

// Các màn công khai chỉ nhận các hàm đọc thư viện.
export type CatalogAccess = {
  mode: "customer" | "coach" | "public";
  cacheKey: string;
  workouts: Pick<Session["workouts"], "exercises" | "exercise"> & {
    refreshExercises?: () => Promise<void>;
  };
  nutrition: Pick<Session["nutrition"], "filters" | "recipes" | "recipe">;
};

export const CatalogContext = createContext<CatalogAccess | null>(null);

export function useCatalog() {
  const access = useContext(CatalogContext);
  if (!access) throw new Error("Chưa kết nối được thư viện.");
  return access;
}
