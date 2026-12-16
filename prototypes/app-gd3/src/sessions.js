import { targets } from "./transitions.js";
import { coachCopy } from "./coach-copy.js";
import { copy } from "./copy.js";
import { sessionCopy as text } from "./sessions-copy.js";

export const today = "15/12/2026";

export function coachingSessions({ coach }) {
  const client = coach.customers.find(customer => customer.id === "LA");
  return { client, records: coach.records.filter(record => record.client === client) };
}

export function sessionRoute(store) {
  if (store.account === "coaching") return targets.sessions;
  if (store.account !== "nopkg") return;
  if (store.packageRoute === targets.inactive) return targets.endedSessions;
  if ([targets.assigning, targets.confirmed].includes(store.packageRoute)) return targets.emptySessions;
}

export function openSessions(page, store, go) {
  const destination = sessionRoute(store);
  if (!destination) return;
  store.sessions.from = page.base;
  const route = store.sessions.loaded ? destination : targets.loadingSessions;
  go(store.online ? route : targets.offlineSessions);
}

export function restoreSessions(route, sessions) {
  sessions.from = history.state.sessionsFrom ?? sessions.from;
  if (sessions.from) history.replaceState({ ...history.state, sessionsFrom: sessions.from }, "");
  if (![targets.loadingSessions, targets.sessionError].includes(route)) sessions.loaded = true;
}

export function loadSessions(page, store, go, announce) {
  announce(text.loading);
  return setTimeout(() => go(sessionRoute(store), page.flags, "auto"), 800);
}

export function sessionNetwork(page, store, go, redraw) {
  if ([targets.endedSessions, targets.emptySessions].includes(page.base)) return redraw();
  const route = store.online ? sessionRoute(store) : targets.offlineSessions;
  go(route, page.flags, "replace");
}

export function sessionDate(date, heading = false) {
  const day = date.slice(0, 5);
  const weekday = text.weekdays[day];
  if (heading) return `${date === today ? copy.today : weekday} · ${day}`;
  return `${weekday}, ${day}`;
}

export function muscles(record) {
  return record.groups.map(index => coachCopy.groups[index]).join(", ");
}

function olderSessions(days, time) {
  return days.map((day, index) => [day, time, [index % 6]]);
}

// Each receipt records the balance just after that session, newest first.
function receipts(client, entries) {
  return entries.map(([day, time, groups, note = ""], index) => ({
    client, date: day + "/2026", time, groups, note, left: client.left + index,
  }));
}

export function lanSessions(client) {
  return receipts(client, [
    ["15/12", "07:05", [0, 4]],
    ["13/12", "07:10", [1], text.pulldown],
    ["11/12", "06:58", [2]],
    ["09/12", "07:02", [3, 5]],
    ["06/12", "07:15", [6]],
    ...olderSessions([
      "04/12", "02/12", "29/11", "27/11", "25/11", "22/11",
      "20/11", "18/11", "15/11", "13/11", "11/11", "08/11",
    ], "07:00"),
  ]);
}

export function endedPackage() {
  const client = { total: 12, left: 0 };
  const records = receipts(client, [
    ["29/11", "18:20", [2, 5]],
    ["26/11", "18:05", [1]],
    ["24/11", "18:12", [0], text.pushUp],
    ...olderSessions(["21/11", "19/11", "17/11", "14/11", "12/11", "10/11", "07/11", "05/11", "03/11"], "18:10"),
  ]);
  return { client, records };
}
