import { router, toggle } from "./router.js";
import { createStore } from "./store.js";
import { overview } from "./shell/overview.js";
import { viewer, bindTools } from "./shell/viewer.js";
import { today } from "./screens/a03.js";
import { capture } from "./screens/a04.js";
import { review } from "./screens/a05.js";
import { queue } from "./screens/a06.js";
import { session } from "./screens/a16.js";
import { connectivity } from "./screens/a17.js";
import { network, toast } from "./ui/common.js";
import { targets } from "./transitions.js";
import { copy, shell } from "./copy.js";
import { lunch, photos } from "./fixtures.js";

const catalog = await (await fetch("./data/routes.json")).json();
const root = document.getElementById("app");
const announce = message => { document.getElementById("announcement").textContent = message; };
let store;
let page;

const screens = { a03: today, a04: capture, a05: review, a06: queue, a16: session, a17: connectivity };
let automatic;
let hideToast;
let hideOnline;
let restoredUntil = 0;

function render(state, flags, data) {
  if (state.task !== "T1") return "";
  const screen = state.route.split("-")[0];
  const labels = catalog.accounts.find(account => account.id === state.account).tabs;
  const html = screens[screen]({
    key: state.key, store: data, labels, large: flags.includes("tx2"),
    dark: flags.includes("dark"), isAndroid: flags.includes("android"),
  });
  const bar = !data.online || state.route === "a17-online" || Date.now() < restoredUntil;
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

function submit() {
  store.submitted.unshift({ ...store.draft });
  go(targets.sent, page.flags, "auto");
}

function schedule() {
  if (page.base === targets.sending) {
    announce(copy.sending);
    automatic = setTimeout(submit, 1500);
  }
  if (page.base === targets.sent) announce(copy.sent);
  dismissToast();
  const bar = root.querySelector(".stage .ht-netbar--online");
  if (bar) hideOnline = setTimeout(() => bar.remove(), Math.max(0, restoredUntil - Date.now()));
}

function draw(current, direct) {
  page = current;
  clearTimeout(automatic);
  clearTimeout(hideOnline);
  if (direct) {
    store = createStore(page.base);
    restoredUntil = page.base === "a17-online" ? Date.now() + 3000 : 0;
  }
  if (!page.screen) {
    root.innerHTML = overview(catalog, page, render);
    return;
  }
  store.account = page.state.account;
  root.innerHTML = viewer(page, render(page.state, page.flags, store));
  bindTools(root, announce);
  schedule();
}

const go = router(catalog, draw);
function act(action) {
  switch (action) {
    case "home": return go(targets.home);
    case "later": return notify(shell.later);
    case "capture":
      store.draft = { ...lunch, note: "" };
      return go(targets.camera);
    case "retake": return go(targets.camera);
    case "shutter":
    case "gallery":
      store.draft.photo = store.nextPhoto;
      store.nextPhoto = (store.nextPhoto + 1) % photos.length;
      return go(targets.meal);
    case "send": return go(targets.sending);
  }
}

root.addEventListener("click", event => {
  const button = event.target.closest("button, [data-open], [data-action]");
  if (!button) return;
  if (button.dataset.action) {
    event.preventDefault();
    return act(button.dataset.action, button);
  }
  const { start, open, toggle: flag } = button.dataset;
  if (start || open) go(start || open, page.flags, "direct");
  if (flag) {
    go(page.base, toggle(page.flags, flag));
    root.querySelector(`[data-toggle="${flag}"]`)?.focus({ preventScroll: true });
  }
});

root.addEventListener("change", event => {
  if (event.target.name !== "meal") return;
  store.draft.meal = Number(event.target.value);
  root.querySelectorAll(".ht-seg__opt").forEach(label => {
    label.classList.toggle("is-on", label.contains(event.target));
  });
});
