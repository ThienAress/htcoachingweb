import { router } from "expo-router";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type MealDraft = {
  description?: string;
  recipe?: { id: string; label: string };
};

type Request = {
  kind: "camera" | "text" | "scan";
  draft?: MealDraft;
  dateKey?: string;
  refused?: boolean;
};
type Launch = {
  request?: Request; start: (request: Request, dateKey?: string) => void; refuse: () => void; clear: () => void;
};

const Context = createContext<Launch | null>(null);

export function useMealLaunch() {
  return useContext(Context);
}

// Mỗi lần mở chỉ được nhận một lần trong phiên hiện tại. Dữ liệu nhập không đi qua URL.
export function MealLaunchProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request>();
  const start = useCallback((next: Request, dateKey = "") => {
    setRequest({ ...next, dateKey });
    if (next.kind === "scan") router.push("/meal-scan");
    else router.navigate({ pathname: "/meals", params: { dateKey } });
  }, []);
  // Giữ lại để báo lý do, nhưng không mở phiếu ghi về sau nữa.
  const refuse = useCallback(() => setRequest(current => current && { ...current, refused: true }), []);
  const clear = useCallback(() => setRequest(undefined), []);
  return <Context.Provider value={{ request, start, refuse, clear }}>{children}</Context.Provider>;
}
