import { copy, updateCopy as text } from "../copy.js";
import { targets } from "../transitions.js";
import { today } from "./a03.js";
import { dialog } from "../ui/account.js";
import { button } from "../ui/common.js";
import { icon } from "../ui/icons.js";

export function update(ctx) {
  if (ctx.key === "required") {
    return `<div class="scr scr-center">
      <div class="ht-empty" role="alertdialog" aria-modal="true" aria-labelledby="a15-h1" aria-describedby="a15-p1">
        <div class="ht-empty__art">${icon.update}</div>
        <h1 class="ht-empty__title" id="a15-h1">${text.required}</h1>
        <p class="ht-empty__text" id="a15-p1">${text.help}</p>
      </div>
    </div>
    <div class="scr-cta">
      <a class="ht-btn ht-btn--primary ht-btn--block" href="#" data-action="update">${text.store}</a>
    </div>`;
  }
  const actions = `<a class="ht-btn ht-btn--primary ht-btn--block" href="#" data-action="update">${text.update}</a>
    ${button("dismiss-update", copy.defer, "ghost")}`;
  return today({ ...ctx, key: "recommended" }) + dialog({
    id: "a15-d2", title: text.recommended, body: text.benefit, art: icon.update, actions,
  });
}

const isLockScreen = route => route.startsWith("lock-");

// Keep the blocked route's store, even on Back or a toolbar selection.
export function updateRedirect(page, store, direct) {
  if (!store || !page.screen || page.base.startsWith("w") || isLockScreen(page.base)) return;
  if (store.version === "required") {
    // A lock notification chooses the app destination only when it is opened.
    if (isLockScreen(store.updateReturn) && page.base !== targets.required) {
      store.updateReturn = page.base;
    }
    return targets.required;
  }
  if (direct) return;
  if (page.base === targets.required) return store.updateReturn;
  if (page.base === targets.home && store.version === "recommended" && !store.updateShown) {
    store.updateShown = true;
    return targets.recommended;
  }
}

export function changeVersion(page, store, go) {
  let route = page.base;
  if (route === targets.required) {
    route = store.updateReturn;
    if (store.online && store.queue.length) route = targets.uploading;
  }
  if (route === targets.recommended) route = targets.home;
  store.updateReturn = route;
  go(route, page.flags, "replace");
}
