import { todayParams, workoutParams } from "@htcoaching/contracts";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";
import type { MealsApi } from "../api/meals";

type Status = {
  permission: "unknown" | "undetermined" | "granted" | "denied";
  busy: boolean;
  message?: string;
};
type Registration = { api: MealsApi; token?: string; attempted: boolean; cleared?: boolean };
const initial: Status = { permission: "unknown", busy: false };

export class PushRegistration {
  private current?: Registration;
  private subscription?: { remove(): void };
  private syncing?: Promise<void>;
  private state = initial;
  private listeners = new Set<() => void>();

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(state: Status) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }

  start(api: MealsApi) {
    this.pause();
    this.current = { api, attempted: false };
    if (Device.isDevice) {
      this.subscription = Notifications.addPushTokenListener(token => { void this.sync(false, token); });
    }
    void this.sync();
  }

  pause() {
    this.subscription?.remove();
    this.subscription = undefined;
    this.syncing = undefined;
    this.current = undefined;
    this.update(initial);
  }

  async unregister() {
    const previous = this.current;
    this.pause();
    if (previous?.attempted) {
      // Máy chủ cũng thu hồi trong giao dịch kết thúc phiên.
      await previous.api.unregister().catch(() => undefined);
    }
  }

  sync = (ask = false, devicePushToken?: Notifications.DevicePushToken) => {
    const current = this.current;
    if (!current) return Promise.resolve();
    if (this.syncing) return this.syncing;
    this.update({ ...this.state, busy: true, message: undefined });
    this.syncing = this.register(current, ask, devicePushToken).catch(() => {
      if (this.current === current) {
        this.update({ ...this.state, message: "Chưa kết nối được thông báo trên thiết bị. Hãy thử lại." });
      }
    }).finally(() => {
      if (this.current === current) {
        this.syncing = undefined;
        this.update({ ...this.state, busy: false });
      }
    });
    return this.syncing;
  };

  private async register(current: Registration, ask: boolean, devicePushToken?: Notifications.DevicePushToken) {
    let result = await Notifications.getPermissionsAsync();
    if (current !== this.current) return;
    const platform = Platform.OS;
    if (platform === "android" && (result.granted || ask)) {
      await Notifications.setNotificationChannelAsync("htcoaching", {
        name: "Thông báo huấn luyện", importance: AndroidImportance.DEFAULT,
      });
    }
    if (current !== this.current) return;
    if (ask && !result.granted && result.canAskAgain) {
      result = await Notifications.requestPermissionsAsync();
    }
    if (current !== this.current) return;
    if (!result.granted) {
      this.update({ busy: true, permission: result.canAskAgain ? "undetermined" : "denied" });
      if (current.attempted || (!result.canAskAgain && Device.isDevice && !current.cleared)) {
        await current.api.unregister();
        current.cleared = true;
        current.token = undefined;
        current.attempted = false;
      }
      return;
    }
    this.update({ busy: true, permission: "granted" });
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId || !Device.isDevice || (platform !== "ios" && platform !== "android")) {
      if (__DEV__ && !projectId) console.info("Bỏ qua thông báo đẩy vì chưa cấu hình EAS projectId.");
      this.update({ ...this.state, message: "Thông báo đẩy chưa khả dụng trên thiết bị này." });
      return;
    }
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
    if (current !== this.current || current.token === data) return;
    current.attempted = true;
    current.cleared = false;
    await current.api.register({ expoPushToken: data, platform });
    current.token = data;
  }
}

type Destination = "/notifications" | "/progress?section=composition"
  | `/meals?dateKey=${string}` | `/journal?dateKey=${string}&section=weekly` | `/contracts?id=${string}`;

function destination(route: unknown): Destination {
  if (route === "/progress?section=composition") return route;
  if (typeof route !== "string") return "/notifications";
  const contract = workoutParams.safeParse({ id: /^\/contracts\?id=(\w+)$/.exec(route)?.[1] });
  if (contract.success) return `/contracts?id=${contract.data.id}`;
  const weekly = /^\/journal\?dateKey=(\d{4}-\d{2}-\d{2})&section=weekly$/.exec(route)?.[1];
  const dateKey = weekly ?? /^\/meals\?dateKey=(\d{4}-\d{2}-\d{2})$/.exec(route)?.[1];
  if (!dateKey || !todayParams.safeParse({ dateKey }).success) return "/notifications";
  return weekly ? `/journal?dateKey=${dateKey}&section=weekly` : `/meals?dateKey=${dateKey}`;
}

export function listenForTaps(open: (path: Destination) => void) {
  let lastId: string | undefined;
  const handle = (response: Notifications.NotificationResponse | null) => {
    const request = response?.notification.request;
    if (!request || lastId === request.identifier) return;
    lastId = request.identifier;
    open(destination(request.content.data?.route));
    Notifications.clearLastNotificationResponse();
  };
  const listener = Notifications.addNotificationResponseReceivedListener(handle);
  handle(Notifications.getLastNotificationResponse());
  return () => listener.remove();
}
