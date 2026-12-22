import NetInfo from "@react-native-community/netinfo";
import { AppState } from "react-native";
import type { MealsApi } from "./api/meals";
import type { MealQueue } from "./meals/queue";
import type { PushRegistration } from "./push/registerPush";

export class MobileDevice {
  private stop?: () => void;

  constructor(readonly queue: MealQueue, readonly push: PushRegistration) {}

  start(owner: string, api: MealsApi) {
    this.stop?.();
    this.queue.connect(owner, api);
    this.push.start(api);
    let online = false;
    const unsubscribe = NetInfo.addEventListener(state => {
      const available = state.isConnected === true && state.isInternetReachable !== false;
      if (!online && available) void this.push.sync();
      online = available;
      void this.queue.online(online);
    });
    const subscription = AppState.addEventListener("change", state => {
      if (state !== "active") return;
      void this.push.sync();
      void this.queue.online(online);
    });
    this.stop = () => {
      unsubscribe();
      subscription.remove();
      this.stop = undefined;
    };
  }

  pause() {
    this.stop?.();
    this.queue.pause();
    this.push.pause();
  }

  beforeExit() {
    this.stop?.();
    this.queue.pause();
    return this.push.unregister();
  }

  erase() {
    this.pause();
    this.queue.erase();
  }
}
