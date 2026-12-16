import { coachCopy as text } from "../coach-copy.js";
import { copy, shell } from "../copy.js";
import { sessionDate, today } from "../sessions.js";
import { button, escapeText } from "../ui/common.js";
import { dialog } from "../ui/account.js";
import { icon } from "../ui/icons.js";
import { checkinList } from "./h01.js";

function warning(key, form) {
  const last = key === "last-session";
  if (!last && key !== "already-today") return "";
  const message = last ? text.last : text.repeat(form.client.name, form.previous.time);
  return `<div class="ht-banner ht-banner--${last ? "warning" : "info"}">
    ${last ? icon.warning : icon.info}<div class="ht-banner__body"><span>${message}</span></div>
  </div>`;
}

function primary(key, form) {
  if (form.editing) return text.save;
  if (key === "last-session") return text.lastAction;
  if (key === "already-today") return text.repeatAction;
  return text.checkin;
}

function sheet(key, form) {
  const { client, groups, note, time, editing } = form;
  const day = editing && editing.date !== today ? sessionDate(editing.date) : copy.today;
  const chips = text.groups.map((label, index) => {
    const active = groups.has(index);
    return `<button class="ht-chip ht-chip--select${active ? " is-on" : ""}" data-action="hc-group"
      data-group="${index}" aria-pressed="${active}">${label}</button>`;
  });
  return `<div class="ht-scrim ht-scrim--sheet">
    <div class="ht-sheet hc-sheet" role="dialog" aria-modal="true" aria-labelledby="hc-title">
      <div class="ht-sheet__grab"></div>
      <div><div class="hc-sheet-title">
        <h2 id="hc-title">${text.title(client.name)}</h2>
        <button class="ht-iconbtn" data-action="hc-dismiss" aria-label="${shell.close}">${icon.close}</button>
      </div>
        <p class="scr-small">${text.balance(client.total, client.left)}</p></div>
      ${warning(key, form)}
      <div class="ht-field"><span class="hc-label">${text.time}</span>
        <div class="hc-time"><span>${day}, ${time}</span>
          <a class="ht-link" href="#" data-action="later">${text.change}</a>
        </div>
      </div>
      <div class="ht-field"><span class="hc-label">${text.muscles}</span>
        <div class="hc-chips" role="group" aria-label="${text.muscles}">${chips.join("")}</div>
      </div>
      <div class="ht-field">
        <label class="hc-label" for="hc-note">${text.note} <span>${copy.optional}</span></label>
        <textarea class="ht-input ht-textarea" id="hc-note" rows="2"
          placeholder="${text.placeholder}">${escapeText(note)}</textarea>
      </div>
      <div class="hc-actions">
        <button class="ht-btn ht-btn--primary ht-btn--block" data-action="hc-submit"
          ${groups.size ? "" : 'disabled aria-describedby="hc-why"'}>${primary(key, form)}</button>
        <p class="ht-btn-note" id="hc-why" ${groups.size ? "hidden" : ""}>${text.required}</p>
        ${button("hc-close", text.cancel, "ghost")}
      </div>
    </div>
  </div>`;
}

export function checkinSheet(ctx) {
  const form = ctx.store.coach.form;
  const overlay = ctx.key === "rejected" ? dialog({
    id: "hc-reject", danger: true, title: text.rejected(form.client.name), body: text.reason,
    art: icon.error, actions: button("hc-close", text.dismiss),
  }) : sheet(ctx.key, form);
  return checkinList(ctx, overlay, true);
}
