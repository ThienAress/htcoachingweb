import { consentCopy as text, copy, journalCopy } from "../copy.js";
import { breakfast } from "../fixtures.js";
import { button, mealCard, tabs } from "../ui/common.js";
import { dialog } from "../ui/account.js";
import { icon } from "../ui/icons.js";

function choice(name, title, help, checked) {
  const required = name === "sharing";
  const on = checked ? " is-on" : "";
  return `<label class="ht-consent${on}">
    <input class="ht-sr" name="${name}" type="checkbox" ${checked ? "checked" : ""}>
    <span class="ht-check${on}" aria-hidden="true">${icon.check}</span>
    <span class="purpose">
      <span class="ht-consent__title">${title}</span>
      <span class="scr-small">${help}</span>
      <span><span class="ht-tag${required ? " ht-tag--req" : ""}">${required ? text.required : text.optional}</span></span>
    </span>
  </label>`;
}

export function consent({ key, labels, store }) {
  if (key === "withdrawn") {
    const prompt = dialog({
      id: "a02-s3", sheet: true, title: text.withdrawn, body: text.reason, art: icon.camera,
      actions: button("restore", text.restore) + button("home", copy.defer, "ghost"),
    });
    return `<div class="ht-largetitle"><div><h1>${copy.today}</h1><p>${copy.date}</p></div></div>
      <div class="scr scr-pad">${mealCard(breakfast, "reviewed")}</div>${tabs(labels)}${prompt}`;
  }
  const fitness = key === "fitness";
  const purpose = fitness ? journalCopy : text;
  const agreed = fitness ? store.journalAgreed : key === "agreed";
  return `<div class="scr scr-pad scr-gap consent">
    <img src="./assets/brand/ht-mark-color.svg" alt="" width="56" height="56">
    <h1>${text.title}</h1>
    <p class="scr-text">${text.help}</p>
    ${choice("sharing", purpose.share, purpose.shareHelp, agreed)}
    ${choice("reminders", text.reminders, text.remindersHelp, store.reminders)}
    <a class="ht-link ext" data-action="later" href="#">${text.policy}</a>
  </div>
  <div class="scr-cta">
    <button class="ht-btn ht-btn--primary ht-btn--block" data-action="accept"
      ${agreed ? "" : 'disabled aria-describedby="a02-n1"'}>${text.accept}</button>
    ${agreed ? "" : `<p class="ht-btn-note" id="a02-n1">${text.disabled}</p>`}
    ${button("skip", copy.defer, "ghost")}
  </div>`;
}
