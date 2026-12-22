import { journalCopy } from "./copy.js";
import { breakfast, dinner, lunch, mealDetails, snack } from "./fixtures.js";
import { targets } from "./transitions.js";

export const packageRoutes = [
  targets.noPackage, targets.pending, targets.assigning, targets.inactive, targets.confirmed,
];

export function newlyConfirmed(store) {
  return store.account === "nopkg" && store.packageRoute === targets.confirmed;
}

export function limitedPackage(store) {
  return store.account === "nopkg" && store.packageRoute !== targets.confirmed;
}

export function setPackage(store, route) {
  store.packageRoute = route;
  store.unread = new Set(route === targets.confirmed ? ["plan"] : []);
  store.sharing = route === targets.confirmed;
}

export function homeRoute(store) {
  if (limitedPackage(store)) return store.packageRoute;
  if (store.account === "nopkg" && !store.queue.length && !store.submitted.length) return targets.confirmed;
  if (store.account === "fitness") return targets.journal;
  if (store.account === "hlv" || store.account === "admin") return targets.checkins;
  return targets.home;
}

export function loginRoute(store) {
  if (store.account === "fitness") {
    store.journalAgreed = false;
    return targets.journalConsent;
  }
  if (store.account === "coaching" || store.packageRoute === targets.confirmed) return targets.consent;
  return homeRoute(store);
}

export function createJournal() {
  return {
    today: [lunch, { ...breakfast, note: journalCopy.oats }],
    yesterday: [
      { ...dinner, date: mealDetails.dinner.date, note: journalCopy.noodles },
      { ...snack, date: mealDetails.snack.date, note: journalCopy.salad },
    ],
    saturday: [{ ...mealDetails.saturday, note: journalCopy.chicken, comment: "" }],
  };
}

export function saveToJournal(store, go, notify) {
  store.journal.today.unshift({ ...store.draft });
  go(targets.journal);
  notify(journalCopy.done);
}
