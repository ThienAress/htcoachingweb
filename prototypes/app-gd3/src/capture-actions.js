import { saveToJournal } from "./accounts.js";
import { shell } from "./copy.js";
import { lunch, photos } from "./fixtures.js";
import { targets } from "./transitions.js";

export function captureAction(action, ctx) {
  const { page, store, button, go, navigate, draw, submit, dismiss, notify, captureState } = ctx;

  function capture() {
    if (!store.sharing && store.account === "fitness") {
      store.journalAgreed = false;
      return navigate(targets.journalConsent);
    }
    if (!store.sharing) return navigate(targets.withdrawn);
    store.draft = { ...lunch, note: "" };
    openCamera();
  }

  function openCamera() {
    if (!store.camera) return navigate(targets.unavailable);
    if (store.permission === "ask") return navigate(targets.ask);
    if (store.permission === "denied") return navigate(targets.denied);
    navigate(targets.camera);
  }

  function saveMeal() {
    if (!store.online) {
      store.queue.push({ ...store.draft });
      return navigate(targets.saved);
    }
    if (!store.signedIn) {
      captureState.draftRoute = page.base;
      return navigate(targets.expired);
    }
    navigate(targets.sending);
  }

  switch (action) {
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
      captureState.queueLogin = page.base === targets.loginRequired;
      return go(targets.signIn);
    case "resume":
      store.signedIn = true;
      if (captureState.queueLogin) return go(store.online ? targets.uploading : targets.waiting);
      return store.online ? submit("push") : saveMeal();
    case "retry":
      store.queue = [store.errors[Number(button.closest("[data-index]").dataset.index)]];
      return go(store.online ? targets.uploading : targets.waiting);
    case "remove":
      store.errors.splice(Number(button.closest("[data-index]").dataset.index), 1);
      if (!store.errors.length) return go(targets.empty);
      return draw(page, false);
    default: return false;
  }
}
