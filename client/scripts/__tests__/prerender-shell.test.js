import { describe, expect, it } from "vitest";

import {
  createNoindexFallbackShell,
  stripPrerenderOrigin,
} from "../prerender-shell.js";

describe("prerender origin stripping", () => {
  const origin = "http://localhost:5174";

  it("turns build-server asset URLs into site-relative paths", () => {
    const html = stripPrerenderOrigin(
      '<head><link rel="modulepreload" as="script" crossorigin="" href="http://localhost:5174/assets/Home-CDGBxTDm.js">' +
        "<link rel='stylesheet' href='http://localhost:5174/assets/index.css'>" +
        '<script type="module" src="http://localhost:5174/assets/index.js"></script></head>',
      origin,
    );

    expect(html).not.toContain(origin);
    expect(html).toContain('href="/assets/Home-CDGBxTDm.js"');
    expect(html).toContain("href='/assets/index.css'");
    expect(html).toContain('src="/assets/index.js"');
  });

  it("leaves the public site URL and other hosts untouched", () => {
    const input =
      '<link rel="canonical" href="https://htcoachingweb.io.vn/tdee/">' +
      '<a href="http://localhost:51740/x">x</a>';

    expect(stripPrerenderOrigin(input, origin)).toBe(input);
  });

  it("rewrites the bare origin to the site root", () => {
    expect(stripPrerenderOrigin('<a href="http://localhost:5174">Home</a>', origin)).toBe(
      '<a href="/">Home</a>',
    );
  });
});

describe("prerender noindex fallback shell", () => {
  it("adds one fail-closed robots tag without a canonical", () => {
    const html = createNoindexFallbackShell(
      "<!doctype html><html><head></head><body><div id=\"root\"></div></body></html>",
    );

    expect(html.match(/name="robots"/g)).toHaveLength(1);
    expect(html).toContain('content="noindex,follow"');
    expect(html).not.toMatch(/rel=["']canonical["']/i);
  });

  it("rejects an unsafe or already annotated app shell", () => {
    expect(() => createNoindexFallbackShell("<html></html>")).toThrow(
      /closing head/i,
    );
    expect(() =>
      createNoindexFallbackShell(
        '<html><head><meta name="robots" content="index,follow"></head></html>',
      ),
    ).toThrow(/already contains/i);
  });
});
