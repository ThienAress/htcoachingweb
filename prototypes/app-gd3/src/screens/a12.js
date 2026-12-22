import { copy, profileCopy, welcomeCopy, deviceCopy as text } from "../copy.js";
import { appbar, toast } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { targets } from "../transitions.js";

export function revokeDevice(id, store, go) {
  store.lastDevice = id;
  if (store.revokeError) return go(targets.revokeError);
  store.devices = store.devices.filter(device => id !== "others" && id !== device);
  go(targets.revoked);
}

function revokeButton(id, retry) {
  const all = id === "others";
  const style = retry ? "secondary" : "danger-ghost";
  const size = all ? "ht-btn--block" : "ht-btn--sm row-btn";
  const label = retry ? text.retry(text[id]) : text.revoke(text[id]);
  return `<button class="ht-btn ht-btn--${style} ${size}" data-action="revoke" data-device="${id}"
    aria-label="${label}">${retry ? copy.retry : all ? text.all : welcomeCopy.logout}</button>`;
}

function device(id, subtitle, error) {
  const action = id === "phone"
    ? `<span class="ht-tag ht-tag--here">${text.here}</span>`
    : revokeButton(id, error === id);
  return `<div class="ht-row" role="listitem">
    <span class="ht-row__icon" aria-hidden="true">${id === "desktop" ? icon.monitor : icon.phone}</span>
    <span class="ht-row__text">${text[id]}<span class="ht-row__sub">${subtitle}</span></span>
    ${action}</div>`;
}

export function devices({ key, store, isAndroid }) {
  const id = store.lastDevice;
  const error = key === "error" ? id : "";
  const info = error ? `<div class="ht-banner ht-banner--error" role="alert">${icon.error}
    <div class="ht-banner__body"><b>${text.error(text[id])}</b>
      <span>${id === "others" ? text.retryAll : text.failure}</span></div></div>`
    : `<p class="scr-text">${text.help}</p>`;
  const rows = store.devices.map(item => device(item, item === "android" ? text.recent : text.last, error));
  return `${appbar(profileCopy.devices, isAndroid, true, "profile")}
    <div class="scr scr-pad scr-gap devices">
      ${info}
      <div class="ht-list" role="list">${device("phone", text.current)}${rows.join("")}</div>
      ${rows.length ? revokeButton("others", error === "others") : ""}
      ${error ? "" : `<p class="scr-small">${text.hint}</p>`}
    </div>
    ${key === "revoked" ? toast(text.done(text[id])) : ""}`;
}
