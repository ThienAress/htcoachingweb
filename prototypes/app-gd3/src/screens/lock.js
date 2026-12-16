import { copy, noticeCopy } from "../copy.js";
import { icon } from "../ui/icons.js";

export function lockScreen() {
  return `<div class="lock-screen">
    ${icon.lock}
    <p>${copy.date}</p>
    <time>${noticeCopy.time}</time>
    <button class="lock-notice" data-action="notice" data-meal="reviewedLunch">
      <img src="./assets/brand/ht-mark-color.svg" alt="">
      <span><b>${copy.brand}</b>${noticeCopy.push}</span>
    </button>
  </div>`;
}
