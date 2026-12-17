import { copy, deletionCopy as text, profileCopy, shell } from "../copy.js";
import { appbar, button, spinner } from "../ui/common.js";
import { dialog } from "../ui/account.js";
import { icon } from "../ui/icons.js";

const days = `<span class="ph">${text.days}</span>`;

function confirmation(key, provider) {
  const cancel = button("consequences", text.cancel, "ghost");
  if (key === "reauth") {
    return dialog({
      id: "a14-s2", title: text.reauth, body: text.identity(profileCopy[provider]), art: icon.lock, sheet: true,
      actions: button("verify", copy[provider], provider === "apple" ? "dark" : "secondary") + cancel,
    });
  }
  return dialog({
    id: "a14-d3", title: text.question, body: text.consequence, art: icon.trash, danger: true,
    actions: button("delete", profileCopy.delete, "danger") + cancel,
  });
}

function consequences() {
  const items = [
    [icon.photoOff, text.photos], [icon.logout, text.devices],
    [icon.training, text.plan], [icon.document, text.records],
  ];
  return `<div class="scr scr-pad scr-gap" tabindex="0">
    <div class="ht-dialog__icon ht-dialog__icon--danger">${icon.trash}</div>
    <h2 class="del-h">${text.title}</h2>
    <ul class="conseq">${items.map(([art, label]) =>
      `<li><span class="ht-row__icon" aria-hidden="true">${art}</span>${label}</li>`).join("")}</ul>
    <div class="ht-banner ht-banner--warning">${icon.clock}
      <div class="ht-banner__body"><span>${text.warning} ${days} ${text.final}</span></div></div>
  </div>`;
}

function result(key, header) {
  if (key === "done") {
    return `<div class="scr scr-center"><div class="ht-empty" role="status">
      <div class="ht-empty__art ht-empty__art--success">${icon.complete}</div>
      <h1 class="ht-empty__title">${text.done}</h1>
      <p class="ht-empty__text">${text.closed} ${days} ${text.unit}</p>
    </div></div><div class="scr-cta">${button("logout", shell.close)}</div>`;
  }
  if (key === "processing") {
    return `<div class="ht-appbar"><span class="ht-appbar__spacer"></span>
      <h1 class="ht-appbar__title">${profileCopy.delete}</h1><span class="ht-appbar__spacer"></span></div>
      <div class="scr scr-center"><div class="ht-empty" role="status">
        <div class="ht-empty__art ht-empty__art--neutral busy-art">${spinner}</div>
        <h2 class="ht-empty__title">${text.processing}</h2><p class="ht-empty__text">${text.wait}</p>
      </div></div>`;
  }
  return `${header}<div class="scr scr-center"><div class="ht-empty" role="alert">
    <div class="ht-empty__art ht-empty__art--danger">${icon.warning}</div>
    <h2 class="ht-empty__title">${text.error}</h2><p class="ht-empty__text">${text.retry}</p>
  </div></div><div class="scr-cta">${button("delete", copy.retry, "danger")}${button("profile", copy.defer, "ghost")}</div>`;
}

export function deletion({ key, store, isAndroid }) {
  const header = appbar(profileCopy.delete, isAndroid, true, "profile");
  if (["processing", "done", "error"].includes(key)) return result(key, header);
  const actions = key === "consequences"
    ? `<div class="scr-cta">${button("reauth", copy.proceed, "danger")}${button("profile", text.keep, "ghost")}</div>`
    : confirmation(key, store.provider);
  return header + consequences() + actions;
}
