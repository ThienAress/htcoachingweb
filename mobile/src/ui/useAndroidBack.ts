import { useContext, useEffect, useRef } from "react";
import { BackHandler } from "react-native";
import { ScreenFocus } from "./insets";

/** Nút Quay lại của Android đi về bước trước trong cùng màn, giống mũi tên ở đầu trang. */
export function useAndroidBack(back?: () => void) {
  const focused = useContext(ScreenFocus);
  const latest = useRef(back);
  useEffect(() => { latest.current = back; });
  const active = !!back && focused;
  useEffect(() => {
    if (!active) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      latest.current?.();
      return true;
    });
    return () => listener.remove();
  }, [active]);
}
