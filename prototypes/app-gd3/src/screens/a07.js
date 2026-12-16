import { copy, historyCopy as history, journalCopy } from "../copy.js";
import { mealDetails } from "../fixtures.js";
import { journalCards, mealCard, recentMeals, tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { limitedPackage, newlyConfirmed } from "../accounts.js";
import { pastMeals } from "./packages.js";

function loadingCard(title, text, chip) {
  return `<div class="ht-meal" aria-hidden="true">
    <div class="ht-skel ht-skel--thumb"></div>
    <div class="ht-meal__body">
      <div class="ht-skel ht-skel--title" style="width:${title}%"></div>
      <div class="ht-skel ht-skel--line" style="width:${text}%"></div>
      <div class="ht-skel" style="width:${chip}%;height:24px;border-radius:12px"></div>
    </div></div>`;
}

function loading() {
  return `<div class="scr scr-pad" aria-busy="true" tabindex="0">
    <span class="ht-sr">${history.busy}</span>
    <div class="ht-skel ht-skel--title" style="width:40%;margin-top:4px"></div>
    ${loadingCard(55, 85, 38)}${loadingCard(50, 70, 34)}
    <div class="ht-skel ht-skel--title" style="width:45%;margin-top:8px"></div>
    ${loadingCard(52, 80, 36)}${loadingCard(48, 76, 40)}
  </div>`;
}

function message(error) {
  return `<div class="scr scr-center">
    <div class="ht-empty" ${error ? 'role="alert"' : ""}>
      <div class="ht-empty__art ht-empty__art--${error ? "danger" : "neutral"}">
        ${error ? icon.warning : icon.meals}
      </div>
      <h2 class="ht-empty__title">${error ? history.error : history.first}</h2>
      <p class="ht-empty__text">${error ? history.errorHelp : history.firstHelp}</p>
      <button class="ht-btn ht-btn--primary" data-action="${error ? "meals" : "capture"}">
        ${error ? icon.retry + copy.retry : icon.camera + history.capture}
      </button>
    </div></div>`;
}

function day(title) {
  return `<div class="sec-head"><h2 class="sec-title">${title}</h2></div>`;
}

function cards(store) {
  if (store.account === "fitness") {
    const groups = Object.keys(store.journal).map(key => day(history[key]) + journalCards(store, key));
    return `<div class="scr scr-pad">${groups.join("")}</div>`;
  }
  if (newlyConfirmed(store)) {
    return `<div class="scr scr-pad">${day(history.today)}${recentMeals(store)}</div>`;
  }
  const { breakfast, dinner, snack, saturday } = mealDetails;
  const offline = !store.online;
  return `<div class="scr scr-pad">
    ${day(history.today)}
    ${recentMeals(store)}
    ${mealCard(breakfast, "reviewed", copy.breakfastNote, "breakfast")}
    ${day(history.yesterday)}
    ${mealCard(dinner, "reviewed", history.summary(copy.dinnerNote), "dinner")}
    ${mealCard(snack, "reviewed", offline ? history.later : history.summary(history.snackSummary), "snack", offline)}
    ${offline ? "" : day(history.saturday) + mealCard(saturday, "reviewed", history.summary(saturday.comment), "saturday")}
  </div>`;
}

export function mealHistory({ key, store, labels }) {
  if (limitedPackage(store)) {
    return `<div class="ht-largetitle"><div><h1>${history.title}</h1></div></div>
      <div class="scr scr-pad">${pastMeals()}</div>${tabs(labels, 1)}`;
  }
  const subtitle = {
    fitness: journalCopy.week(12 + store.journal.today.length - 2),
    loading: history.loading, empty: history.empty, error: history.stale, offline: copy.updated,
    data: history.week(newlyConfirmed(store) ? store.submitted.length : 12),
  };
  let body;
  if (key === "loading") body = loading();
  else if (key === "empty" || key === "error") body = message(key === "error");
  else body = cards(store);
  return `<div class="ht-largetitle"><div><h1>${history.title}</h1><p>${subtitle[key]}</p></div></div>
    ${body}${tabs(labels, 1, store.online && store.unread.size > 0)}`;
}
