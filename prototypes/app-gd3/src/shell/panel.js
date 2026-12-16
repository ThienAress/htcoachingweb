import { controls, shell } from "../copy.js";
import { packageRoutes } from "../accounts.js";

const choices = {
  packageRoute: packageRoutes,
  rejectCheckin: [false, true],
  version: ["current", "recommended", "required"],
  deleteError: [false, true], revokeError: [false, true], reviewError: [false, true],
  loginResult: ["success", "cancel", "network", "unlinked", "staff"],
  online: [false, true], signedIn: [false, true], permission: ["ask", "granted", "denied"],
  camera: [false, true], quality: ["normal", "large", "format"],
  dark: [false, true], android: [false, true], tx2: [false, true],
};

function group(key, current, optionsList, accounts) {
  const [title, ...labels] = controls[key];
  if (key === "account") labels.push(...accounts.map(account => account.name));
  const options = optionsList.map((option, index) => `<label>
    <input type="radio" value="${index}" name="${key}" ${current === option ? "checked" : ""}>
    <span>${labels[index]}</span></label>`);
  return `<fieldset><legend>${title}</legend><div>${options.join("")}</div></fieldset>`;
}

export function createPanel(catalog, change, start) {
  const values = { ...choices, account: catalog.accounts.map(account => account.id) };
  const dialog = document.createElement("dialog");
  dialog.className = "panel";
  dialog.setAttribute("aria-labelledby", "panel-title");
  document.body.append(dialog);
  let trigger;
  dialog.onclose = () => {
    const update = document.querySelector('.stage [data-action="update"]');
    if (update) return update.focus({ preventScroll: true });
    if (trigger?.isConnected) trigger.focus();
    else if (trigger) document.querySelector(trigger.classList.contains("floating") ? ".floating" : ".tools [data-panel]")?.focus({ preventScroll: true });
  };
  dialog.onchange = event => {
    const { name, value } = event.target;
    change(name, values[name][Number(value)]);
  };
  dialog.onclick = event => {
    const element = event.target.closest("button");
    if (!element) return;
    dialog.close();
    if (element.dataset.start) start(element.dataset.start);
  };

  function refresh(store, flags) {
    for (const input of dialog.querySelectorAll("input")) {
      const current = store[input.name] ?? flags.includes(input.name);
      input.checked = current === values[input.name][Number(input.value)];
    }
  }

  function open(opener, store, flags) {
    trigger = opener;
    const fields = Object.keys(controls).map(key =>
      group(key, store[key] ?? flags.includes(key), values[key], catalog.accounts));
    const shortcuts = catalog.flows.map(flow =>
      `<button data-start="${flow.start}">${shell.start} ${flow.id} · ${flow.name}</button>`);
    dialog.innerHTML = `<header><h2 id="panel-title">${shell.panel}</h2>
      <button aria-label="${shell.close}" autofocus>×</button></header>
      ${fields.join("")}
      <div class="panel-actions">
        <button data-start="${catalog.flows[0].start}">${shell.reset}</button>
        ${shortcuts.join("")}
      </div>`;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  return { open, dialog, refresh };
}

export function bindSheet(root, dismiss) {
  const scrim = root.querySelector(".stage .ht-scrim");
  if (!scrim) return;
  for (const child of scrim.parentElement.children) {
    if (child !== scrim) child.inert = true;
  }
  const focusable = () => [...scrim.querySelectorAll("button:enabled, a[href], input:enabled, textarea:enabled")];
  focusable()[0].focus({ preventScroll: true });
  scrim.onkeydown = event => {
    if (event.key === "Escape") {
      event.preventDefault();
      dismiss();
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const buttons = focusable();
      const index = buttons.indexOf(document.activeElement);
      const next = index + (event.shiftKey ? -1 : 1);
      buttons[(next + buttons.length) % buttons.length].focus();
    }
  };
}
