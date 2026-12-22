import { copy, historyCopy, journalCopy, mealName, shell } from "../copy.js";
import { lunch, mealDetails, photoUrl } from "../fixtures.js";
import { newlyConfirmed } from "../accounts.js";
import { icon } from "./icons.js";
import { coachCopy } from "../coach-copy.js";

export function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function tabs(labels, active = 0, unread = false) {
  const staff = labels.length === 3;
  const actions = staff ? ["hc-list", "hc-history", "hc-profile"] : ["home", "meals", "notifications", "profile"];
  if (labels.length === 5) actions.splice(2, 0, "capture");
  const symbols = {
    home: icon.home, meals: icon.meals, notifications: icon.bell, profile: icon.person,
    "hc-list": icon.calendar, "hc-history": icon.history, "hc-profile": icon.person,
  };
  const items = labels.map((label, index) => {
    const selected = index === active;
    const capture = actions[index] === "capture";
    const dot = unread && actions[index] === "notifications";
    const mark = dot ? '<span class="ht-tab__dot" aria-hidden="true"></span>' : "";
    const graphic = capture ? `<span class="ht-capture">${icon.camera}</span>` : symbols[actions[index]];
    const name = capture ? copy.capture : dot ? copy.unread : label;
    return `<a href="#" data-action="${actions[index]}" aria-label="${name}"
      class="ht-tab${selected ? " is-active" : ""}${capture ? " ht-tab--capture" : ""}"
      ${selected ? 'aria-current="page"' : ""}>${graphic}${label}${mark}</a>`;
  });
  return `<nav class="ht-tabbar" aria-label="${staff ? coachCopy.navigation : copy.navigation}"
    style="grid-template-columns:repeat(${labels.length}, minmax(0, 1fr))">${items.join("")}</nav>`;
}

export function appbar(title, android, back = false, action = "home") {
  const symbol = back ? (android ? icon.androidBack : icon.back) : icon.close;
  return `<div class="ht-appbar">
    <button class="ht-iconbtn" ${back ? "data-back" : ""} data-action="${action}" aria-label="${back ? copy.back : shell.close}">${symbol}</button>
    ${title ? `<h1 class="ht-appbar__title">${title}</h1>` : ""}
    ${android ? "" : '<span class="ht-appbar__spacer"></span>'}
  </div>`;
}

export function button(action, label, style = "primary") {
  return `<button class="ht-btn ht-btn--${style} ht-btn--block" data-action="${action}">${label}</button>`;
}

export function network(online) {
  return `<div class="ht-netbar${online ? " ht-netbar--online" : ""}" role="status" aria-live="polite">
    ${online ? icon.online + copy.online : icon.offline + copy.offline}</div>`;
}

export function toast(message, link = false, error = false) {
  const action = link ? `<a class="ht-toast__action" href="#" data-action="detail" data-meal="sent-0">${copy.view}</a>` : "";
  return `<div class="scr-overlay" role="status" aria-live="polite">
    <div class="ht-toast">${error ? icon.error : icon.check}${message}${action}</div></div>`;
}

export function progress(label) {
  return `<div class="ht-progress" role="progressbar" aria-label="${label}" aria-valuenow="64"
    aria-valuemin="0" aria-valuemax="100"><i style="width:64%"></i></div>`;
}

export const spinner = '<span class="ht-spin" aria-hidden="true"></span>';

export function journalCards(store, day) {
  const items = store.journal[day];
  return items.map((item, index) => {
    const id = `${day}-${items.length - 1 - index}`;
    return mealCard(item, "journal", item.note || copy.noNotes, id);
  }).join("");
}

export function recentMeals(store) {
  const { submitted, queue } = store;
  const pending = queue.map(item => mealCard(item, "queued", copy.automatic));
  const sent = submitted.map((item, index) => {
    const id = `sent-${index}`;
    if (item.comment) return mealCard(item, "reviewed", historyCopy.summary(item.comment), id);
    return mealCard(item, "sent", item.note || copy.noNotes, id);
  });
  if (pending.length || sent.length || newlyConfirmed(store)) return [...pending, ...sent].join("");
  if (store.lunchReviewed) {
    const reviewed = mealDetails.reviewedLunch;
    return mealCard(reviewed, "reviewed", historyCopy.summary(reviewed.comment), "reviewedLunch");
  }
  return mealCard(lunch, "sent", lunch.note, "lunch");
}

export function mealCard(item, status, meta, mealId, missing = false) {
  const chips = {
    journal: [icon.check, journalCopy.saved],
    sending: [spinner, copy.sending], sent: [icon.check, copy.sent], reviewed: [icon.review, copy.reviewed],
    queued: [icon.offline, copy.waiting], neutral: [icon.clock, copy.nextPhoto],
    login: [icon.login, copy.needLogin], failed: [icon.error, copy.notSent],
  };
  const [symbol, text] = chips[status];
  const name = mealName(item.meal);
  const sending = status === "sending";
  const color = { login: "queued", journal: "sent" }[status] ?? status;
  const thumb = missing
    ? `<span class="ht-meal__thumb thumb-off" role="img" aria-label="${historyCopy.missing}">${icon.noPhoto}</span>`
    : `<img class="ht-meal__thumb" src="${photoUrl(item.photo)}" alt="">`;
  const body = `${thumb}
    <div class="ht-meal__body">
      <p class="ht-meal__title">${name} · ${item.dateOnly || item.time}</p>
      ${meta ? `<p class="ht-meal__meta">${escapeText(meta)}</p>` : ""}
      <div class="ht-meal__row">
        <span class="ht-chip ht-chip--${color}">${symbol}${text}</span>
        ${sending ? '<span class="ht-meal__meta">64%</span>' : ""}
      </div>
      ${sending ? progress(copy.sendingMeal(name)) : ""}
    </div>`;
  if (!mealId) return `<div class="ht-meal">${body}</div>`;
  return `<a class="ht-meal" href="#" data-action="detail" data-meal="${mealId}">${body}${icon.chevron}</a>`;
}
