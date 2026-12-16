import { copy, detailCopy, noticeCopy as notice } from "../copy.js";
import { escapeText, tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { targets } from "../transitions.js";
import { openDetail } from "./a08.js";
import { homeRoute, newlyConfirmed } from "../accounts.js";

export function openInbox(store, go) {
  store.offlineInbox = !store.online;
  go(store.online ? targets.notifications : targets.disconnected);
}

export function readNotice(store, id, from, go) {
  // Opening the simulated push leaves the new inbox item unread until opened in A10.
  if (from !== targets.lock) store.unread.delete(id);
  if (from === targets.lock && store.version === "required") store.updateReturn = targets.reviewed;
  if (id === "plan") return go(homeRoute(store));
  if (id === "reviewedLunch") store.lunchReviewed = true;
  openDetail(store, id, from === targets.lock ? targets.home : from, go);
}

const items = {
  reviewedLunch: [notice.lunch, detailCopy.lunch, "14:05"],
  breakfast: [copy.breakfast, copy.comment, copy.morning],
  plan: [notice.plan, notice.planHelp, notice.friday],
  dinner: [copy.dinner, copy.dinnerNote, copy.yesterday],
};

function row(id, unread, [title, body, time] = items[id]) {
  return `<a class="ht-notif${unread ? " is-unread" : ""}" href="#" data-action="notice" data-meal="${id}">
    <span class="ht-notif__icon" aria-hidden="true">${id === "plan" ? icon.plan : icon.review}</span>
    <span class="ht-notif__body">
      ${unread ? `<span class="ht-sr">${notice.unread}</span>` : ""}
      <span class="ht-notif__title">${title}</span>
      <span class="ht-notif__text">${escapeText(body)}</span>
      <span class="ht-notif__time">${time}</span>
    </span>
    ${unread ? '<span class="ht-notif__dot" aria-hidden="true"></span>' : ""}
  </a>`;
}

export function noticeList(store) {
  const { unread, online } = store;
  const reviews = store.reviews.map(item =>
    row(item.id, unread.has(item.id), [notice.reviewed(item.meal), item.comment, notice.time]));
  const readAll = online ? `<button class="text-btn" data-action="read-all" ${unread.size ? "" : "disabled"}>
    ${notice.readAll}</button>` : "";
  if (newlyConfirmed(store)) {
    return `<div class="scr scr-pad">
      <div class="sec-head"><h2 class="sec-title">${copy.today}</h2>${readAll}</div>
      <div class="ht-list">${reviews.join("")}${row("plan", unread.has("plan"))}</div>
    </div>`;
  }
  return `<div class="scr scr-pad">
    <div class="sec-head"><h2 class="sec-title">${copy.today}</h2>${readAll}</div>
    <div class="ht-list">
      ${reviews.join("")}
      ${online ? row("reviewedLunch", unread.has("reviewedLunch")) : ""}
      ${row("breakfast", false)}
    </div>
    <div class="sec-head"><h2 class="sec-title">${copy.before}</h2></div>
    <div class="ht-list">
      ${online ? row("plan", unread.has("plan")) : ""}
      ${row("dinner", false)}
    </div>
  </div>`;
}

function message(error) {
  return `<div class="scr scr-center"><div class="ht-empty" ${error ? 'role="alert"' : ""}>
    <div class="ht-empty__art ht-empty__art--${error ? "danger" : "neutral"}">
      ${error ? icon.warning : icon.bell}
    </div>
    <h2 class="ht-empty__title">${error ? notice.error : notice.empty}</h2>
    <p class="ht-empty__text">${error ? notice.retryHelp : notice.help}</p>
    ${error ? `<button class="ht-btn ht-btn--primary" data-action="notifications">${icon.retry}${copy.retry}</button>` : ""}
  </div></div>`;
}

export function notifications({ key, store, labels }) {
  return `<div class="ht-largetitle"><div><h1>${copy.notifications}</h1></div></div>
    ${key === "data" ? noticeList(store) : message(key === "error")}
    ${tabs(labels, 3, store.unread.size > 0)}`;
}
