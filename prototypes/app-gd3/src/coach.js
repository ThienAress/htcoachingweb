import { applyCheckin, newForm } from "./checkins.js";
import { targets } from "./transitions.js";
import { results } from "./screens/h01.js";
import { coachCopy as text } from "./coach-copy.js";

function listRoute(store) {
  if (!store.online) return targets.offlineCheckins;
  return store.coach.search ? targets.search : targets.checkins;
}

// History entries identify a receipt, never the note or the customer's name.
export function restoreCheckin(route, coach) {
  const field = route === targets.checkedIn ? "last" : "selected";
  const id = history.state.checkinId ?? coach[field]?.id;
  const record = coach.records.find(item => item.id === id);
  if (!record) return false;
  coach[field] = record;
  history.replaceState({ ...history.state, checkinId: id }, "");
  return true;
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

// Forward may revisit the entry left behind when an edit returned to H05.
export function restoreSheet(page, coach, go) {
  if (page.base === targets.rejected) return true;
  const form = coach.form;
  const { request, from } = history.state;
  if (request && (request !== form.request || coach.processed.has(request) || coach.pending.includes(form))) {
    go(from, page.flags, "replace");
    return false;
  }
  history.replaceState({ ...history.state, request: form.request, from: form.from }, "");
  return true;
}

function submitForm(page, store, go) {
  const { coach } = store;
  const { form, processed, pending } = coach;
  if (!form.groups.size || processed.has(form.request) || pending.includes(form)) return;
  form.author = store.account === "admin" ? text.admin : text.coach;
  if (!store.online) {
    pending.push(form);
    if (form.editing && form.from !== targets.checkedIn) return go(form.from, page.flags, "back");
    return go(targets.offlineCheckins, page.flags, "replace");
  }
  const destination = applyCheckin(coach, form, store.rejectCheckin);
  const returnToDetail = form.editing && destination === form.from && form.from !== targets.checkedIn;
  go(destination, page.flags, returnToDetail ? "back" : "replace");
}

export function coachNetwork(page, store, go, notify) {
  const { coach, online } = store;
  const onList = page.base.startsWith("h01-");
  if (online && coach.pending.length) {
    const messages = [];
    let rejected;
    for (const request of coach.pending.splice(0)) {
      const destination = applyCheckin(coach, request, store.rejectCheckin);
      if (!destination) continue;
      const { name, left } = request.client;
      if (destination === targets.rejected) {
        rejected = request;
        messages.push(text.rejected(name));
      } else {
        if (onList && request.editing) coach.last = request.editing;
        messages.push(request.editing ? text.savedEdit(name) : text.success(name, left));
      }
    }
    if (onList && rejected) {
      coach.form = rejected;
      return go(targets.rejected);
    }
    if (onList && messages.length) {
      coach.delivery = { record: coach.last, message: messages.join(". ") };
      return go(targets.checkedIn);
    }
    go(page.base);
    if (rejected) messages.push(text.reason);
    if (messages.length) notify(messages.join(". "), Boolean(rejected));
    return;
  }
  if (!online) coach.search = "";
  go(onList ? listRoute(store) : page.base);
}

export function closeCoach(store, go) {
  const { form } = store.coach;
  store.coach.restoreFocus = form.editing ? '[data-action="hc-edit"]' : `[data-client="${form.client.id}"]`;
  go(form.editing ? form.from : listRoute(store), undefined, "back");
}

export function keepCheckin(coach, go) {
  coach.deleting = false;
  go(targets.adminDetail);
  document.querySelector('.stage [data-action="hc-remove"]').focus();
}

function deleteCheckin(coach, go, notify) {
  const { selected, records } = coach;
  const index = records.indexOf(selected);
  if (index < 0 || !coach.deleting) return;
  coach.deleting = false;
  selected.client.left++;
  // Removing an earlier session also changes the balance on later receipts.
  for (const later of records.slice(0, index)) {
    if (later.client === selected.client) later.left++;
  }
  records.splice(index, 1);
  if (coach.last === selected) coach.last = undefined;
  go(targets.history);
  notify(text.deleted(selected.client.name));
}

export function coachAction(action, button, page, store, go, notify) {
  const { coach } = store;
  const admin = store.account === "admin";
  switch (action) {
    case "hc-history": return go(targets.history);
    case "hc-profile": return go(targets.coachProfile);
    case "hc-admin": return notify(text.manageHelp);
    case "hc-record":
      coach.selected = coach.records.find(record => record.id === Number(button.dataset.record));
      coach.deleting = false;
      return go(admin ? targets.adminDetail : targets.sessionDetail);
    case "hc-remove":
      if (!admin) return;
      coach.deleting = true;
      return go(targets.adminDetail);
    case "hc-keep": return keepCheckin(coach, go);
    case "hc-delete":
      if (admin) deleteCheckin(coach, go, notify);
      return;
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
      const record = page.base === targets.checkedIn ? coach.last : coach.selected;
      return go(newForm(coach, record.client, record, page.base));
    }
    case "hc-group": return changeGroup(button, coach.form);
    case "hc-submit": return submitForm(page, store, go);
    case "hc-dismiss":
    case "hc-close": return closeCoach(store, go);
  }
}

export function bindCoach(root, page, store, go) {
  const { coach } = store;
  if (coach.restoreFocus) {
    root.querySelector(".stage " + coach.restoreFocus)?.focus();
    coach.restoreFocus = undefined;
  }
  const scrim = root.querySelector(".stage .ht-scrim--sheet");
  if (scrim) scrim.onclick = event => {
    if (event.target === scrim) closeCoach(store, go);
  };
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
