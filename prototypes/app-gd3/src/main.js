import { rememberAccount, router, toggle } from "./router.js";
import { bindCoach, restoreSheet, coachAction, closeCoach, coachNetwork, keepCheckin, restoreCheckin } from "./coach.js";
import { homeRoute, saveToJournal, setPackage, limitedPackage } from "./accounts.js";
import { restoreSessions } from "./sessions.js";
import { customerNetwork } from "./screens/a17.js";
import { bindMealFields } from "./screens/a05.js";
import { createStore, deliver } from "./store.js";
import { overview } from "./shell/overview.js";
import { viewer, bindTools, bindNavigation } from "./shell/viewer.js";
import { render } from "./screens.js";
import { openDetail, restoreDetail, returnFromMeal, detailRoute, zoom } from "./screens/a08.js";
import { openInbox, readNotice } from "./screens/a10.js";
import { accountAction, scheduleAccount, changeConsent, dismissRoutes, returnFocus } from "./account.js";
import { toast } from "./ui/common.js";
import { targets } from "./transitions.js";
import { copy, packageCopy, shell, updateCopy } from "./copy.js";
import { changeVersion, updateRedirect } from "./screens/a15.js";
import { lunch, photos } from "./fixtures.js";
import { createPanel, bindSheet } from "./shell/panel.js";
import { bindWeb, openWeb, restoreWeb } from "./web.js";
import { scheduleReview } from "./screens/w02.js";

const catalog = await (await fetch("./data/routes.json")).json();
const root = document.getElementById("app");
const announce = message => { document.getElementById("announcement").textContent = message; };
let store;
let page;

let automatic;
let hideToast;
let hideOnline;
let restoredUntil = 0;
let draftRoute = targets.meal;
let queueLogin = false;
let resumeFocus;
const panel = createPanel(catalog, changeControl, route => {
  if (route === targets.welcome) return go(route, page.flags, "reset", store.account);
  go(route, page.flags, "reset");
});

function renderScreen(state, flags, data) {
  return render(state, flags, data, catalog, restoredUntil);
}

function notify(message, error = false) {
  const phone = root.querySelector(".stage .phone");
  phone.querySelector(".scr-overlay:not(.hc-done)")?.remove();
  phone.insertAdjacentHTML("beforeend", toast(message, false, error));
  announce(message);
  dismissToast();
}

function dismissToast() {
  clearTimeout(hideToast);
  const message = root.querySelector(".stage .scr-overlay:not(.hc-done)");
  if (message) hideToast = setTimeout(() => message.remove(), 3000);
}

function submit(mode = "auto") {
  deliver(store, [store.draft]);
  go(targets.sent, page.flags, mode);
}

function finishQueue() {
  const count = store.queue.length;
  deliver(store, store.queue.reverse());
  store.queue = [];
  if (restoredUntil) restoredUntil = Date.now() + 3000;
  go(targets.empty, page.flags, "auto");
  notify(copy.queueDone(count));
}

function schedule(advance) {
  if (advance) automatic = scheduleAccount(page, store, go, announce);
  if (advance && page.base === targets.reviewSending) automatic = scheduleReview(page, store, go, announce);
  if (advance && page.base === targets.photoLoading) {
    automatic = setTimeout(() => {
      store.photoLoaded = true;
      go(detailRoute(store), page.flags, "auto");
    }, 800);
  }
  if (advance && page.base === targets.sending) {
    announce(copy.sending);
    automatic = setTimeout(() => submit(), 1500);
  }
  if (advance && page.base === targets.uploading && store.queue.length && store.online) {
    announce(copy.sending);
    automatic = setTimeout(finishQueue, 1500);
  }
  if (page.base === targets.sent) announce(copy.sent);
  dismissToast();
  const bar = root.querySelector(".stage .ht-netbar--online");
  if (bar) hideOnline = setTimeout(() => {
    bar.remove();
    restoredUntil = 0;
  }, Math.max(0, restoredUntil - Date.now()));
}

function draw(current, direct, account) {
  if (!direct && store.signedOut && current.screen && !current.base.startsWith("w") &&
      !["a01", "a15"].includes(current.screen.screen) && current.base !== targets.deleted) {
    return go(targets.welcome, current.flags, "auto");
  }
  const previous = page?.base;
  page = current;
  // A variant change keeps a direct progress preview paused.
  const advance = !direct && (previous !== page.base || automatic !== undefined);
  clearTimeout(automatic);
  automatic = undefined;
  clearTimeout(hideOnline);
  // Back can reopen a waiting screen after the last item was delivered.
  if (page.base === targets.waiting && !store?.queue.length) direct = true;
  if (direct) {
    const packageRoute = account === "nopkg" && page.base === targets.welcome ? store.packageRoute : history.state.packageRoute;
    store = createStore(page.base, account ?? history.state.account ?? page.state?.account, packageRoute);
    if (panel.dialog.open) panel.refresh(store, page.flags);
    draftRoute = targets.meal;
    queueLogin = false;
    restoredUntil = page.base === targets.reconnected ? Date.now() + 3000 : 0;
  }
  rememberAccount(store);
  if (!page.screen) {
    if (panel.dialog.open) panel.dialog.close();
    root.innerHTML = overview(catalog, page, renderScreen);
    return;
  }
  if (page.base.startsWith("w") || page.base === targets.lock) restoreWeb(store.web);
  if (page.screen.screen === "a08") restoreDetail(store);
  if (page.screen.screen === "h02" && !restoreSheet(page, store.coach, go)) return;
  if (page.screen.screen === "a09") restoreSessions(page.base, store.sessions);
  if (["h03", "h05"].includes(page.screen.screen) && !restoreCheckin(page.base, store.coach)) {
    return go(targets.history, page.flags, "replace");
  }
  root.innerHTML = viewer(page, renderScreen(page.state, page.flags, store), store.account);
  if (page.flags.includes("panel")) {
    const anchor = root.querySelector(".ht-scrim") ? root : root.querySelector(".scr-cta") ?? root;
    anchor.insertAdjacentHTML("beforeend", `<button class="floating" data-panel aria-label="${shell.panel}">⚙</button>`);
  }
  bindTools(root, announce);
  if (page.base.startsWith("h")) bindCoach(root, page, store, go);
  bindMealFields(root, page, store, go, changeConsent);
  if (page.base.startsWith("w")) bindWeb(root, store, (...args) => go(...args));
  if (page.base === targets.reviewed && page.flags.includes("tx2")) {
    root.querySelector(".meal-detail").scrollTop = 200;
  }
  bindSheet(root, dismiss);
  if (page.base === targets.required) root.querySelector('[data-action="update"]').focus({ preventScroll: true });
  resumeFocus = returnFocus(previous, page.base);
  if (previous === targets.dialog && page.base === targets.ask) resumeFocus = "ask";
  if (previous === targets.expired && page.base === draftRoute) resumeFocus = "send";
  if (resumeFocus) {
    root.querySelector(`[data-action="${resumeFocus}"]`)?.focus();
    resumeFocus = undefined;
  }
  schedule(advance);
}

const navigate = router(catalog, draw, (next, direct) => updateRedirect(next, store, direct));

function go(...args) {
  return navigate(...args);
}

function dismiss() {
  if (page.base === targets.adminDetail) return keepCheckin(store.coach, go);
  if (page.base.startsWith("h02-")) return closeCoach(store, go);
  if (page.base === targets.recommended) return go(targets.home, page.flags, "replace");
  if (dismissRoutes[page.base]) return go(dismissRoutes[page.base]);
  go(page.base === targets.dialog ? targets.ask : draftRoute);
}

function changeControl(key, value) {
  if (key === "account") {
    const account = catalog.accounts.find(item => item.id === value);
    return go(account.start, page.flags, "reset", account.id);
  }
  if (key === "packageRoute") {
    if (store.account !== "nopkg") return go(value, page.flags, "reset");
    setPackage(store, value);
    if (page.base.startsWith("a01-")) rememberAccount(store);
    else go(value);
    return;
  }
  if (!(key in store)) return go(page.base, toggle(page.flags, key));
  store[key] = value;
  if (page.base.startsWith("w")) return;
  if (key === "version") return changeVersion(page, store, go);
  if (store.version === "required") return;
  if (key !== "online") return;
  restoredUntil = value ? Date.now() + 3000 : 0;
  if (page.base.startsWith("h")) return coachNetwork(page, store, go, notify);
  return customerNetwork(page, store, go, () => draw(page, false));
}

function capture() {
  if (!store.sharing && store.account === "fitness") {
    store.journalAgreed = false;
    return go(targets.journalConsent);
  }
  if (!store.sharing) return go(targets.withdrawn);
  store.draft = { ...lunch, note: "" };
  openCamera();
}

function openCamera() {
  if (!store.camera) return go(targets.unavailable);
  if (store.permission === "ask") return go(targets.ask);
  if (store.permission === "denied") return go(targets.denied);
  go(targets.camera);
}

function saveMeal() {
  if (!store.online) {
    store.queue.push({ ...store.draft });
    return go(targets.saved);
  }
  if (!store.signedIn) {
    draftRoute = page.base;
    return go(targets.expired);
  }
  go(targets.sending);
}

function act(action, button) {
  const go = button.hasAttribute("data-back") ? base => navigate(base, page.flags, "back") : navigate;
  if (action.startsWith("hc-")) return coachAction(action, button, page, store, go, notify);
  if (limitedPackage(store) && ["notifications", "meals"].includes(action)) {
    if (action === "meals" && store.packageRoute === targets.inactive) return go(targets.meals);
    return notify(shell.later);
  }
  switch (action) {
    case "packages": return notify(packageCopy.website);
    case "coach": return openWeb(store.web, go);
    case "update": return notify(updateCopy.simulated);
    case "dismiss-update": return dismiss();
    case "home": return go(homeRoute(store));
    case "meals":
      if (store.account === "fitness") return go(targets.journalMeals);
      return go(store.online ? targets.meals : targets.offlineMeals);
    case "detail": return openDetail(store, button.dataset.meal, page.base, go);
    case "detail-back": return returnFromMeal(store, go);
    case "notifications":
      if (store.account === "fitness") return notify(shell.later);
      return openInbox(store, go);
    case "notice": return readNotice(store, button.dataset.meal, page.base, go);
    case "read-all":
      store.unread.clear();
      return draw(page, false);
    case "zoom": return zoom(button);
    case "later": return notify(shell.later);
    case "capture": return capture();
    case "ask": return go(targets.dialog);
    case "deny":
      store.permission = "denied";
      return go(targets.denied);
    case "once":
    case "allow":
      store.permission = action === "once" ? "ask" : "granted";
      return go(targets.camera);
    case "settings": return notify(shell.settings);
    case "flash":
    case "flip":
      button.ariaPressed = String(button.ariaPressed !== "true");
      return;
    case "retake":
      if (!store.camera || store.permission === "denied") return openCamera();
      return go(targets.camera);
    case "shutter":
    case "gallery":
      store.draft.photo = store.nextPhoto;
      store.nextPhoto = (store.nextPhoto + 1) % photos.length;
      if (action === "shutter" && store.quality !== "normal") return go(targets[store.quality]);
      if (store.account === "fitness") return go(targets.journalDraft);
      return go(store.online ? targets.meal : targets.offline);
    case "save-journal": return saveToJournal(store, go, notify);
    case "send": return saveMeal();
    case "queue": return go(store.online ? targets.uploading : targets.waiting);
    case "defer": return dismiss();
    case "login":
      queueLogin = page.base === targets.loginRequired;
      return go(targets.signIn);
    case "resume":
      store.signedIn = true;
      if (queueLogin) return go(store.online ? targets.uploading : targets.waiting);
      return store.online ? submit("push") : saveMeal();
    case "retry":
      store.queue = [store.errors[Number(button.closest("[data-index]").dataset.index)]];
      return go(store.online ? targets.uploading : targets.waiting);
    case "remove":
      store.errors.splice(Number(button.closest("[data-index]").dataset.index), 1);
      if (!store.errors.length) return go(targets.empty);
      return draw(page, false);
    default: return accountAction(action, { page, store, go, capture, button });
  }
}

bindNavigation(root, () => page, go, button => panel.open(button, store, page.flags), act);
