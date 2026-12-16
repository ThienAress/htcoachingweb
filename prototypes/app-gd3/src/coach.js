import { applyCheckin, newForm } from "./checkins.js";
import { targets } from "./transitions.js";
import { results } from "./screens/h01.js";

function listRoute(store) {
  if (!store.online) return targets.offlineCheckins;
  return store.coach.search ? targets.search : targets.checkins;
}

function changeGroup(button, form) {
  const index = Number(button.dataset.group);
  const active = !form.groups.has(index);
  if (active) form.groups.add(index);
  else form.groups.delete(index);
  button.ariaPressed = String(active);
  button.classList.toggle("is-on", active);
  const sheet = button.closest(".hc-sheet");
  const submit = sheet.querySelector('[data-action="hc-submit"]');
  submit.disabled = !form.groups.size;
  sheet.querySelector("#hc-why").hidden = !submit.disabled;
  if (submit.disabled) submit.setAttribute("aria-describedby", "hc-why");
  else submit.removeAttribute("aria-describedby");
}

function submitForm(store, go) {
  const { coach } = store;
  const { form, processed, pending } = coach;
  if (!form.groups.size || processed.has(form.request) || pending.includes(form)) return;
  if (!store.online) {
    pending.push(form);
    return go(targets.offlineCheckins);
  }
  go(applyCheckin(coach, form, store.rejectCheckin));
}

export function coachNetwork(page, store, go) {
  const { coach, online } = store;
  if (online && coach.pending.length) {
    const waiting = coach.pending.splice(0);
    for (const form of waiting) {
      coach.form = form;
      applyCheckin(coach, form, store.rejectCheckin);
    }
    return go(store.rejectCheckin ? targets.rejected : targets.checkedIn);
  }
  if (!online) coach.search = "";
  go(page.base.startsWith("h01-") ? listRoute(store) : page.base);
}

export function closeCoach(store, go) {
  const { form } = store.coach;
  go(form.editing ? form.from : listRoute(store));
  const selector = form.editing ? '[data-action="hc-edit"]' : `[data-client="${form.client.id}"]`;
  document.querySelector(".stage " + selector)?.focus();
}

export function coachAction(action, button, page, store, go) {
  const { coach } = store;
  switch (action) {
    case "hc-list":
    case "hc-clear":
      coach.search = "";
      go(listRoute(store));
      if (action === "hc-clear") document.querySelector("#hc-query").focus();
      return;
    case "hc-start": {
      const client = coach.customers.find(item => item.id === button.dataset.client);
      return go(newForm(coach, client));
    }
    case "hc-edit": {
      const record = coach.last;
      return go(newForm(coach, record.client, record, page.base));
    }
    case "hc-group": return changeGroup(button, coach.form);
    case "hc-submit": return submitForm(store, go);
    case "hc-close": return closeCoach(store, go);
  }
}

export function bindCoach(root, page, store, go) {
  const { coach } = store;
  const note = root.querySelector("#hc-note");
  if (note) note.oninput = () => { coach.form.note = note.value; };
  const search = root.querySelector("#hc-query");
  if (!search || page.base.startsWith("h02-")) return;
  search.oninput = event => {
    coach.search = search.value;
    const next = listRoute(store);
    if (next === page.base || event.isComposing) {
      root.querySelector(".hc-results").innerHTML = results(coach);
      root.querySelector('[data-action="hc-clear"]').hidden = !coach.search;
      return;
    }
    const cursor = search.selectionStart;
    go(next, page.flags, "replace");
    const input = root.querySelector("#hc-query");
    input.focus();
    input.setSelectionRange(cursor, cursor);
  };
}
