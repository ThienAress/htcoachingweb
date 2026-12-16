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

// Keep drafts in memory within one flow. Back across a fixture selection
// reloads that route's data instead of displaying the other fixture's store.
export function router(catalog, onRoute, redirect) {
  let replacement;
  let flow = performance.timeOrigin;
  const current = () => readRoute(catalog);
  function visit(direct, reset = false, account) {
    let page = current();
    const target = !reset && redirect(page, direct);
    if (target) {
      history.replaceState(history.state, "", address(target, page.flags));
      page = current();
      direct = false;
    }
    if (direct) flow++;
    const previous = direct ? null : history.state;
    history.replaceState({ ...previous, prototype: flow }, "");
    onRoute(page, direct, account);
  }
  window.addEventListener("popstate", event => {
    const automatic = location.hash === replacement;
    replacement = undefined;
    visit(!automatic && event.state?.prototype !== flow);
  });
  visit(true);
  return (base, flags = current().flags, mode = "push", account) => {
    const hash = address(base, flags);
    if (mode === "auto" && location.hash !== hash) {
      replacement = hash;
      location.replace(hash);
      return;
    }
    if (mode === "replace") history.replaceState(history.state, "", hash);
    else if (hash !== location.hash) history.pushState(null, "", hash);
    visit(mode === "direct" || mode === "reset", mode === "reset", account);
  };
}
