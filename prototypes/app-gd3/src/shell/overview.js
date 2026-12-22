import { address } from "../router.js";
import { copy, shell } from "../copy.js";
import { createStore } from "../store.js";
import { frame, switches } from "./viewer.js";

function links(states, flags) {
  return states.map(state => `<a href="${address(state.route, flags)}">${state.label}</a>`).join("");
}

function tile(screen, flags, render) {
  const state = screen.states.find(item => item.primary);
  const title = screen.screen.toUpperCase() + " · " + screen.title;
  const html = render(state, flags, createStore(state.route, state.account));
  // F-N1 lists package states of A03. The ended package belongs under A09 in F-C3.
  const states = screen.states.filter(item =>
    item.account !== "fitness" && (item.account !== "nopkg" || screen.screen === "a09"));
  const miniature = screen.screen.startsWith("w") ? "miniature miniature--web" : "miniature";
  return `<article class="tile" data-screen="${screen.screen}">
    <h3>${title}</h3>
    <div class="${miniature}">
      <div inert aria-hidden="true">${frame(screen, state, flags, html)}</div>
      <a href="${address(state.route, flags)}" aria-label="${title}"></a>
    </div>
    <div class="links">${links(states, flags)}</div>
  </article>`;
}

export function overview(catalog, page, render) {
  const { flags, unknown } = page;
  const sections = catalog.flows.map(flow => {
    const screens = flow.screens.map(id => catalog.screens.find(s => s.screen === id));
    // The two other customer plans use the same screens with account-specific states.
    const account = { "F-S1": "fitness", "F-N1": "nopkg" }[flow.id];
    const frames = screens.map(screen => {
      if (!account) return tile(screen, flags, render);
      return `<div class="shared"><h3>${screen.screen.toUpperCase()} · ${screen.title}</h3>
        <div class="links">${links(screen.states.filter(item => item.account === account), flags)}</div></div>`;
    }).join("");
    return `<section class="flow">
      <div class="flow-head"><h2><span>${flow.id}</span>${flow.name}</h2>
        <button data-start="${flow.start}">${shell.start} <span aria-hidden="true">→</span></button>
      </div>
      <div class="frames">${frames}</div>
    </section>`;
  });
  return `<div class="overview" data-route="${address("overview", flags).slice(1)}">
    <header class="catalog-head">
      <img src="./assets/brand/htcoaching-wordmark-dark.svg" alt="${copy.brand}">
      <h1>${shell.overview}</h1>${switches(flags)}
    </header>
    ${unknown ? `<p role="status">${shell.unknown}</p>` : ""}
    ${sections.join("")}
  </div>`;
}
