import { createFeed, breakfast, lunch, snack, dinner } from "./fixtures.js";
import { copy, detailCopy, journalCopy, webCopy } from "./copy.js";
import { createJournal, packageRoutes, setPackage } from "./accounts.js";
import { targets } from "./transitions.js";
import { endedPackage } from "./sessions.js";
import { createCoach } from "./checkins.js";

const detailSamples = {
  [targets.photoLoading]: "dinner", [targets.photoReload]: "snack",
  [targets.reviewed]: "reviewedLunch", [targets.unreviewed]: "lunch",
};

// Use the same meal objects on both sides. Only delivered photos get a stable ID.
export function deliver(store, meals) {
  const received = meals.map((meal, index) => ({
    ...meal, client: store.user, id: `app-${store.submitted.length + meals.length - index}`,
  }));
  store.submitted.unshift(...received);
}

export function createStore(route, account = "coaching", packageRoute) {
  const examples = createFeed();
  const state = {
    account, user: account === "fitness" ? journalCopy.user : "Lan Anh", online: true, signedIn: true,
    journal: createJournal(), journalAgreed: false,
    packageRoute: targets.noPackage,
    coach: createCoach(route), rejectCheckin: false,
    sessions: {
      loaded: false,
      ended: endedPackage(), empty: { client: { total: 24, left: 24 }, records: [] },
    },
    permission: "granted", camera: true, quality: "normal", nextPhoto: 0,
    draft: { ...lunch, note: "" }, submitted: [], queue: [], errors: [],
    web: {
      get meals() { return [...state.submitted, ...examples]; },
      current: "lan", client: "", status: "", showFilter: route === targets.filtered,
      // W02 includes this earlier meal outside the eight cards on W01.
      earlier: { ...breakfast, id: "lan-breakfast", client: webCopy.clients[0], reviewed: true, comment: copy.comment },
    },
    reviewError: false, reviews: [],
    detail: detailSamples[route], detailReturn: targets.home, photoLoaded: false,
    unread: new Set(route === "a10-empty" ? [] : ["reviewedLunch", "plan"]),
    offlineInbox: false, lunchReviewed: false,
    provider: "google", loginResult: "success", reminders: false,
    sharing: ![targets.consent, targets.withdrawn, targets.journalConsent].includes(route),
    consentToday: false, reviewAlerts: true, deleteError: false, revokeError: false,
    devices: route === targets.revoked ? ["desktop"] : ["android", "desktop"],
    lastDevice: "android", signedOut: route === targets.deleted,
    version: "current", updateShown: route === targets.recommended, updateReturn: targets.home,
  };
  if (route === targets.filtered) state.web.client = webCopy.clients[0];
  if (account === "nopkg") {
    const start = route === targets.endedSessions ? targets.inactive : targets.noPackage;
    setPackage(state, packageRoute ?? (packageRoutes.includes(route) ? route : start));
  }
  if (account === "fitness") {
    state.unread.clear();
    state.reminders = route !== targets.journalConsent;
    state.detail = "today-1";
    state.detailReturn = targets.journal;
  }
  if (route === targets.reviewSent) {
    Object.assign(state.web.meals[0], { reviewed: true, comment: detailCopy.lunch });
  }
  if (route === targets.noResults) {
    state.web.client = webCopy.clients[2];
    state.web.status = webCopy.waiting;
  }
  if (route === targets.required) state.version = "required";
  if (route === targets.recommended) state.version = "recommended";
  if (route.startsWith("a01-") || state.signedOut) state.signedIn = false;
  if (["a05-note", "a05-sending", "a16-draft-kept", "a16-sign-in"].includes(route)) {
    state.draft = { ...lunch };
  }
  if (route === "a05-too-large") state.draft = { ...dinner };
  if (["a04-explain", "a04-system-dialog"].includes(route)) state.permission = "ask";
  if (route === "a04-denied") state.permission = "denied";
  if (route === "a04-no-camera") state.camera = false;
  if (route.startsWith("a16-") || route === "a06-auth-required") state.signedIn = false;
  if (route.endsWith("-offline") || route === "a06-waiting") state.online = false;
  if (route === targets.saved || route === targets.offlineMeals) state.queue = [lunch];
  if (["a06-waiting", "a06-uploading", "a06-auth-required"].includes(route)) state.queue = [lunch, snack];
  if (route === "a06-failed") state.errors = [dinner, snack];
  if (route === "a17-online") deliver(state, [snack, lunch]);
  if (route === "a05-sent") deliver(state, [lunch]);
  return state;
}
