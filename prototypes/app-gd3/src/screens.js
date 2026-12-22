import { welcome } from "./screens/a01.js";
import { consent } from "./screens/a02.js";
import { today } from "./screens/a03.js";
import { capture } from "./screens/a04.js";
import { review } from "./screens/a05.js";
import { queue } from "./screens/a06.js";
import { mealHistory } from "./screens/a07.js";
import { mealDetail } from "./screens/a08.js";
import { sessions } from "./screens/a09.js";
import { notifications } from "./screens/a10.js";
import { profile } from "./screens/a11.js";
import { devices } from "./screens/a12.js";
import { privacy } from "./screens/a13.js";
import { deletion } from "./screens/a14.js";
import { update } from "./screens/a15.js";
import { lockScreen } from "./screens/lock.js";
import { session } from "./screens/a16.js";
import { connectivity } from "./screens/a17.js";
import { network } from "./ui/common.js";
import { targets } from "./transitions.js";
import { webScreen } from "./web.js";
import { checkinList } from "./screens/h01.js";
import { checkinSheet } from "./screens/h02.js";
import { checkinDone } from "./screens/h03.js";
import { checkinHistory } from "./screens/h04.js";
import { checkinDetail } from "./screens/h05.js";
import { coachProfile } from "./screens/h06.js";

const screens = {
  h01: checkinList, h02: checkinSheet, h03: checkinDone,
  h04: checkinHistory, h05: checkinDetail, h06: coachProfile,
  a01: welcome, a02: consent,
  a03: today, a04: capture, a05: review, a06: queue, a07: mealHistory, a08: mealDetail,
  a09: sessions, a10: notifications, a16: session, a17: connectivity, lock: lockScreen,
  a11: profile, a12: devices, a13: privacy, a14: deletion, a15: update,
};

export function render(state, flags, data, catalog, restoredUntil) {
  const screen = state.route.split("-")[0];
  if (state.task === "T4") return webScreen(state, flags, data);
  if (!screens[screen]) return "";
  const tabAccount = data.packageRoute === targets.confirmed ? "coaching" : data.account;
  const labels = catalog.accounts.find(account => account.id === tabAccount).tabs;
  const html = screens[screen]({
    key: state.key, store: data, labels, large: flags.includes("tx2"),
    dark: flags.includes("dark"), isAndroid: flags.includes("android"),
  });
  const bar = !data.online || (state.route !== targets.uploading && Date.now() < restoredUntil);
  return '<div class="phone-safe"></div>' + (bar ? network(data.online) : "") + html;
}
