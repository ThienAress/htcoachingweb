import { copy, detailCopy, historyCopy, mealName, meals, reviewCopy, shell, webCopy as text } from "../copy.js";
import { photoUrl } from "../fixtures.js";
import { targets } from "../transitions.js";
import { escapeText, spinner } from "../ui/common.js";
import { icon } from "../ui/icons.js";
import { bindPicker } from "../shell/viewer.js";

function filtered(web) {
  return web.meals.filter(item => {
    const status = item.reviewed ? copy.reviewed : text.waiting;
    return (!web.client || web.client === item.client) && (!web.status || web.status === status);
  });
}

export function feedRoute(web) {
  if (!web.client && !web.status) return targets.feed;
  return filtered(web).length ? targets.filtered : targets.noResults;
}

function picker(key, label, value, options, open = false) {
  const id = `w01-${key}`;
  const items = options.map(option => {
    const selected = value === option;
    return `<li role="option" tabindex="-1" aria-selected="${selected}">
      ${option}${selected ? icon.check : ""}</li>`;
  });
  const display = key === "client" && value === text.everyone ? `${value} (${items.length - 1})` : value;
  return `<div class="web-select" data-filter="${key}">
    <span id="${id}">${label}</span>
    <button aria-haspopup="listbox" aria-expanded="${open}" aria-controls="${id}-list"
      aria-labelledby="${id} ${id}-value"><span id="${id}-value">${display}</span>${icon.chevron}</button>
    <ul class="lb" id="${id}-list" role="listbox" aria-labelledby="${id}" ${open ? "" : "hidden"}>
      ${items.join("")}</ul>
  </div>`;
}

function filters(web) {
  const clients = [text.everyone, ...text.clients];
  for (const item of web.meals) {
    if (!clients.includes(item.client)) clients.push(item.client);
  }
  return `<div class="web-tools">
    ${picker("client", text.client, web.client || text.everyone, clients, web.showFilter)}
    <div class="web-select"><span id="w01-period">${text.period}</span>
      <button disabled aria-labelledby="w01-period w01-week"><span id="w01-week">${text.week}</span>${icon.chevron}</button>
    </div>
    ${picker("status", shell.state, web.status || text.all, [text.all, text.waiting, copy.reviewed])}
  </div>`;
}

export function bindFilters(root, web, go) {
  for (const picker of root.querySelectorAll("[data-filter]")) {
    bindPicker(picker);
    const key = picker.dataset.filter;
    const list = picker.querySelector("ul");
    list.onclick = event => {
      const option = event.target.closest("li");
      if (!option) return;
      web[key] = option === list.firstElementChild ? "" : option.textContent.trim();
      go(feedRoute(web));
      root.querySelector(`[data-filter="${key}"] button`).focus();
    };
  }
  web.showFilter = false;
}

function card(item, compact, placeholder = "", canOpen = true) {
  const fresh = !item.reviewed;
  const mark = fresh ? `<span class="ht-sr">${text.fresh} </span>` : "";
  const chip = fresh
    ? `<span class="ht-chip ht-chip--neutral">${text.waiting}</span>`
    : `<span class="ht-chip ht-chip--reviewed">${copy.reviewed}</span>`;
  const shortName = meals[item.meal] + (item.yesterday ? " " + copy.yesterday.toLowerCase() : "");
  const review = !compact && item.comment
    ? `<p class="feed-card__note">${reviewCopy.you}: ${escapeText(item.comment)}</p>` : "";
  const body = `${placeholder || `<img src="${photoUrl(item.photo)}" alt="">`}
    <div class="feed-card__body">
      <div class="feed-card__who"><span>${mark}${item.client}</span>${compact ? "" : chip}</div>
      <p class="feed-card__meta">${compact ? shortName : mealName(item.meal)} · ${item.time}</p>
      ${compact ? "" : `<p class="feed-card__note">${escapeText(item.note || copy.noNotes)}</p>`}${review}
    </div>`;
  if (!canOpen) return `<div class="feed-card">${body}</div>`;
  return `<a class="feed-card${fresh ? " is-new" : ""}" href="#${targets.compose}" data-review="${item.id}">${body}</a>`;
}

function day(items, yesterday) {
  const group = items.filter(item => Boolean(item.yesterday) === yesterday);
  if (!group.length) return "";
  const id = yesterday ? "w01-d2" : "w01-d1";
  const label = yesterday ? copy.yesterday + " · " + historyCopy.sundayDate : copy.today + " · " + copy.date;
  const summary = text.summary(group.filter(item => !item.reviewed).length);
  return `<section class="feed-sec" aria-labelledby="${id}">
    <div class="day"><h2 id="${id}">${label}</h2><span class="web-sub">${copy.count(group.length)} · ${summary}</span></div>
    <div class="feed">${group.map(item => card(item, false)).join("")}</div>
  </section>`;
}

function loading() {
  return `<div class="web-panel" aria-busy="true">
    <div class="web-tools" aria-hidden="true"><div class="ht-skel"></div><div class="ht-skel"></div></div>
    <div class="feed" aria-hidden="true">${[60, 55, 50].map(width => `<div class="skel-card">
      <div class="ht-skel"></div><div class="ht-skel ht-skel--title" style="width:${width}%"></div>
      <div class="ht-skel ht-skel--line" style="width:${width + 20}%"></div></div>`).join("")}
    </div><span class="ht-sr">${text.loading}</span></div>`;
}

function message(type, art, title, body, action) {
  return `<div class="web-panel"><div class="ht-empty" ${type === "danger" ? 'role="alert"' : ""}>
    <div class="ht-empty__art ht-empty__art--${type}">${art}</div>
    <h2 class="ht-empty__title">${title}</h2><p class="ht-empty__text">${body}</p>
    ${action ? `<button class="ht-btn ht-btn--sm ht-btn--${type === "danger" ? "primary" : "secondary"}"
      data-all>${action}</button>` : ""}
  </div></div>`;
}

function expired(meals) {
  const find = id => meals.find(item => item.id === id);
  const reload = `<div class="feed-ph" role="status">${spinner}${detailCopy.reload}</div>`;
  const error = `<div class="feed-ph">${icon.photoOff}${text.photoError}
    <button class="ht-btn ht-btn--secondary ht-btn--sm" data-all>${copy.retry}</button></div>`;
  return `<div class="web-panel"><div class="feed">
    ${card({ ...find("huy"), photo: 0 }, true)}${card(find("vy"), true, reload)}${card(find("bao"), true, error, false)}
  </div></div>`;
}

export function feed(key, web) {
  if (key === "loading") return loading();
  if (key === "empty") return message("neutral", icon.meals, historyCopy.first, text.empty);
  if (key === "error") return message("danger", icon.warning, text.error, text.retryHelp, copy.retry);
  if (key === "photo-expired") return expired(web.meals);
  const header = `<div class="web-head">
    <div><h1 class="web-h1">${text.title}</h1><p class="web-sub">${text.help}</p></div>
    ${filters(web)}</div>`;
  const items = filtered(web);
  if (!items.length) {
    const waiting = web.status === text.waiting;
    const help = waiting && web.client ? text.noNew(web.client) : text.noMatch;
    return header + message("success", icon.complete, waiting ? text.noneWaiting : text.noneReviewed, help, text.clear);
  }
  if (web.client) return header + `<div class="feed">${items.map(item => card(item, true)).join("")}</div>`;
  return header + day(items, false) + day(items, true);
}
