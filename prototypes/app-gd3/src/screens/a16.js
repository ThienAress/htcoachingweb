import { copy, mealName } from "../copy.js";
import { photoUrl } from "../fixtures.js";
import { button, escapeText } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { segments } from "./a05.js";

export function session(ctx) {
  const draft = ctx.store.draft;
  const name = mealName(draft.meal);
  const photo = photoUrl(draft.photo);
  if (ctx.key === "sign-in") {
    return `<div class="welcome">
      <img class="welcome-logo" src="./assets/brand/htcoaching-wordmark-${ctx.dark ? "light" : "dark"}.svg" alt="${copy.brand}">
      <div class="ht-banner ht-banner--info" role="status">${icon.info}
        <div class="ht-banner__body"><b>${copy.awaiting(name)}</b><span>${copy.resume}</span></div>
      </div>
      <img class="welcome-art" src="${photo}" alt="" style="height:220px">
      <h1 class="welcome-h">${copy.signIn}</h1>
    </div>
    <div class="scr-cta">${button("resume", copy.google, "secondary")}${button("resume", copy.apple, "dark")}</div>`;
  }
  return `<div class="ht-appbar" aria-hidden="true" inert>
      <span class="ht-iconbtn">${icon.close}</span><span class="ht-appbar__title">${copy.review}</span>
      <span class="ht-appbar__spacer"></span>
    </div>
    <div class="scr scr-pad scr-gap" aria-hidden="true" inert>
      <div class="shot shot--43"><img class="ht-photo" src="${photo}" alt=""></div>
      ${segments(ctx, true)}<div class="ht-input ht-textarea">${escapeText(draft.note)}</div>
    </div>
    <div class="ht-scrim ht-scrim--sheet">
      <div class="ht-sheet" role="dialog" aria-modal="true" aria-labelledby="a16-s1" aria-describedby="a16-s1b">
        <div class="ht-sheet__grab"></div>
        <div class="ht-dialog__icon">${icon.lock}</div>
        <h2 class="ht-dialog__title" id="a16-s1">${copy.expired}</h2>
        <p class="ht-dialog__body" id="a16-s1b">${copy.draft(name)}</p>
        <div class="ht-dialog__actions">
          ${button("login", copy.signIn)}${button("defer", copy.defer, "ghost")}
        </div>
      </div>
    </div>`;
}
