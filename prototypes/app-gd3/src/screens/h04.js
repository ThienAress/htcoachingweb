import { coachCopy as text } from "../coach-copy.js";
import { muscles, sessionDate } from "../sessions.js";
import { visibleCheckin } from "../checkins.js";
import { queuedChip } from "./h01.js";
import { escapeText, tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";

function row(record) {
  const { client, time, id, left } = record;
  return `<button class="hc-row" data-action="hc-record" data-record="${id}">
    <span class="ht-avatar" aria-hidden="true">${client.id}</span>
    <span class="hc-row__body">
      <span class="hc-row__name">${client.name}</span>
      <span class="hc-row__sub">${time} · ${muscles(record)} · ${text.remaining(left)}</span>
      ${record.queued && record.note ? `<span class="hc-row__sub">${escapeText(record.note)}</span>` : ""}
    </span>${record.queued ? queuedChip : ""}${icon.chevron}
  </button>`;
}

function day(date, items) {
  return `<div class="sec-head">
      <h2 class="sec-title">${sessionDate(date, true)}</h2>
      <span class="scr-small">${text.count(items.length)}</span>
    </div>
    <div class="hc-list">${items.map(row).join("")}</div>`;
}

export function checkinHistory({ store, labels }) {
  const days = new Map();
  for (const record of store.coach.records) {
    if (!record.date.endsWith("/12/2026")) continue;
    if (!days.has(record.date)) days.set(record.date, []);
    days.get(record.date).push(visibleCheckin(store.coach, record));
  }
  const groups = Array.from(days, ([date, items]) => day(date, items));
  return `<div class="ht-largetitle hc-history"><h1>${text.history}</h1>
      <button class="ht-chip ht-chip--select" aria-label="${text.changeMonth}"
        data-action="later">${text.month}${icon.chevron}</button>
    </div>
    <div class="scr scr-pad">${groups.join("")}</div>
    ${tabs(labels, 1)}`;
}
