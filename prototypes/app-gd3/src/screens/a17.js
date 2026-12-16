import { sessionNetwork } from "../sessions.js";
import { limitedPackage } from "../accounts.js";
import { createStore } from "../store.js";
import { targets } from "../transitions.js";
import { copy } from "../copy.js";
import { tabs } from "../ui/common.js";
import { today } from "./a03.js";
import { noticeList, openInbox } from "./a10.js";

export function connectivity(ctx) {
  if (ctx.key === "online") return today(ctx);
  return `<div class="ht-largetitle"><div>
      <h1>${copy.notifications}</h1><p>${copy.updated}</p>
    </div></div>
    ${noticeList(ctx.store)}${tabs(ctx.labels, 3)}`;
}

export function customerNetwork(page, store, go, redraw) {
  const value = store.online;
  const canSend = store.account !== "fitness" && !limitedPackage(store);
  if (value && canSend && store.queue.length) return go(targets.uploading);
  if (page.screen.screen === "a09") return sessionNetwork(page, store, go, redraw);
  if (!canSend) return redraw();
  if (page.screen.screen === "a07") return go(value ? targets.meals : targets.offlineMeals);
  if (page.screen.screen === "a10" || (page.base === targets.disconnected && store.offlineInbox)) {
    return openInbox(store, go);
  }
  if (page.base === targets.disconnected || page.base === targets.reconnected) {
    if (value && !store.submitted.length) store.submitted = createStore(targets.reconnected).submitted;
    return go(value ? targets.reconnected : targets.disconnected);
  }
  if (page.base === targets.uploading && !value) return go(targets.waiting);
  if (page.base === targets.offline && value) return go(targets.meal);
  if (!value && [targets.meal, targets.sending].includes(page.base)) return go(targets.offline);
  redraw();
}
