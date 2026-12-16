import { copy, detailCopy, historyCopy, mealName, meals, noticeCopy, reviewCopy as text, shell, webCopy } from "../copy.js";
import { photoUrl } from "../fixtures.js";
import { targets } from "../transitions.js";
import { escapeText, spinner } from "../ui/common.js";
import { icon } from "../ui/icons.js";

const limit = 500;
const plus = '<svg class="ht-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
const submittedAt = detailCopy.reviewedAt(copy.today, noticeCopy.time);

function selected(web) {
  if (web.current === web.earlier.id) return web.earlier;
  return web.meals.find(item => item.id === web.current);
}

function header(item, previous, next) {
  const date = item.yesterday ? historyCopy.sundayDate : copy.date;
  const button = "ht-btn ht-btn--secondary ht-btn--sm";
  return `<a class="ht-link back" href="#${targets.feed}" data-feed>${icon.back}${webCopy.title}</a>
    <div class="web-head">
      <div><h1 class="web-h1">${item.client} · ${mealName(item.meal)}</h1>
        <p class="web-sub">${date} · ${item.time} · ${text.plan(item.id.startsWith("app-") ? 7 : 8)}</p></div>
      <div class="nav-btns">
        <button class="${button}" ${previous ? `data-review="${previous.id}"` : "disabled"}>${icon.back}${text.previous}</button>
        <button class="${button}" ${next ? `data-review="${next.id}"` : "disabled"}>${text.next}${icon.chevron}</button>
      </div>
    </div>`;
}

function photo(item, expired) {
  const image = expired
    ? `<div class="ph-photo" role="status">${spinner}${detailCopy.reload}</div>`
    : `<img class="ht-photo" src="${photoUrl(item.photo)}" alt="${text.photo(item)}">`;
  return `<div class="w2-photo">${image}
    <div class="web-panel"><div class="kv"><b>${text.note}</b>${escapeText(item.note || copy.noNotes)}</div></div>
  </div>`;
}

function comment(item) {
  return `<div class="cmt">
    <div class="cmt-head"><span class="ht-avatar" aria-hidden="true">${copy.avatar}</span>
      <div><p class="cmt-name">${text.you}</p><p class="cmt-time">${item.reviewedAt}</p></div>
    </div>
    <p class="cmt-text">${escapeText(item.comment)}</p>
  </div>`;
}

function sent(item, next) {
  const customer = item.id.startsWith("app-")
    ? `<a class="ht-link" href="#${targets.lock}" data-customer>${shell.customer}${icon.external}</a>` : "";
  const link = next ? `<a class="ht-link next" href="#${targets.compose}" data-review="${next.id}">
    ${text.next}: ${next.client}, ${meals[next.meal].toLowerCase()} ${next.time}${icon.chevron}</a>` : "";
  return `<div class="ht-banner ht-banner--online" role="status">${icon.complete}
      <div class="ht-banner__body"><b>${text.sent(item.client)}</b><span>${text.delivered}</span></div>
    </div>
    ${comment(item)}${link}${customer}`;
}

function shortcuts(disabled) {
  const buttons = text.phrases.map(phrase =>
    `<button class="ht-chip ht-chip--select" ${disabled}>${plus}${phrase}</button>`);
  return `<div class="quick" role="group" aria-label="${text.quick}">${buttons.join("")}</div>`;
}

function editor(item, key) {
  if (item.reviewed) return comment(item);
  const draft = item.draft ?? "";
  const busy = key === "sending";
  const error = key === "error";
  const disabled = busy ? "disabled" : "";
  const suggestions = error
    ? `<div class="ht-banner ht-banner--error" role="alert">${icon.error}
      <div class="ht-banner__body"><b>${text.error}</b><span>${text.retryHelp}</span></div></div>`
    : shortcuts(disabled);
  const banner = error || busy ? "" : `<div class="ht-banner ht-banner--info">${icon.info}
    <div class="ht-banner__body"><span>${text.privacy}</span></div></div>`;
  const action = error ? icon.retry + text.retry : icon.send + text.send;
  return `${suggestions}
    <div class="ht-field">
      <label class="ht-field__label" for="w02-t">${text.label}</label>
      <textarea class="ht-input ht-textarea" id="w02-t" maxlength="${limit}" aria-describedby="review-help" ${disabled}>
${escapeText(draft)}</textarea>
      <p class="ht-field__help" id="review-help" ${busy ? "hidden" : ""}>
        <span>${error || busy ? "" : text.help}</span><span data-counter>${draft.length}/${limit}</span>
      </p>
    </div>
    ${banner}
    <div class="send-row">
      <button class="ht-btn ht-btn--primary" ${busy ? 'disabled aria-busy="true" aria-disabled="true"' : ""}>
        ${busy ? spinner + copy.sending + "…" : action}</button>
    </div>`;
}

function otherMeals(web, current) {
  const others = [...web.meals, web.earlier].filter(item =>
    item.client === current.client && !item.yesterday && item !== current);
  if (!others.length) return "";
  const rows = others.map(item => `<a class="ht-meal" href="#${targets.compose}" data-review="${item.id}">
    <img class="ht-meal__thumb" src="${photoUrl(item.photo)}" alt="">
    <div class="ht-meal__body"><p class="ht-meal__title">${mealName(item.meal)} · ${item.time}</p>
      ${item.comment ? `<p class="ht-meal__meta">${text.you}: ${escapeText(item.comment)}</p>` : ""}
      <div class="ht-meal__row"><span class="ht-chip ht-chip--${item.reviewed ? "reviewed" : "neutral"}">
        ${item.reviewed ? copy.reviewed : webCopy.waiting}</span></div>
    </div>${icon.chevron}</a>`);
  return `<section class="web-panel" aria-labelledby="w02-o">
    <h2 class="title-md" id="w02-o">${text.others(current.client)}</h2>${rows.join("")}</section>`;
}

export function review(key, web) {
  const item = selected(web);
  const list = web.meals;
  const index = list.indexOf(item);
  const previous = index < 0 ? list[0] : list[index - 1];
  const following = list.slice(index + 1).concat(list.slice(0, index));
  const next = following.find(meal => !meal.reviewed);
  return `${header(item, previous, next)}
    <div class="w2">
      ${photo(item, key === "photo-expired")}
      <div class="w2-side">
        <section class="web-panel" aria-labelledby="w02-h">
          <h2 class="title-md" id="w02-h">${text.title}</h2>
          ${key === "sent" ? sent(item, next) : editor(item, key)}
        </section>
        ${otherMeals(web, item)}
      </div>
    </div>`;
}

export function bindReview(screen, web, go) {
  const input = screen.querySelector("#w02-t");
  if (!input || input.disabled) return;
  const item = selected(web);
  const send = screen.querySelector(".send-row button");
  const counter = screen.querySelector("[data-counter]");
  const buttons = screen.querySelectorAll(".quick button");

  function append(button) {
    const separator = /\S$/.test(input.value) ? " " : "";
    return input.value + separator + button.textContent;
  }

  function update() {
    item.draft = input.value;
    counter.textContent = `${item.draft.length}/${limit}`;
    send.disabled = !item.draft.trim();
    for (const button of buttons) button.disabled = append(button).length > limit;
  }

  input.oninput = update;
  for (const button of buttons) {
    button.onclick = () => {
      input.value = append(button);
      update();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    };
  }
  send.onclick = () => go(targets.reviewSending);
  update();
}

export function scheduleReview(page, store, go, announce) {
  const item = selected(store.web);
  announce(copy.sending);
  return setTimeout(() => {
    if (store.reviewError) {
      announce(text.error);
      return go(targets.reviewError, page.flags, "auto");
    }
    item.reviewed = true;
    item.comment = item.draft.trim();
    item.reviewedAt = submittedAt;
    if (item.id.startsWith("app-")) {
      store.reviews = [item, ...store.reviews.filter(review => review.id !== item.id)];
      store.unread.add(item.id);
    }
    announce(text.sent(item.client));
    go(targets.reviewSent, page.flags, "auto");
  }, 1500);
}
