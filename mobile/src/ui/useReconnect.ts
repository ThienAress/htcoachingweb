import { useEffect, useRef } from "react";
import { useOffline } from "./useOffline";

/** Gọi `run` mỗi khi vừa có mạng lại. */
export function useReconnect(run: () => void) {
  const offline = useOffline();
  const lost = useRef(false);
  useEffect(() => {
    if (offline) lost.current = true;
    else if (lost.current) {
      lost.current = false;
      run();
    }
  }, [offline, run]);
}
