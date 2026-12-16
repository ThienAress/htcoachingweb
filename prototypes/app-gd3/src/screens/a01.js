import { copy, welcomeCopy as text } from "../copy.js";
import { lunch, photoUrl } from "../fixtures.js";
import { targets } from "../transitions.js";
import { loginRoute } from "../accounts.js";
import { appbar, button, spinner } from "../ui/common.js";
import { icon } from "../ui/icons.js";

function signInButton(provider, key, selected) {
  const busy = key === "signing-in";
  const loading = busy && provider === selected;
  const style = provider === "google" ? "secondary" : "dark";
  const attrs = loading ? 'aria-busy="true" aria-disabled="true"' : busy ? "disabled" : "";
  return `<button class="ht-btn ht-btn--${style} ht-btn--block" data-action="${provider}" ${attrs}>
    ${loading ? spinner + text.busy : copy[provider]}</button>`;
}

function feedback(key) {
  if (key === "network-error") {
    return `<div class="ht-banner ht-banner--error" role="alert">${icon.error}
      <div class="ht-banner__body"><b>${text.error}</b><span>${text.retry}</span></div></div>`;
  }
  if (key === "cancelled") {
    return `<div class="ht-banner ht-banner--info" role="status">${icon.info}
      <div class="ht-banner__body"><span>${text.cancelled}</span></div></div>`;
  }
  return "";
}

function alternative(staff, android) {
  const header = staff ? '<div class="ht-appbar"></div>' : appbar("", android, true, "welcome");
  const actions = staff
    ? `<a class="ht-btn ht-btn--primary ht-btn--block" data-action="coach" href="#${targets.feed}">${text.open}${icon.external}</a>
       ${button("logout", text.logout, "ghost")}`
    : `${button("google", copy.google)}${button("apple", text.another, "ghost")}<p class="legal">${text.create}</p>`;
  return `${header}<div class="scr scr-center"><div class="ht-empty">
    <div class="ht-empty__art${staff ? "" : " ht-empty__art--neutral"}">${staff ? icon.monitor : icon.search}</div>
    <h2 class="ht-empty__title">${staff ? text.staff : text.unlinked}</h2>
    <p class="ht-empty__text">${staff ? text.web : text.apple}</p>
  </div></div><div class="scr-cta">${actions}</div>`;
}

export function welcome({ key, dark, isAndroid, store }) {
  if (key === "apple-unlinked" || key === "staff-account") return alternative(key === "staff-account", isAndroid);
  const banner = feedback(key);
  return `<div class="welcome" tabindex="0">
    <img class="welcome-logo" src="./assets/brand/htcoaching-wordmark-${dark ? "light" : "dark"}.svg" alt="${copy.brand}">
    <img class="welcome-art" src="${photoUrl(lunch.photo)}" alt="">
    <h1 class="welcome-h">${text.title}</h1>
    ${banner ? "" : `<p class="scr-text">${text.help}</p>`}
  </div>
  <div class="scr-cta">
    ${banner}
    ${signInButton("google", key, store.provider)}
    ${signInButton("apple", key, store.provider)}
    <p class="legal">${text.legal} <a href="#" data-action="later">${text.terms}</a> ${text.and}
      <a href="#" data-action="later">${text.policy}</a>.</p>
  </div>`;
}

export function finishLogin(store) {
  const failures = { cancel: targets.cancelled, network: targets.loginError, staff: targets.staff };
  if (!store.online) return targets.loginError;
  if (store.loginResult === "unlinked" && store.provider === "apple") return targets.unlinked;
  if (failures[store.loginResult]) return failures[store.loginResult];
  store.signedIn = true;
  store.signedOut = false;
  store.sharing = false;
  store.reminders = false;
  return loginRoute(store);
}
