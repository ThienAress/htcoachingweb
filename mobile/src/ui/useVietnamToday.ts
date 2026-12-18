import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { shiftDateKey, vietnamDateKey } from "./dates";

export function useVietnamToday() {
  const [today, setToday] = useState(() => vietnamDateKey());
  useEffect(() => {
    const update = () => setToday(vietnamDateKey());
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") update();
    });
    const midnight = new Date(shiftDateKey(today, 1) + "T00:00:00+07:00").getTime();
    const timeout = setTimeout(update, Math.max(0, midnight - Date.now()));
    return () => {
      subscription.remove();
      clearTimeout(timeout);
    };
  }, [today]);
  return today;
}
