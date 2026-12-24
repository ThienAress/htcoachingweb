import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { pickerOpen } from "./systemPicker";

/** Màn có dữ liệu khách chỉ hiện khi đang mở app và đang ở đúng tab. Đang chọn ảnh hoặc video thì không đóng màn. */
export function useClientScreenVisible() {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const listener = AppState.addEventListener("change", state => setActive(state === "active" || pickerOpen()));
    return () => listener.remove();
  }, []);
  return focused && active;
}
