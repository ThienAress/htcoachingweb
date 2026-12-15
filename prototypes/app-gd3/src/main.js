import { router, toggle } from "./router.js";
import { createStore } from "./store.js";
import { overview } from "./shell/overview.js";
import { viewer, bindTools } from "./shell/viewer.js";

const catalog = await (await fetch("./data/routes.json")).json();
const root = document.getElementById("app");
const announce = message => { document.getElementById("announcement").textContent = message; };
let store;
let page;

function render() {
  return "";
}

function draw(current, direct) {
  page = current;
  if (direct) store = createStore(page.base);
  if (!page.screen) {
    root.innerHTML = overview(catalog, page, render);
    return;
  }
  store.account = page.state.account;
  root.innerHTML = viewer(page, render(page.state, page.flags, store));
  bindTools(root, announce);
}

const go = router(catalog, draw);
root.addEventListener("click", event => {
  const button = event.target.closest("button, [data-open]");
  if (!button) return;
  const { start, open, toggle: flag } = button.dataset;
  if (start || open) go(start || open, page.flags, "direct");
  if (flag) {
    go(page.base, toggle(page.flags, flag));
    root.querySelector(`[data-toggle="${flag}"]`)?.focus({ preventScroll: true });
  }
});
