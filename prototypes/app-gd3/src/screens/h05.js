import { coachCopy as text } from "../coach-copy.js";
import { visibleCheckin } from "../checkins.js";
import { queuedChip } from "./h01.js";
import { copy } from "../copy.js";
import { dialog } from "../ui/account.js";
import { appbar, button, escapeText } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { muscles, sessionDate } from "../sessions.js";

function field(label, value) {
  return `<div class="hc-kv"><b>${label}</b><span>${escapeText(value)}</span></div>`;
}

function removeDialog(client) {
  return dialog({
    id: "hc-delete", title: text.question, body: text.refund(client.name), danger: true, art: icon.trash,
    actions: button("hc-delete", icon.shield + text.verify, "danger") + button("hc-keep", text.keep, "ghost"),
  });
}

export function checkinDetail({ store, isAndroid }) {
  const { selected, deleting } = store.coach;
  const record = visibleCheckin(store.coach, selected);
  const { client, time, note, date, left } = record;
  const admin = store.account === "admin";
  const coachFields = field(text.muscles, muscles(record)) + field(text.note, note || copy.noNotes)
    + field(text.balanceAfter, text.count(left));
  const action = admin ? button("hc-remove", icon.trash + text.remove, "danger-ghost") :
    button("hc-edit", icon.edit + text.editCheckin, "secondary") + `<p class="scr-small">${text.wrong}</p>`;
  return `${appbar(text.checkin, isAndroid, true, "hc-history")}
    <div class="scr scr-pad scr-gap">
      <div class="hc-list">
        ${field(text.client, client.name + " · " + text.plan(client.total))}
        ${field(text.time, sessionDate(date) + " · " + time)}
        ${admin ? field(text.author, selected.author ?? text.coach) : coachFields}
      </div>
      ${record.queued ? `<div>${queuedChip}<p class="scr-small">${text.pendingEdit}</p></div>` : ""}
      ${action}
    </div>
    ${admin && deleting ? removeDialog(client) : ""}`;
}
