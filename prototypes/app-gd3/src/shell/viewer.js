import { shell } from "../copy.js";
import { address, toggle, variants } from "../router.js";
import { targets } from "../transitions.js";

export function switches(flags, web = false) {
  return `<div class="switches">${variants.slice(0, web ? 1 : 3).map(key =>
    `<button type="button" data-toggle="${key}" role="switch" aria-checked="${flags.includes(key)}">
      <span></span>${shell[key]}</button>`).join("")}</div>`;
}

export function frame(screen, state, flags, content) {
  const web = screen.screen.startsWith("w");
  const classes = [web ? "desktop" : "phone", "ht"];
  if (flags.includes("android") && !web) classes.push("phone--android");
  if (flags.includes("tx2")) classes.push("tx2");
  const theme = flags.includes("dark") ? "dark" : "light";
  return `<div class="${classes.join(" ")}" data-theme="${theme}" data-account="${state.account}"
    data-route="${address(state.route, flags).slice(1)}">
    ${content || `<div class="placeholder">${shell.pending}</div>`}
  </div>`;
}

export function viewer({ screen, state, flags, base }, content, account) {
  const coach = screen.screen.startsWith("a") || screen.screen === "lock"
    ? `<a class="coach-link" href="${address(targets.feed, flags)}" data-action="coach">${shell.coach}</a>` : "";
  const options = screen.states.map(item =>
    `<li role="option" aria-selected="${item === state}" tabindex="-1"
      data-open="${item.route}">${item.label}</li>`).join("");
  return `<header class="tools">
    <a class="return" href="${address("overview", flags)}">← ${shell.overview}</a>
    <h1>${screen.screen.toUpperCase()} · ${screen.title}</h1>
    ${coach}
    <div class="picker">
      <button aria-label="${shell.state} · ${state.label}" aria-haspopup="listbox"
        aria-controls="states" aria-expanded="false">${state.label}<span aria-hidden="true">⌄</span></button>
      <ul id="states" role="listbox" aria-label="${shell.state}" hidden>${options}</ul>
    </div>
    ${switches(flags, screen.screen.startsWith("w"))}
    <div class="address" role="group" aria-label="${shell.address}">
      <code>${address(base, flags)}</code><button data-copy>${shell.copy}</button>
    </div>
    <button data-panel>${shell.panel}</button>
  </header>
  <div class="stage">${frame(screen, { ...state, account }, flags, content)}</div>`;
}

export function bindPicker(picker) {
  const trigger = picker.querySelector("button");
  const list = picker.querySelector("ul");
  const items = [...list.children];

  function expand(open) {
    list.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open) items.find(item => item.ariaSelected === "true").focus();
  }

  trigger.onclick = () => expand(list.hidden);
  picker.onfocusout = event => {
    if (!picker.contains(event.relatedTarget)) expand(false);
  };
  picker.onkeydown = event => {
    const key = event.key;
    if (key === "Escape" && !list.hidden) {
      event.stopPropagation();
      expand(false);
      trigger.focus();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) return expand(true);
      const offset = key === "ArrowDown" ? 1 : -1;
      const index = items.indexOf(document.activeElement);
      items[(index + offset + items.length) % items.length].focus();
    } else if (items.includes(event.target) && ["Enter", " "].includes(key)) {
      event.preventDefault();
      event.target.click();
    }
  };

  if (!list.hidden) expand(true);
}

export function bindTools(root, announce) {
  bindPicker(root.querySelector(".picker"));
  const button = root.querySelector("[data-copy]");
  button.onclick = async () => {
    const code = root.querySelector(".address code");
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = shell.copied;
      announce(shell.copied);
      setTimeout(() => { button.textContent = shell.copy; }, 1800);
    } catch {
      window.getSelection().selectAllChildren(code);
      button.textContent = shell.manual;
      announce(shell.manual);
    }
  };
}

export function bindNavigation(root, current, go, openPanel, act) {
  root.addEventListener("click", event => {
    const page = current();
    const button = event.target.closest("button, [data-open], [data-action]");
    if (!button) return;
    if (button.hasAttribute("data-panel")) return openPanel(button);
    if (button.dataset.action) {
      event.preventDefault();
      return act(button.dataset.action, button);
    }
    const { start, open, toggle: flag } = button.dataset;
    if (start || open) {
      go(start || open, page.flags, start ? "reset" : "direct");
      window.scrollTo(0, 0);
      if (open && open !== targets.filtered && !root.querySelector(".ht-scrim")) root.querySelector(".picker button").focus();
    }
    if (flag) {
      go(page.base, toggle(page.flags, flag));
      root.querySelector(`[data-toggle="${flag}"]`)?.focus({ preventScroll: true });
    }
  });
}
