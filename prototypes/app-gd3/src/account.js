import { targets } from "./transitions.js";
import { loadSessions, openSessions } from "./sessions.js";
import { homeRoute } from "./accounts.js";
import { finishLogin } from "./screens/a01.js";
import { deletionCopy, welcomeCopy } from "./copy.js";
import { revokeDevice } from "./screens/a12.js";

export function scheduleAccount(page, store, go, announce) {
  if (page.base === targets.loadingSessions) return loadSessions(page, store, go, announce);
  if (page.base === targets.deleting) {
    announce(deletionCopy.processing);
    return setTimeout(() => {
      if (store.deleteError) return go(targets.deletionError, page.flags, "auto");
      signOut(store);
      go(targets.deleted, page.flags, "auto");
    }, 1200);
  }
  if (page.base === targets.signingIn) {
    announce(welcomeCopy.busy);
    return setTimeout(() => go(finishLogin(store), page.flags, "auto"), 1000);
  }
}

export function changeConsent(input, store, go) {
  if (input.name === "sharing") {
    if (store.account === "fitness") {
      store.journalAgreed = input.checked;
      go(targets.journalConsent);
    } else go(input.checked ? targets.agreed : targets.consent);
    document.querySelector('.stage input[name="sharing"]').focus();
  } else if (input.name === "reminders") {
    store.reminders = input.checked;
    input.closest("label").classList.toggle("is-on", input.checked);
    input.nextElementSibling.classList.toggle("is-on", input.checked);
  }
}

function signOut(store) {
  store.signedOut = true;
  store.signedIn = false;
}

export const dismissRoutes = {
  [targets.withdrawn]: targets.home,
  [targets.withdraw]: targets.privacy,
  [targets.reauth]: targets.consequences,
  [targets.confirmDeletion]: targets.consequences,
};

export function returnFocus(previous, route) {
  if (dismissRoutes[previous] !== route) return;
  if (previous === targets.withdrawn) return "capture";
  if (previous === targets.withdraw) return "sharing";
  return "reauth";
}

export function accountAction(action, { page, store, go, capture, button }) {
  switch (action) {
    case "sessions": return openSessions(page, store, go);
    case "sessions-back": return go(store.sessions.from ?? homeRoute(store), page.flags, "replace");
    case "sessions-retry": return go(targets.loadingSessions, page.flags, "replace");
    case "profile": return go(store.account === "fitness" ? targets.journalProfile : targets.profile);
    case "devices": return go(targets.devices);
    case "revoke": return revokeDevice(button.dataset.device, store, go);
    case "privacy": return go(targets.privacy);
    case "reviewAlerts":
      const field = store.account === "fitness" ? "reminders" : "reviewAlerts";
      store[field] = !store[field];
      button.classList.toggle("is-on", store[field]);
      button.ariaChecked = String(store[field]);
      return;
    case "sharing":
      if (store.sharing) return go(targets.withdraw);
      store.sharing = true;
      store.consentToday = true;
      go(targets.privacy);
      document.querySelector('.stage [data-action="sharing"]').focus();
      return;
    case "reminders":
      store.reminders = !store.reminders;
      go(targets.privacy);
      document.querySelector('.stage [data-action="reminders"]').focus();
      return;
    case "withdraw":
      store.sharing = false;
      store.queue = [];
      return go(targets.privacy);
    case "consequences": return go(targets.consequences);
    case "reauth": return go(targets.reauth);
    case "verify": return go(targets.confirmDeletion);
    case "delete": return go(targets.deleting);
    case "google":
    case "apple":
      if (page.base === targets.signingIn) return;
      store.provider = action;
      return go(targets.signingIn);
    case "logout":
      signOut(store);
      return go(targets.welcome);
    case "welcome": return go(targets.welcome);
    case "accept":
    case "skip":
      store.sharing = action === "accept";
      store.consentToday = store.sharing;
      if (!store.sharing) store.reminders = false;
      return go(homeRoute(store));
    case "restore":
      store.sharing = true;
      store.consentToday = true;
      return capture();
  }
}
