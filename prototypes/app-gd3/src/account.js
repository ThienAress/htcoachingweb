import { targets } from "./transitions.js";
import { finishLogin } from "./screens/a01.js";
import { welcomeCopy } from "./copy.js";

export function scheduleAccount(page, store, go, announce) {
  if (page.base === targets.signingIn) {
    announce(welcomeCopy.busy);
    return setTimeout(() => go(finishLogin(store), page.flags, "auto"), 1000);
  }
}

export function changeConsent(input, store, go) {
  if (input.name === "sharing") {
    go(input.checked ? targets.agreed : targets.consent);
    document.querySelector('.stage input[name="sharing"]').focus();
  } else if (input.name === "reminders") {
    store.reminders = input.checked;
    input.closest("label").classList.toggle("is-on", input.checked);
    input.nextElementSibling.classList.toggle("is-on", input.checked);
  }
}

export function accountAction(action, { page, store, go, capture }) {
  switch (action) {
    case "google":
    case "apple":
      if (page.base === targets.signingIn) return;
      store.provider = action;
      return go(targets.signingIn);
    case "logout":
      store.signedIn = false;
      return go(targets.welcome);
    case "welcome": return go(targets.welcome);
    case "accept":
    case "skip":
      store.sharing = action === "accept";
      if (!store.sharing) store.reminders = false;
      return go(targets.home);
    case "restore":
      store.sharing = true;
      return capture();
  }
}
