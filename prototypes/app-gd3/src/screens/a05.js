import { android, compactHint, copy, meals } from "../copy.js";
import { photoUrl } from "../fixtures.js";
import { appbar, button, escapeText, progress, spinner } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { today } from "./a03.js";

export function segments({ store, isAndroid, key }, preview = false) {
  const options = meals.map((label, index) => {
    const selected = index === store.draft.meal;
    const range = isAndroid && key === "meal" && index === 3 ? android.snack : copy.ranges[index];
    const text = `${label}<small>${range}</small>`;
    const style = `ht-seg__opt${selected ? " is-on" : ""}`;
    if (preview) return `<span class="${style}">${text}</span>`;
    return `<label class="${style}">
      <input class="ht-sr" type="radio" name="meal" value="${index}" ${selected ? "checked" : ""}>${text}
    </label>`;
  });
  return `<div class="ht-seg">${options.join("")}</div>`;
}

function field(ctx) {
  const { key, large, isAndroid, dark } = ctx;
  const hint = key === "meal" || (dark && key === "note");
  return `<fieldset class="ht-field" ${key === "sending" ? "disabled" : ""}>
    <legend class="ht-field__label">${copy.meal}</legend>${segments(ctx)}
    ${hint ? `<p class="ht-field__help">${isAndroid || large ? compactHint : copy.suggested}</p>` : ""}
  </fieldset>`;
}

function noteField({ key, store, large, isAndroid }) {
  const text = store.draft.note;
  const help = key === "note";
  const sample = isAndroid ? android.placeholder : copy.placeholder;
  return `<div class="ht-field">
    <label class="ht-field__label" for="meal-note">${copy.notes}
      ${large && key === "meal" ? "" : `<span>${copy.optional}</span>`}</label>
    <textarea class="ht-input ht-textarea" id="meal-note" maxlength="200"
      placeholder="${large ? "" : sample}" ${key === "sending" ? "disabled" : ""}
      ${help ? 'aria-describedby="note-help"' : ""}>${escapeText(text)}</textarea>
    ${help ? `<p id="note-help" class="ht-field__help">
      <span>${copy.noteHelp}</span><span data-counter>${text.length}/200</span></p>` : ""}
  </div>`;
}

function shot({ store, key, large }, issue) {
  if (issue === copy.format) return `<div class="ht-photo broken">${icon.broken}${issue[0]}</div>`;
  let alt = copy.photo;
  let action = `<button class="shot-tool" data-action="retake">${icon.retake}${copy.retake}</button>`;
  if (key === "meal" && large) {
    action = "";
  } else if (key === "sending") {
    alt = copy.sendingPhoto;
    action = `<div class="shot-bar" role="status" aria-live="polite">
      <span>${copy.uploading}</span>${progress(copy.progress)}</div>`;
  } else if (issue) {
    alt = copy.chosenPhoto;
    action = `<div class="shot-over">${icon.large}${issue[0]}</div>`;
  }
  return `<div class="shot shot--43">
    <img class="ht-photo" src="${photoUrl(store.draft.photo)}" alt="${alt}">${action}</div>`;
}

function footer(ctx, issue) {
  if (issue) return `<div class="action-pair">
      ${button("retake", copy.retake, "secondary")}${button("gallery", copy.another, "secondary")}
    </div>
    <button class="ht-btn ht-btn--primary ht-btn--block" disabled aria-describedby="photo-error">${copy.send}</button>
    <p class="ht-btn-note" id="photo-error">${issue[3]}</p>`;
  if (ctx.key === "sending") {
    return `<button class="ht-btn ht-btn--primary ht-btn--block" aria-busy="true" aria-disabled="true" disabled>
      ${spinner}${copy.sending}…</button><p class="ht-btn-note">${copy.sendingHelp}</p>`;
  }
  if (!ctx.store.online) {
    return `<p class="ht-btn-note">${copy.offlineHelp}</p>` + button("send", icon.clock + copy.sendLater);
  }
  return button("send", ctx.large && ctx.key === "meal" ? copy.send : icon.send + copy.send);
}

export function review(ctx) {
  if (ctx.key === "sent") return today(ctx);
  const issue = { "too-large": copy.large, "bad-format": copy.format }[ctx.key];
  return `${appbar(copy.review, ctx.isAndroid)}
    <div class="scr scr-pad scr-gap" ${ctx.key === "sending" ? 'tabindex="0"' : ""}>
      ${shot(ctx, issue)}
      ${issue ? `<div class="ht-banner ht-banner--error" role="alert">${icon.error}
        <div class="ht-banner__body"><b>${issue[1]}</b><span>${issue[2]}</span></div></div>` : ""}
      ${field(ctx)}
      ${issue ? "" : noteField(ctx)}
    </div>
    <div class="scr-cta scr-cta--raised">${footer(ctx, issue)}</div>`;
}
