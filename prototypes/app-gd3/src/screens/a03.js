import { copy, journalCopy, mealName } from "../copy.js";
import { sessionCopy } from "../sessions-copy.js";
import { coachingSessions, muscles, today as sessionDay } from "../sessions.js";
import { breakfast, lunch } from "../fixtures.js";
import { escapeText, journalCards, mealCard, recentMeals, tabs, toast } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { newlyConfirmed, packageRoutes } from "../accounts.js";
import { packageToday } from "./packages.js";

function loading() {
  return `<div class="scr scr-pad" aria-busy="true">
    <span class="ht-sr">${copy.loading}</span>
    <div class="ht-skel" style="height:78px;border-radius:16px"></div>
    <div class="ht-skel ht-skel--title" style="width:45%;margin-top:8px"></div>
    ${[60, 55].map(width => `<div class="ht-meal" aria-hidden="true">
      <div class="ht-skel ht-skel--thumb"></div>
      <div class="ht-meal__body">
        <div class="ht-skel ht-skel--title" style="width:${width}%"></div>
        <div class="ht-skel ht-skel--line" style="width:${width * 2 - 35}%"></div>
        <div class="ht-skel" style="width:${width - 20}%;height:24px;border-radius:12px"></div>
      </div></div>`).join("")}
    <div class="ht-skel ht-skel--title" style="width:30%;margin-top:8px"></div>
    <div class="ht-skel" style="height:134px;border-radius:16px"></div>
  </div>`;
}

function error() {
  return `<div class="scr scr-center">
    <div class="ht-empty" role="alert">
      <div class="ht-empty__art ht-empty__art--danger">${icon.warning}</div>
      <h2 class="ht-empty__title">${copy.error}</h2>
      <p class="ht-empty__text">${copy.errorHelp}</p>
      <button class="ht-btn ht-btn--primary" data-action="home">${icon.retry}${copy.retry}</button>
    </div></div>`;
}

function highlight(review) {
  const { id, meal, comment } = review ?? { id: "breakfast", meal: breakfast.meal, comment: copy.comment };
  return `<a class="ht-card highlight" href="#" data-action="detail" data-meal="${id}">
    <span class="ht-avatar">${copy.avatar}</span>
    <span><b>${copy.commentTitle(meal)}</b><span>${escapeText(copy.quoted(comment))}</span></span>${icon.open}</a>`;
}

function banner(count) {
  return `<a class="ht-banner ht-banner--warning" href="#" data-action="queue">
    ${icon.clock}<div class="ht-banner__body">
      <b>${copy.pendingCount(count)}</b><span>${copy.automatic}.</span>
    </div><span class="ht-banner__action">${copy.view}</span></a>`;
}

function attendance(store) {
  if (store.account !== "coaching") return "";
  const records = coachingSessions(store).records.filter(record => record.date === sessionDay);
  const rows = records.map(record => `<div class="ht-row">
    <span class="ht-row__icon" aria-hidden="true">${icon.calendar}</span>
    <span class="ht-row__text"><span class="att-name">${muscles(record)}</span>
      <span class="ht-row__sub">${record.time}</span>
    </span>
    <span class="session-balance">${sessionCopy.remaining(record.left)}</span>
  </div>`);
  return `<section data-attendance>
    <div class="sec-head"><h2 class="sec-title">${sessionCopy.attendance}</h2>
      <a class="sec-link" href="#" data-action="sessions">${sessionCopy.view}</a>
    </div>
    <div class="ht-list">${rows.join("")}</div>
  </section>`;
}

export function today({ key, store, labels, large }) {
  if (packageRoutes.includes(`a03-${key}`)) return packageToday(key, store, labels);
  if (key === "fitness") {
    return `<div class="ht-largetitle"><div><h1>${copy.today}</h1><p>${journalCopy.date}</p></div></div>
      <div class="scr scr-pad">
        <div class="sec-head"><h2 class="sec-title">${copy.todayMeals}</h2>
          <span class="scr-small">${copy.count(store.journal.today.length)}</span></div>
        ${journalCards(store, "today")}
      </div>${tabs(labels)}`;
  }
  const { queue, submitted, online } = store;
  const samples = !newlyConfirmed(store);
  const review = key === "data" && ((samples && !large) || store.reviews.length > 0);
  const header = `<div class="ht-largetitle"><div><h1>${copy.today}</h1>
    <p>${online ? copy.date : copy.updated}</p></div></div>`;
  const navigation = tabs(labels, 0, online && store.unread.size > 0);
  if (key === "loading") return header + loading() + navigation;
  if (key === "error") return header + error() + navigation;

  const sent = samples && !submitted.length && !queue.length ? [lunch] : submitted;
  const count = copy.count(sent.length + (samples ? 1 : 0));
  let message = "";
  if (key === "sent" && sent.length) message = toast(copy.delivered(mealName(sent[0].meal)), true);
  if (key === "offline" && queue.length) message = toast(copy.saved(mealName(queue.at(-1).meal)));
  if (key === "online") message = toast(copy.queueDone(sent.length));

  return `${header}<div class="scr scr-pad">
    ${queue.length ? banner(queue.length) : ""}
    ${review ? highlight(store.reviews[0]) : ""}
    <div class="sec-head"><h2 class="sec-title">${copy.todayMeals}</h2>
      ${(large && key === "data") || queue.length ? "" : `<span class="scr-small">${count}</span>`}
    </div>
    ${recentMeals(store)}
    ${samples ? mealCard(breakfast, "reviewed", copy.breakfastNote, "breakfast") : ""}
    ${attendance(store)}
  </div>${message}${navigation}`;
}
