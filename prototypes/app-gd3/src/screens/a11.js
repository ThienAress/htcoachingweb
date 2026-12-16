import { journalCopy, profileCopy as text, welcomeCopy } from "../copy.js";
import { tabs } from "../ui/common.js";
import { toggleButton } from "../ui/account.js";
import { icon } from "../ui/icons.js";

export function row(action, art, label, description = "") {
  const danger = action === "consequences" ? " ht-row--danger" : "";
  const arrow = action === "hc-admin" || (action === "later" && !description) ? icon.external : icon.chevron;
  const sub = description ? `<span class="ht-row__sub">${description}</span>` : "";
  return `<a class="ht-row${danger}" href="#" data-action="${action}">
    <span class="ht-row__icon" aria-hidden="true">${art}</span>
    <span class="ht-row__text">${label}${sub}</span>${arrow}</a>`;
}

export function logoutRow() {
  return `<button class="ht-row" data-action="logout">
    <span class="ht-row__icon" aria-hidden="true">${icon.logout}</span>
    <span class="ht-row__text">${welcomeCopy.logout}</span>
  </button>`;
}

export function profile({ store, labels }) {
  const fitness = store.account === "fitness";
  const owner = fitness ? journalCopy : text;
  return `<div class="ht-largetitle"><div><h1>${text.title}</h1></div></div>
    <div class="scr scr-pad profile-list">
      <div class="ht-card profile">
        <span class="ht-avatar" aria-hidden="true">${owner.avatar}</span>
        <div><b>${store.user}</b><p class="scr-small">${owner.owner(text[store.provider])}</p></div>
      </div>
      <div class="ht-list">
        ${fitness ? "" : row("later", icon.calendar, text.sessions, text.history)}
        ${row("devices", icon.phone, text.devices, text.count(store.devices.length + 1))}
        ${row("privacy", icon.shield, text.privacy, text.permissions)}
        <div class="ht-row">
          <span class="ht-row__icon" aria-hidden="true">${icon.bell}</span>
          <span class="ht-row__text" id="a11-notif">${fitness ? journalCopy.reminder : text.notices}</span>
          ${toggleButton("reviewAlerts", "a11-notif", fitness ? store.reminders : store.reviewAlerts)}
        </div>
      </div>
      <div class="ht-list">
        ${row("later", icon.help, text.help)}
        ${row("later", icon.document, text.terms)}
      </div>
      <div class="ht-list">
        ${logoutRow()}
        ${row("consequences", icon.trash, text.delete)}
      </div>
      <p class="scr-small ver">${text.version}</p>
    </div>${tabs(labels, 4, store.online && store.unread.size > 0)}`;
}
