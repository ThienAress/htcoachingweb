import { copy, detailCopy, webCopy as text } from "./copy.js";
import { photoUrl } from "./fixtures.js";
import { targets } from "./transitions.js";
import { icon } from "./ui/icons.js";
import { bindFilters, feed, feedRoute } from "./screens/w01.js";
import { bindReview, review } from "./screens/w02.js";

function symbol(paths) {
  return `<svg class="ht-ic" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
}

const navigation = [
  [text.customers, symbol('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'), text.groups[0]],
  [text.health, symbol('<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>'), text.groups[1]],
  [text.checkin, symbol('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>')],
  [text.title, icon.meals],
  [text.remote, symbol('<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>')],
  [text.schedule, symbol('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>')],
  [text.program, symbol('<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>')],
  [text.exercises, icon.training, text.groups[2]],
  [text.prospects, symbol('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>'), text.groups[3]],
];

function sidebar(count) {
  const links = navigation.map(([label, graphic, heading]) => {
    const group = heading ? `<p class="web-side__group">${heading}</p>` : "";
    if (label !== text.title) return `${group}<a class="web-nav" aria-disabled="true">${graphic}${label}</a>`;
    return `<a class="web-nav is-on" href="#${targets.feed}" data-feed aria-current="page">
      ${graphic}${label}<span class="web-count"><span class="ht-sr">, </span>${count}<span class="ht-sr"> ${text.pending}</span></span>
    </a>`;
  });
  return `<nav class="web-side" aria-label="${text.area}">${links.join("")}</nav>`;
}

function bell(pending, feedPage) {
  const label = feedPage && pending.length ? text.bell : copy.notifications;
  const rows = pending.map(item => `<a class="ht-meal" href="#${targets.compose}" data-review="${item.id}">
    <img class="ht-meal__thumb" src="${photoUrl(item.photo)}" alt="">
    <div class="ht-meal__body"><p class="ht-meal__title">${text.incoming(item.client, item.meal)}</p>
      <p class="ht-meal__meta">${item.time}</p></div>${icon.chevron}</a>`);
  return `<button class="ht-iconbtn" aria-label="${label}" aria-describedby="bell-count" popovertarget="web-inbox">
    ${icon.bell}<span class="web-count" aria-hidden="true">${pending.length}</span>
    <span id="bell-count" class="ht-sr">${pending.length} ${text.pending}</span>
    </button>
    <section id="web-inbox" class="web-panel" popover aria-labelledby="web-inbox-title">
      <h2 id="web-inbox-title" class="title-md">${text.inbox}</h2>
      ${rows.join("") || `<p class="web-sub">${text.noneWaiting}</p>`}
      <a class="ht-btn ht-btn--secondary" href="#${targets.feed}" data-all>${text.viewAll}</a>
    </section>`;
}

export function webScreen(state, flags, { web }) {
  const isFeed = state.route.startsWith("w01-");
  const pending = state.key === "empty" ? [] : web.meals.filter(item => !item.reviewed);
  const logo = flags.includes("dark") ? "light" : "dark";
  return `<div class="web">
    <header class="web-top">
      <img src="./assets/brand/htcoaching-wordmark-${logo}.svg" alt="${copy.brand}">
      <span class="web-sub">${text.workspace}</span><span class="web-top__space"></span>
      ${bell(pending, isFeed)}
      <span class="who"><span class="ht-avatar" aria-hidden="true">${copy.avatar}</span>${detailCopy.coach}</span>
    </header>
    <div class="web-shell">${sidebar(pending.length)}
      <div class="web-main">${isFeed ? feed(state.key, web) : review(state.key, web)}</div>
    </div>
  </div>`;
}

function bindBell(screen) {
  const trigger = screen.querySelector("[popovertarget]");
  const list = screen.querySelector("[popover]");
  list.onbeforetoggle = event => {
    if (event.newState !== "open") return;
    const bounds = trigger.getBoundingClientRect();
    list.style.top = bounds.bottom + 6 + "px";
    list.style.right = Math.max(12, innerWidth - bounds.right - 100) + "px";
  };
  list.ontoggle = event => {
    if (event.newState === "open") list.querySelector("a").focus();
    else trigger.focus({ preventScroll: true });
  };
}

export function openWeb(web, go) {
  web.client = "";
  web.status = "";
  go(targets.feed);
  window.scrollTo(0, 0);
}

// Only store the selection in history. Drafts and comments stay in memory.
export function restoreWeb(web) {
  if (history.state.web) {
    Object.assign(web, history.state.web);
  } else {
    const { current, client, status } = web;
    history.replaceState({ ...history.state, web: { current, client, status } }, "");
  }
}

export function bindWeb(root, { web }, navigate) {
  const screen = root.querySelector(".web");
  function go(route) {
    // A different meal or filter can use the same hash.
    if (location.hash.split("--")[0] === "#" + route) {
      history.pushState({ prototype: history.state.prototype }, "");
    }
    navigate(route);
  }
  bindBell(screen);
  bindFilters(root, web, go);
  bindReview(screen, web, go);
  screen.onclick = event => {
    const link = event.target.closest("[data-review], [data-feed], [data-all], [data-customer]");
    if (!link) return;
    event.preventDefault();
    if (link.hasAttribute("data-all")) return openWeb(web, navigate);
    if (link.hasAttribute("data-customer")) return go(targets.lock);
    if (link.dataset.review) web.current = link.dataset.review;
    go(link.dataset.review ? targets.compose : feedRoute(web));
    window.scrollTo(0, 0);
  };
}
