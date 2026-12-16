import { copy, android, journalCopy, mealName } from "../copy.js";
import { photoUrl } from "../fixtures.js";
import { appbar, button } from "../ui/common.js";
import { icon } from "../ui/icons.js";

function permissionDialog(isAndroid, fitness) {
  const prompt = isAndroid
    ? `<div class="adlg" role="alertdialog" aria-modal="true" aria-labelledby="va-sys">
        ${icon.camera}
        <p id="va-sys">${copy.allow} <b>${copy.brand}</b> ${android.ask}</p>
        <div><button data-action="allow">${android.allow}</button>
          <button data-action="once">${android.once}</button>
          <button data-action="deny">${copy.decline}</button></div>
      </div>`
    : `<div class="sys-dialog" role="alertdialog" aria-modal="true" aria-labelledby="a04-sys">
        <p id="a04-sys">${copy.iosAsk}<small>${fitness ? journalCopy.purpose : copy.purpose}</small></p>
        <div><button data-action="deny">${copy.decline}</button>
          <button data-action="allow">${copy.allow}</button></div>
      </div>`;
  return `<div class="ht-appbar" inert>${isAndroid ? icon.close : ""}</div>
    <div class="scr scr-center" inert><div class="ht-empty">
      <div class="ht-empty__art">${icon.camera}</div>
      <h1 class="ht-empty__title">${copy.chooseCamera}</h1>
      ${isAndroid ? `<p class="ht-empty__text">${fitness ? journalCopy.purpose : android.purpose}</p>` : ""}
    </div></div><div class="ht-scrim">${prompt}</div>`;
}

function camera(photo) {
  return `<div class="cam">
    <div class="cam-view"><img src="${photoUrl(photo)}" alt=""></div>
    <div class="cam-top">
      <button class="cam-btn" data-action="home" aria-label="${copy.closeCamera}">${icon.close}</button>
      <span>${mealName(1)}</span>
      <button class="cam-btn" data-action="flash" aria-pressed="false" aria-label="${copy.flash}">${icon.flash}</button>
    </div>
    <p class="cam-hint">${copy.hint}</p>
    <div class="cam-bar">
      <button class="cam-thumb" data-action="gallery" aria-label="${copy.gallery}">${icon.gallery}</button>
      <button class="cam-shutter" data-action="shutter" aria-label="${copy.shutter}"><i></i></button>
      <button class="cam-btn" data-action="flip" aria-pressed="false" aria-label="${copy.switchCamera}">${icon.flip}</button>
    </div>
  </div>`;
}

export function capture({ key, isAndroid, store }) {
  if (key === "camera") return camera(store.nextPhoto);
  const fitness = store.account === "fitness";
  if (key === "system-dialog") return permissionDialog(isAndroid, fitness);

  const states = {
    explain: [copy.chooseCamera, fitness ? journalCopy.purpose : copy.why, icon.camera, "",
      `<p class="ht-btn-note">${copy.next}</p>` + button("ask", copy.proceed) + button("gallery", copy.gallery, "ghost")],
    denied: [copy.cameraOff, copy.setup, icon.cameraOff, "ht-empty__art--danger",
      button("settings", copy.settings) + button("gallery", copy.gallery, "secondary")],
    "no-camera": [copy.noCamera, fitness ? journalCopy.fallback : copy.fallback,
      icon.gallery, "ht-empty__art--neutral", button("gallery", copy.choose)],
  };
  const [title, text, symbol, style, actions] = states[key];
  return `${appbar("", isAndroid)}
    <div class="scr scr-center"><div class="ht-empty">
      <div class="ht-empty__art ${style}">${symbol}</div>
      <h1 class="ht-empty__title">${title}</h1>
      <p class="ht-empty__text">${text}</p>
    </div></div><div class="scr-cta">${actions}</div>`;
}
