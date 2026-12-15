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

// Hash navigation from outside the app opens the corresponding fixture.
// Programmatic steps and browser history keep the current in-memory session.
export function router(catalog, onRoute) {
  let replacement;
  const current = () => readRoute(catalog);
  function visit(direct) {
    const page = current();
    history.replaceState({ prototype: true }, "");
    onRoute(page, direct);
  }
  window.addEventListener("popstate", event => {
    const automatic = location.hash === replacement;
    replacement = undefined;
    visit(!automatic && !event.state?.prototype);
  });
  visit(true);
  return (base, flags = current().flags, mode = "push") => {
    const hash = address(base, flags);
    if (mode === "auto" && location.hash !== hash) {
      replacement = hash;
      location.replace(hash);
      return;
    }
    if (hash !== location.hash) history.pushState({ prototype: true }, "", hash);
    visit(mode === "direct");
  };
}
