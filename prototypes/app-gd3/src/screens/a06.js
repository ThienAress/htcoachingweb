import { copy } from "../copy.js";
import { appbar, button, mealCard } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { snack } from "../fixtures.js";

function problem(item, index) {
  const broken = item === snack;
  const action = broken ? button("retake", copy.retake, "secondary") : button("retry", copy.retry);
  return `<div class="ht-card problem" data-index="${index}">
    ${mealCard(item, "failed", broken ? copy.broken : copy.retries)}
    <div class="action-pair">${action}${button("remove", copy.remove, "danger-ghost")}</div>
  </div>`;
}

function queueBody(key, store) {
  const items = store.queue;
  switch (key) {
    case "failed":
      return store.errors.map(problem).join("");
    case "waiting":
      return `<div class="ht-banner ht-banner--info">${icon.info}
        <div class="ht-banner__body"><span>${copy.waitHelp}</span></div></div>` +
        items.map(item => mealCard(item, "queued", item.note ? copy.hasNotes : copy.noNotes)).join("");
    case "auth-required":
      return `<div class="ht-banner ht-banner--warning">${icon.login}
        <div class="ht-banner__body"><b>${copy.expired}</b><span>${copy.loginHelp}</span></div></div>
        ${button("login", copy.signIn)}` + items.map(item => mealCard(item, "login")).join("");
    case "uploading":
      return `<p class="scr-small">${copy.uploadingCount(items.length)}</p>` +
        items.map((item, index) => mealCard(item, index === 0 ? "sending" : "neutral")).join("");
  }
}

export function queue({ key, store, isAndroid }) {
  const header = appbar(copy.queue, isAndroid, true);
  if (key === "empty") {
    return `${header}<div class="scr scr-center">
      <div class="ht-empty"><div class="ht-empty__art ht-empty__art--success">${icon.complete}</div>
      <h2 class="ht-empty__title">${copy.empty}</h2><p class="ht-empty__text">${copy.emptyHelp}</p></div></div>`;
  }
  return `${header}<div class="scr scr-pad queue">${queueBody(key, store)}</div>`;
}
