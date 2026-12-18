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
  }), [client, profile.id, session]);

  useEffect(() => listenForTaps(path => {
    void client.invalidateQueries({ queryKey: ["notifications", profile.id] });
    void client.invalidateQueries({ queryKey: ["comments", profile.id] });
    router.navigate(path);
  }), [client, profile.id]);
  return null;
}
