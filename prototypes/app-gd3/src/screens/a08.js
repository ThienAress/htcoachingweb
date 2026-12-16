import { copy, detailCopy as detail, historyCopy, journalCopy, mealName, shell } from "../copy.js";
import { mealDetails, photoUrl } from "../fixtures.js";
import { targets } from "../transitions.js";
import { appbar, escapeText, spinner } from "../ui/common.js";
import { icon } from "../ui/icons.js";

// Record the meal reference, never the user's note, in browser history.
// Submissions are prepended, so count from the end for a stable reference.
export function restoreDetail(store) {
  const { detail, detailReturn } = window.history.state;
  if (detail) {
    store.detail = detail;
    store.detailReturn = detailReturn;
  } else {
    window.history.replaceState({
      ...window.history.state, detail: store.detail, detailReturn: store.detailReturn,
    }, "");
  }
}

function selectedMeal(store) {
  if (store.account === "fitness") {
    const [day, index] = store.detail.split("-");
    return store.journal[day].at(-1 - Number(index));
  }
  if (store.detail.startsWith("app-")) return store.submitted.find(item => item.id === store.detail);
  if (store.detail.startsWith("sent-")) return store.submitted.at(-1 - Number(store.detail.slice(5)));
  return mealDetails[store.detail];
}

export function detailRoute(store) {
  return selectedMeal(store).comment ? targets.reviewed : targets.unreviewed;
}

export function openDetail(store, id, from, go) {
  store.detail = id.startsWith("sent-") ? `sent-${store.submitted.length - 1 - Number(id.slice(5))}` : id;
  store.detailReturn = from === targets.sent ? targets.home : from;
  if (store.account === "fitness") return go(targets.journalDetail);
  const fromHistory = from === targets.meals || from === targets.offlineMeals;
  if (!fromHistory) store.photoLoaded = true;
  go(store.photoLoaded ? detailRoute(store) : targets.photoLoading);
}

export function returnFromMeal(store, go) {
  const from = store.detailReturn;
  if (from === targets.meals && store.account === "nopkg") return go(targets.meals);
  if ([targets.meals, targets.offlineMeals].includes(from)) {
    return go(store.online ? targets.meals : targets.offlineMeals);
  }
  if ([targets.notifications, targets.disconnected].includes(from)) {
    return go(store.online ? targets.notifications : targets.disconnected);
  }
  go(from);
}

function photo({ key, store, large, isAndroid }, item) {
  if (key === "photo-loading") {
    return `<div class="shot" role="status"><div class="ht-skel photo-wait">${spinner}${detail.loading}</div></div>`;
  }
  if (!store.online && store.detail === "snack") {
    return `<div class="ht-skel photo-wait" role="status">${icon.noPhoto}${historyCopy.later}</div>`;
  }
  const url = photoUrl(item.photo);
  if (key === "photo-reload") {
    return `<div class="shot shot--43 reloading">
      <img class="ht-photo" src="${url}" alt="">
      <div class="shot-over" role="status">${spinner}${detail.reload}</div>
    </div>`;
  }
  const alt = detail.photo(mealName(item.meal));
  const showZoom = key !== "reviewed" || (!isAndroid && !large);
  return `<div class="shot shot--43">
    <img class="ht-photo" src="${url}" alt="${alt}">
    ${showZoom ? `<button class="shot-tool" data-action="zoom">${icon.zoom}${detail.zoom}</button>
      <dialog class="photo-view" aria-label="${alt}">
        <button class="ht-iconbtn" aria-label="${shell.close}" autofocus>${icon.close}</button>
        <img src="${url}" alt="${alt}">
      </dialog>` : ""}
  </div>`;
}

export function zoom(button) {
  const dialog = button.nextElementSibling;
  dialog.onclick = () => dialog.close();
  dialog.showModal();
}

function feedback(item) {
  if (!item.comment) {
    return `<section class="ht-card wait-card" aria-labelledby="a08-c3">
      <span class="ht-notif__icon">${icon.clock}</span>
      <div><h2 id="a08-c3">${detail.waiting}</h2><p class="scr-small">${detail.help}</p></div>
    </section>`;
  }
  return `<section class="ht-card cmt" aria-labelledby="a08-comment">
    <h2 class="cmt-label" id="a08-comment">${detail.review}</h2>
    <div class="cmt-head">
      <span class="ht-avatar" aria-hidden="true">${copy.avatar}</span>
      <div><p class="cmt-name">${detail.coach}</p><p class="cmt-time">${item.reviewedAt}</p></div>
    </div>
    <p class="cmt-text">${escapeText(item.comment)}</p>
  </section>`;
}

export function mealDetail(ctx) {
  const item = selectedMeal(ctx.store);
  const fitness = ctx.key === "fitness";
  const chip = item.comment
    ? `<span class="ht-chip ht-chip--reviewed">${icon.review}${copy.reviewed}</span>`
    : `<span class="ht-chip ht-chip--sent">${icon.check}${fitness ? journalCopy.saved : copy.sent}</span>`;
  return `${appbar(mealName(item.meal), ctx.isAndroid, true, "detail-back")}
    <div class="scr scr-pad scr-gap meal-detail" tabindex="0">
      ${photo(ctx, item)}
      <div class="meta-row"><p class="scr-small">${item.time.includes("/") ? item.time : `${item.date || copy.date} · ${item.time}`}</p>${chip}</div>
      ${item.note ? `<div class="kv"><b>${detail.note}</b>${escapeText(item.note)}</div>` : ""}
      ${fitness ? `<p class="scr-small">${journalCopy.private}</p>` : feedback(item)}
    </div>`;
}
