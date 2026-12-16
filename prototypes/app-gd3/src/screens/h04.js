import { coachCopy as text } from "../coach-copy.js";
import { historyCopy } from "../copy.js";
import { tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";

export function muscles(record) {
  return record.groups.map(index => text.groups[index]).join(", ");
}

function row(record) {
  const { client, time, id, left } = record;
  return `<button class="hc-row" data-action="hc-record" data-record="${id}">
    <span class="ht-avatar" aria-hidden="true">${client.id}</span>
    <span class="hc-row__body">
      <span class="hc-row__name">${client.name}</span>
      <span class="hc-row__sub">${time} · ${muscles(record)} · ${text.remaining(left)}</span>
    </span>${icon.chevron}
  </button>`;
}

function day(records, today) {
  const items = records.filter(record => record.today === today);
  if (!items.length) return "";
  return `<div class="sec-head">
      <h2 class="sec-title">${today ? historyCopy.today : historyCopy.saturday}</h2>
      <span class="scr-small">${text.count(items.length)}</span>
    </div>
    <div class="hc-list">${items.map(row).join("")}</div>`;
}

export function checkinHistory({ store, labels }) {
  const { records } = store.coach;
  return `<div class="ht-largetitle hc-history"><h1>${text.history}</h1>
      <button class="ht-chip ht-chip--select" aria-label="${text.changeMonth}"
        data-action="later">${text.month}${icon.chevron}</button>
    </div>
    <div class="scr scr-pad">${day(records, true)}${day(records, false)}</div>
    ${tabs(labels, 1)}`;
}
