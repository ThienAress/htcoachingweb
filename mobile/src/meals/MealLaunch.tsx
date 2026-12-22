import { router } from "expo-router";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Request = { kind: "camera" | "text" | "scan"; dateKey?: string };
type Launch = { request?: Request; start: (request: Request, dateKey?: string) => void; clear: () => void };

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
  const clear = useCallback(() => setRequest(undefined), []);
  return <Context.Provider value={{ request, start, clear }}>{children}</Context.Provider>;
}
