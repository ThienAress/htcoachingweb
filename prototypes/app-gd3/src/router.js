export const variants = ["dark", "android", "tx2", "panel"];

export function readRoute(catalog) {
  const [key, ...flags] = location.hash.slice(1).split("--");
  const base = key || "overview";
  const screen = catalog.screens.find(item => item.states.some(s => s.route === base));
  const state = screen?.states.find(s => s.route === base);
  if ((!state && base !== "overview") || flags.some(flag => !variants.includes(flag))) {
    return { base: "overview", flags: [], unknown: true };
  }
  return { base, screen, state, flags: [...new Set(flags)] };
}

export function address(base, flags) {
  return "#" + [base, ...flags].join("--");
}

export function toggle(flags, flag) {
  return flags.includes(flag) ? flags.filter(value => value !== flag) : [...flags, flag];
}

const screenId = route => route.split("-")[0];

// Keep route names only. An arrow may cross variants of its own screen,
// but cannot skip an unrelated screen to find a matching destination.
function distance(trail, current, target) {
  const source = screenId(current);
  const destination = screenId(target);
  for (let index = trail.length - 1; index >= 0; index--) {
    const entry = trail[index];
    if (entry === target) return trail.length - index;
    if (screenId(entry) === source) continue;
    if (screenId(entry) === destination) return trail.length - index;
    // The offline inbox is an A17 state, but belongs to the same inbox tab.
    if ([entry, target].every(route => ["a10-data", "a17-offline"].includes(route))) return trail.length - index;
    break;
  }
  return 0;
}

// After reload the fixtures are fresh. Restore navigation and panel choices
// without carrying over IDs of meals, forms or receipts from another store.
function navigationContext(state) {
  if (!state?.prototype) return null;
  const { trail, detailReturn, sessionsFrom, account, packageRoute } = state;
  return { trail, detailReturn, sessionsFrom, account, packageRoute };
}

export function rememberAccount({ account, packageRoute }) {
  history.replaceState({ ...history.state, account, packageRoute: account === "nopkg" ? packageRoute : undefined }, "");
}

export function router(catalog, onRoute, redirect) {
  let replacement;
  let returning;
  let flow = performance.timeOrigin;
  const current = () => readRoute(catalog);

  function visit(direct, reset = false, account, state = history.state) {
    let page = current();
    const target = !reset && redirect(page, direct);
    if (target) {
      history.replaceState(state, "", address(target, page.flags));
      page = current();
      direct = false;
    }
    if (direct) flow++;
    history.replaceState({ ...state, prototype: flow }, "");
    onRoute(page, direct, account);
  }

  window.addEventListener("popstate", event => {
    const automatic = location.hash === replacement?.hash;
    const state = automatic ? replacement.state : event.state;
    replacement = undefined;
    if (returning) {
      history.replaceState(state, "", returning);
      returning = undefined;
    }
    const direct = !automatic && state?.prototype !== flow;
    visit(direct, false, undefined, direct ? navigationContext(state) : state);
  });

  const reload = performance.getEntriesByType("navigation")[0]?.type === "reload";
  visit(true, false, undefined, reload ? navigationContext(history.state) : null);

  return (base, flags = current().flags, mode = "push", account) => {
    const hash = address(base, flags);
    const trail = history.state.trail ?? [];
    const source = current().base;
    if (mode === "back") {
      const steps = distance(trail, source, base);
      if (steps) {
        returning = hash;
        history.go(-steps);
        return;
      }
      mode = "replace";
    }
    if (mode === "auto" && location.hash !== hash) {
      replacement = { hash, state: history.state };
      location.replace(hash);
      return;
    }
    const direct = mode === "direct" || mode === "reset";
    if (mode === "replace") history.replaceState(history.state, "", hash);
    else if (hash !== location.hash) {
      history.pushState({ trail: [...trail, source] }, "", hash);
    }
    visit(direct, mode === "reset", account, direct ? null : history.state);
  };
}
