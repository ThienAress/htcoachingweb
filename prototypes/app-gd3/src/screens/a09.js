import { coachCopy } from "../coach-copy.js";
import { copy, profileCopy } from "../copy.js";
import { sessionCopy as text } from "../sessions-copy.js";
import { coachingSessions, muscles, sessionRoute } from "../sessions.js";
import { targets } from "../transitions.js";
import { appbar, escapeText } from "../ui/common.js";
import { icon } from "../ui/icons.js";

function loading() {
  return `<div class="scr scr-pad" aria-busy="true">
    <span class="ht-sr">${text.loading}</span>
    <div class="ht-skel ht-skel--title" style="width:45%"></div>
    <div class="ht-skel" style="height:172px;border-radius:16px"></div>
    <div class="ht-skel ht-skel--title" style="width:50%;margin-top:8px"></div>
    <div class="ht-skel" style="height:320px;border-radius:16px"></div>
  </div>`;
}

function error() {
  return `<div class="scr scr-center sessions-error">
    <div class="ht-empty" role="alert">
      <div class="ht-empty__art ht-empty__art--danger">${icon.warning}</div>
      <h2 class="ht-empty__title">${text.error}</h2>
      <p class="ht-empty__text">${text.errorHelp}</p>
      <button class="ht-btn ht-btn--primary" data-action="sessions-retry">${icon.retry}${copy.retry}</button>
    </div>
  </div>`;
}

function packageCard({ total, left }) {
  const progress = Math.round(left / total * 100);
  return `<div class="sec-head"><h2 class="sec-title">${text.packageTitle}</h2></div>
    <div class="ht-card session-package">
      <div class="session-package__head">
        <span class="session-package__name">${text.packageName}</span>
        <span class="ht-tag${left ? " ht-tag--active" : ""}">${left ? text.active : text.ended}</span>
      </div>
      <div class="ht-counter">
        <div class="ht-counter__top">
          <span class="ht-counter__num">${left}</span><span class="ht-counter__unit">${text.unit}</span>
        </div>
        <div class="ht-bar" role="img" aria-label="${text.progress(left, total)}"><i style="width:${progress}%"></i></div>
      </div>
      <p class="session-package__meta">${text.total(total)}</p>
    </div>`;
}

function receipt(record) {
  const { date, time, note, left } = record;
  return `<div class="ht-row session-row" role="listitem">
    <span class="ht-row__text">${muscles(record)}
      <span class="ht-row__sub">${date} · ${time}</span>
      ${note ? `<span class="ht-row__sub">${text.note(escapeText(note))}</span>` : ""}
    </span>
    <span class="session-balance">${text.remaining(left)}</span>
  </div>`;
}

function historyList(records) {
  const count = records.length ? `<span class="scr-small">${coachCopy.count(records.length)}</span>` : "";
  const heading = `<div class="sec-head"><h2 class="sec-title">${text.history}</h2>${count}</div>`;
  if (!records.length) return heading + `<div class="ht-empty">
    <div class="ht-empty__art ht-empty__art--neutral" aria-hidden="true">${icon.calendar}</div>
    <h2 class="ht-empty__title">${text.empty}</h2>
    <p class="ht-empty__text">${text.emptyHelp}</p>
  </div>`;
  return heading + `<div class="ht-list" role="list">${records.map(receipt).join("")}</div>`;
}

function packageData(key, store) {
  const route = key === "offline" ? sessionRoute(store) : `a09-${key}`;
  if (route === targets.endedSessions) return store.sessions.ended;
  if (route === targets.emptySessions) return store.sessions.empty;
  return coachingSessions(store);
}

export function sessions({ key, store, isAndroid }) {
  const header = appbar(profileCopy.sessions, isAndroid, true, "sessions-back");
  if (key === "loading") return header + loading();
  if (key === "error") return header + error();
  const { client, records } = packageData(key, store);
  const ended = `<div class="ht-banner ht-banner--info">${icon.info}
    <div class="ht-banner__body"><span>${text.inactive}</span></div>
  </div>`;
  return `${header}<div class="scr scr-pad" tabindex="0" role="region" aria-label="${profileCopy.sessions}">
    ${key === "offline" ? `<p class="scr-small session-updated">${copy.updated}</p>` : ""}
    ${client.left ? "" : ended}
    ${packageCard(client)}
    ${historyList(records)}
  </div>`;
}
