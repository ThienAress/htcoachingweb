import { coachCopy as text } from "../coach-copy.js";
import { copy } from "../copy.js";
import { checkinToday } from "../checkins.js";
import { escapeText, tabs } from "../ui/common.js";
import { icon } from "../ui/icons.js";

function searchField(query) {
  const value = escapeText(query).replaceAll('"', "&quot;");
  return `<div class="hc-search" role="search">${icon.search}
    <label class="ht-sr" for="hc-query">${text.search}</label>
    <input type="text" id="hc-query" placeholder="${text.search}"
      value="${value}" autocomplete="off">
    <button class="ht-iconbtn" aria-label="${text.clear}" data-action="hc-clear"
      ${query ? "" : "hidden"}>${icon.close}</button>
  </div>`;
}

export const queuedChip = `<span class="ht-chip ht-chip--queued">${icon.offline}${copy.waiting}</span>`;

function row(coach, client) {
  const { id, name, time, total, left, confirmed } = client;
  const pending = coach.pending.some(item => item.client === client && !item.editing);
  const available = confirmed && left > 0;
  const title = time || text.plan(total);
  const reason = confirmed ? text.ended : text.unconfirmed;
  const subtitle = available ? `${title} · ${text.remaining(left)}` : reason;
  const info = `<span class="ht-avatar" aria-hidden="true">${id}</span>
    <span class="hc-row__body"><span class="hc-row__name">${name}</span>
      <span class="hc-row__sub">${subtitle}</span></span>`;
  if (!available) return `<div class="hc-row hc-row--off">${info}</div>`;
  const action = `data-action="hc-start" data-client="${id}"`;
  if (pending) {
    return `<div class="hc-row">${info}${queuedChip}</div>`;
  }
  if (checkinToday(coach, client)) {
    return `<button class="hc-row" ${action}>${info}
      <span class="ht-chip ht-chip--sent">${icon.check}${text.checked}</span></button>`;
  }
  return `<div class="hc-row">${info}<button class="ht-btn ht-btn--primary ht-btn--sm hc-go"
    ${action} aria-label="${text.title(name)}">${text.checkin}</button></div>`;
}

function group(coach, title, clients) {
  if (!clients.length) return "";
  const count = title === text.others ? "" : `<span class="scr-small">${text.customersCount(clients.length)}</span>`;
  return `<div class="sec-head"><h2 class="sec-title">${title}</h2>${count}</div>
    <div class="hc-list">${clients.map(client => row(coach, client)).join("")}</div>`;
}

function normalize(name) {
  return name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d").trim();
}

export function results(coach) {
  const query = normalize(coach.search);
  if (query) {
    const matches = coach.customers.filter(client => normalize(client.name).includes(query));
    return group(coach, text.results, matches) || `<p class="scr-small">${text.noMatch}</p>`;
  }
  const active = coach.customers.filter(client => client.confirmed && client.left);
  return group(coach, text.today, active.filter(client => client.time)) +
    group(coach, text.others, active.filter(client => !client.time));
}

function empty() {
  return `<div class="scr scr-center"><div class="ht-empty">
    <div class="ht-empty__art ht-empty__art--neutral">${icon.person}</div>
    <h2 class="ht-empty__title">${text.empty}</h2>
    <p class="ht-empty__text">${text.emptyHelp}</p>
  </div></div>`;
}

export function checkinList({ key, store, labels }, overlay = "", sheet = false) {
  const { coach, online, account } = store;
  const owner = account === "admin" ? text.admin : text.coach;
  const subtitle = online ? `${copy.date} · ${owner}` : text.updated;
  const top = online ? searchField(coach.search) :
    `<div class="ht-banner ht-banner--info">${icon.info}<div class="ht-banner__body">${text.offline}</div></div>`;
  const list = `<div class="scr scr-pad hc-body">${top}
    <div class="hc-results" aria-live="polite">${results(coach)}</div>
  </div>`;
  return `<div class="ht-largetitle"><div><h1>${text.checkin}</h1><p>${subtitle}</p></div></div>
    ${key === "empty" ? empty() : list}${overlay}${sheet ? "" : tabs(labels)}`;
}
