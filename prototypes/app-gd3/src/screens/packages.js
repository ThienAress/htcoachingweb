import { copy, historyCopy, packageCopy as text } from "../copy.js";
import { mealDetails } from "../fixtures.js";
import { mealCard, tabs, toast } from "../ui/common.js";
import { icon } from "../ui/icons.js";

function start() {
  return `<div class="scr scr-center"><div class="ht-empty">
    <div class="ht-empty__art ht-empty__art--neutral">${icon.training}</div>
    <h2 class="ht-empty__title">${text.start}</h2>
    <p class="ht-empty__text">${text.help}</p>
    <a class="ht-btn ht-btn--secondary" data-action="packages" href="#">${text.view}${icon.external}</a>
  </div></div>`;
}

function progress(key) {
  const current = key === "pending" ? 1 : 2;
  const steps = text.steps.map((name, index) => {
    const done = index < current;
    const active = index === current;
    const style = done ? " step--done" : active ? " step--now" : "";
    const status = active ? "" : `<span class="ht-sr">${done ? text.done : text.next}</span>`;
    return `<li class="step${style}">
      <span class="step__dot" aria-hidden="true">${done ? icon.check : index + 1}</span>
      <span class="step__body">${status}<b>${name}</b>${active ? `<span>${text.waiting}</span>` : ""}</span>
    </li>`;
  });
  return `<div class="scr scr-pad" tabindex="0">
    <section class="ht-card pkg-progress" aria-labelledby="pkg-title">
      <h2 id="pkg-title">${text[key]}</h2>
      <ol class="steps">${steps.join("")}</ol>
    </section>
    <p class="scr-small">${key === "pending" ? text.notify : text.camera}</p>
  </div>`;
}

export function pastMeals() {
  return `<div class="sec-head"><h2 class="sec-title">${text.latest}</h2>
    <span class="scr-small">${text.readOnly}</span></div>` +
    ["novemberLunch", "novemberDinner"].map(id => {
      const item = mealDetails[id];
      return mealCard(item, "reviewed", historyCopy.summary(item.comment), id);
    }).join("");
}

function inactive() {
  return `<div class="scr scr-pad">
    <div class="ht-banner ht-banner--warning">${icon.warning}
      <div class="ht-banner__body">
        <span>${text.inactive}</span>
        <a class="ht-link" href="#" data-action="packages">${text.view}</a>
      </div>
    </div>
    ${pastMeals()}
  </div>`;
}

function confirmed() {
  return `<div class="scr scr-pad" tabindex="0">
    <div class="ht-card highlight">
      <span class="ht-avatar" aria-hidden="true">${copy.avatar}</span>
      <span><b>${text.coach}</b><span>${text.first}</span></span>
    </div>
    <div class="sec-head"><h2 class="sec-title">${copy.todayMeals}</h2>
      <span class="scr-small">${text.empty}</span></div>
    <p class="scr-small">${text.hint}</p>
  </div>${toast(text.confirmed)}`;
}

export function packageToday(key, store, labels) {
  const content = { "no-package": start, pending: progress, assigning: progress, inactive, confirmed };
  return `<div class="ht-largetitle"><div><h1>${copy.today}</h1><p>${copy.date}</p></div></div>
    ${content[key](key)}${tabs(labels, 0, store.unread.size > 0)}`;
}
