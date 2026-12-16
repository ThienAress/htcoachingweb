import { router, toggle } from "./router.js";
import { createStore } from "./store.js";
import { overview } from "./shell/overview.js";
import { viewer, bindTools } from "./shell/viewer.js";
import { today } from "./screens/a03.js";
import { capture } from "./screens/a04.js";
import { review } from "./screens/a05.js";
import { queue } from "./screens/a06.js";
import { mealHistory } from "./screens/a07.js";
import { mealDetail, openDetail, restoreDetail, returnFromMeal, detailRoute, zoom } from "./screens/a08.js";
import { notifications, openInbox, readNotice } from "./screens/a10.js";
import { lockScreen } from "./screens/lock.js";
import { session } from "./screens/a16.js";
import { connectivity } from "./screens/a17.js";
import { network, toast } from "./ui/common.js";
import { targets } from "./transitions.js";
import { copy, shell } from "./copy.js";
import { lunch, photos } from "./fixtures.js";
import { createPanel, bindSheet } from "./shell/panel.js";

const catalog = await (await fetch("./data/routes.json")).json();
const root = document.getElementById("app");
const announce = message => { document.getElementById("announcement").textContent = message; };
let store;
let page;

const screens = {
  a03: today, a04: capture, a05: review, a06: queue, a07: mealHistory, a08: mealDetail,
  a10: notifications, a16: session, a17: connectivity, lock: lockScreen,
};
let automatic;
let hideToast;
let hideOnline;
let restoredUntil = 0;
let draftRoute = targets.meal;
let queueLogin = false;
let resumeFocus;
const panel = createPanel(catalog, changeControl, route => go(route, page.flags, "direct"));

function render(state, flags, data) {
  const screen = state.route.split("-")[0];
  if (!["T1", "T2"].includes(state.task) || !screens[screen]) return "";
  const labels = catalog.accounts.find(account => account.id === state.account).tabs;
  const html = screens[screen]({
    key: state.key, store: data, labels, large: flags.includes("tx2"),
    dark: flags.includes("dark"), isAndroid: flags.includes("android"),
  });
  const bar = !data.online || (state.route !== targets.uploading && Date.now() < restoredUntil);
  return '<div class="phone-safe"></div>' + (bar ? network(data.online) : "") + html;
}

function notify(message) {
  const phone = root.querySelector(".stage .phone");
  phone.querySelector(".scr-overlay")?.remove();
  phone.insertAdjacentHTML("beforeend", toast(message));
  announce(message);
  dismissToast();
}

function dismissToast() {
  clearTimeout(hideToast);
  const message = root.querySelector(".stage .scr-overlay");
  if (message) hideToast = setTimeout(() => message.remove(), 3000);
}

function submit(mode = "auto") {
  store.submitted.unshift({ ...store.draft });
  go(targets.sent, page.flags, mode);
}

function finishQueue() {
  const count = store.queue.length;
  store.submitted.unshift(...store.queue.reverse());
  store.queue = [];
  if (restoredUntil) restoredUntil = Date.now() + 3000;
  go(targets.empty, page.flags, "auto");
  notify(copy.queueDone(count));
}

function schedule(advance) {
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

function draw(current, direct) {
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
    store = createStore(page.base);
    draftRoute = targets.meal;
    queueLogin = false;
    restoredUntil = page.base === targets.reconnected ? Date.now() + 3000 : 0;
  }
  if (!page.screen) {
    if (panel.dialog.open) panel.dialog.close();
    root.innerHTML = overview(catalog, page, render);
    return;
  }
  store.account = page.state.account;
  if (page.screen.screen === "a08" && page.state.task === "T2") restoreDetail(store);
  root.innerHTML = viewer(page, render(page.state, page.flags, store));
  if (page.flags.includes("panel")) {
    const anchor = root.querySelector(".scr-cta") ?? root;
    anchor.insertAdjacentHTML("beforeend", `<button class="floating" data-panel aria-label="${shell.panel}">⚙</button>`);
  }
  bindTools(root, announce);
  if (page.base === targets.reviewed && page.flags.includes("tx2")) {
    root.querySelector(".meal-detail").scrollTop = 200;
  }
  bindSheet(root, dismiss);
  if (previous === targets.dialog && page.base === targets.ask) resumeFocus = "ask";
  if (previous === targets.expired && page.base === draftRoute) resumeFocus = "send";
  if (resumeFocus) {
    root.querySelector(`[data-action="${resumeFocus}"]`)?.focus();
    resumeFocus = undefined;
  }
  schedule(advance);
}

const go = router(catalog, draw);

function dismiss() {
  go(page.base === targets.dialog ? targets.ask : draftRoute);
}

function changeControl(key, value) {
  if (!(key in store)) return go(page.base, toggle(page.flags, key));
  store[key] = value;
  if (key !== "online") return;
  restoredUntil = value ? Date.now() + 3000 : 0;
  if (value && store.queue.length) return go(targets.uploading);
  if (page.screen.screen === "a07") return go(value ? targets.meals : targets.offlineMeals);
  if (page.screen.screen === "a10" || (page.base === targets.disconnected && store.offlineInbox)) {
    return openInbox(store, go);
  }
  if (page.base === targets.disconnected || page.base === targets.reconnected) {
    if (value) store.submitted = createStore(targets.reconnected).submitted;
    return go(value ? targets.reconnected : targets.disconnected);
  }
  if (page.base === targets.uploading && !value) return go(targets.waiting);
  if (page.base === targets.offline && value) return go(targets.meal);
  if (!value && [targets.meal, targets.sending].includes(page.base)) return go(targets.offline);
  draw(page, false);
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
  switch (action) {
    case "home": return go(targets.home);
    case "meals": return go(store.online ? targets.meals : targets.offlineMeals);
    case "detail": return openDetail(store, button.dataset.meal, page.base, go);
    case "detail-back": return returnFromMeal(store, go);
    case "notifications": return openInbox(store, go);
    case "notice": return readNotice(store, button.dataset.meal, page.base, go);
    case "read-all":
      store.unread.clear();
      return draw(page, false);
    case "zoom": return zoom(button);
    case "later": return notify(shell.later);
    case "capture":
      store.draft = { ...lunch, note: "" };
      return openCamera();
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
      return go(store.online ? targets.meal : targets.offline);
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
      draw(page, false);
  }
}

root.addEventListener("click", event => {
  const button = event.target.closest("button, [data-open], [data-action]");
  if (!button) return;
  if (button.hasAttribute("data-panel")) return panel.open(button, store, page.flags);
  if (button.dataset.action) {
    event.preventDefault();
    return act(button.dataset.action, button);
  }
  const { start, open, toggle: flag } = button.dataset;
  if (start || open) {
    go(start || open, page.flags, "direct");
    window.scrollTo(0, 0);
    if (open && !root.querySelector(".ht-scrim")) root.querySelector(".picker button").focus();
  }
  if (flag) {
    go(page.base, toggle(page.flags, flag));
    root.querySelector(`[data-toggle="${flag}"]`)?.focus({ preventScroll: true });
  }
});

root.addEventListener("focusin", event => {
  if (event.target.id !== "meal-note" || page.base === targets.note) return;
  const position = event.target.selectionStart;
  go(targets.note);
  const input = root.querySelector("#meal-note");
  input.focus();
  input.setSelectionRange(position, position);
});

root.addEventListener("input", event => {
  if (event.target.id !== "meal-note") return;
  store.draft.note = event.target.value;
  root.querySelector("[data-counter]").textContent = store.draft.note.length + "/200";
});

root.addEventListener("change", event => {
  if (event.target.name !== "meal") return;
  store.draft.meal = Number(event.target.value);
  root.querySelectorAll(".ht-seg__opt").forEach(label => {
    label.classList.toggle("is-on", label.contains(event.target));
  });
});
