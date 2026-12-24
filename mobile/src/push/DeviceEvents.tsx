import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect } from "react";
import { useMember } from "../auth/AuthGate";
import { listenForTaps } from "./registerPush";

export function DeviceEvents() {
  const { session, profile } = useMember();
  const client = useQueryClient();

  useEffect(() => session.device?.queue.onSaved(day => {
    const queryKey = ["meals", profile.id, day.dateKey];
    void client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, day);
    void client.invalidateQueries({ queryKey: ["today", profile.id, day.dateKey] });
    void client.invalidateQueries({ queryKey: ["journal", profile.id, day.dateKey] });
    void client.invalidateQueries({ queryKey: ["progress", profile.id] });
  }), [client, profile.id, session]);

  useEffect(() => listenForTaps(path => {
    void client.invalidateQueries({ queryKey: ["notifications", profile.id] });
    void client.invalidateQueries({ queryKey: ["comments", profile.id] });
    // Gói 6 dùng đích bữa ăn cho nhận xét trên nhật ký ngày. Chỉ đổi đích khi bấm thông báo.
    if (path.startsWith("/meals?")) {
      void client.invalidateQueries({ queryKey: ["journal", profile.id] });
      router.navigate(path.replace("/meals?", "/journal?"));
      return;
    }
    if (path.startsWith("/journal?")) void client.invalidateQueries({ queryKey: ["weekly", profile.id] });
    if (path.startsWith("/contracts?")) void client.invalidateQueries({ predicate: ({ queryKey: [name] }) => name === "contracts" || name === "contract" });
    if (path.startsWith("/progress?")) void client.invalidateQueries({ queryKey: ["progress", profile.id] });
    router.navigate(path);
  }), [client, profile.id]);
  return null;
}
