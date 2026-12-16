import { privacyCopy as text, consentCopy } from "../copy.js";
import { appbar, button } from "../ui/common.js";
import { dialog, toggleButton } from "../ui/account.js";
import { icon } from "../ui/icons.js";

function permission(id, name, label, description, art, enabled) {
  return `<div class="ht-row">
    <span class="ht-row__icon" aria-hidden="true">${art}</span>
    <span class="ht-row__text"><span class="c-title" id="${id}">${label}</span>
      <span class="ht-row__sub">${description}</span></span>
    ${toggleButton(name, id, enabled)}
  </div>`;
}

export function privacy({ key, store, isAndroid }) {
  const message = store.consentToday ? text.today : text.enabled;
  const details = key === "withdraw" ? dialog({
    id: "a13-d", danger: true, title: text.question, art: icon.cameraBlocked,
    body: store.queue.length ? text.reason + " " + text.pending : text.reason,
    actions: button("withdraw", text.withdraw, "danger") + button("privacy", text.keep, "ghost"),
  }) : "";
  return `${appbar(text.title, isAndroid, true, "profile")}
    <div class="scr scr-pad scr-gap">
      <p class="scr-text">${text.help}</p>
      <div class="ht-list">
        ${permission("a13-t1", "sharing", consentCopy.share, store.sharing ? message : text.off, icon.camera, store.sharing)}
        ${permission("a13-t2", "reminders", consentCopy.reminders, store.reminders ? text.on : text.off, icon.bell, store.reminders)}
      </div>
      <div class="ht-banner ht-banner--info">${icon.info}
        <div class="ht-banner__body"><span>${text.info}</span></div></div>
      <a class="ht-link ext" data-action="later" href="#">${consentCopy.policy}${icon.external}</a>
    </div>${details}`;
}
