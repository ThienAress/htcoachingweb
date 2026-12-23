import NetInfo from "@react-native-community/netinfo";
import { useEffect, useState } from "react";

/** Còn sóng mà lần dò mạng hỏng thì đợi NetInfo dò lại (sau 5 giây) rồi mới báo. iPhone hay làm hỏng một lần khi vừa mở lại app. */
export const recheckDelay = 8_000;

export function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = NetInfo.addEventListener(({ isConnected, isInternetReachable }) => {
      clearTimeout(timer);
      if (isConnected === false) setOffline(true);
      else if (isInternetReachable === false) timer = setTimeout(() => setOffline(true), recheckDelay);
      else setOffline(false);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);
  return offline;
}
