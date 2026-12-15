import { copy } from "../copy.js";
import { tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { today } from "./a03.js";

function notification(group, title, detail, time) {
  return `<div class="sec-head"><h2 class="sec-title">${group}</h2></div>
    <div class="ht-list"><a class="ht-notif" href="#" data-action="later">
      <span class="ht-notif__icon" aria-hidden="true">${icon.review}</span>
      <span class="ht-notif__body">
        <span class="ht-notif__title">${title}</span>
        <span class="ht-notif__text">${detail}</span>
        <span class="ht-notif__time">${time}</span>
      </span>
    </a></div>`;
}

export function connectivity(ctx) {
  if (ctx.key === "online") return today(ctx);
  return `<div class="ht-largetitle"><div>
      <h1>${copy.notifications}</h1><p>${copy.updated}</p>
    </div></div>
    <div class="scr scr-pad">
      ${notification(copy.today, copy.breakfast, copy.comment, copy.morning)}
      ${notification(copy.before, copy.dinner, copy.dinnerNote, copy.yesterday)}
    </div>${tabs(ctx.labels, 3)}`;
}
