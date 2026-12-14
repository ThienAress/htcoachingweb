const NOINDEX_FOLLOW_META =
  '<meta name="robots" content="noindex,follow" data-rh="true">';

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Vite adds <link rel="modulepreload"> tags for lazy chunks at runtime with
// absolute URLs resolved against the page origin. When the snapshot is taken
// from the build-time server, those tags point every visitor at
// http://localhost:<port>. Rewrite attribute values that start with the
// build-server origin to site-relative paths before writing the HTML.
export const stripPrerenderOrigin = (html, origin) => {
  const pattern = new RegExp(
    "(\\s(?:href|src)=[\"'])" + escapeRegExp(origin) + "(?=[/\"'])(/?)",
    "gi",
  );
  return String(html || "").replace(pattern, "$1/");
};

export const createNoindexFallbackShell = (appShellHtml) => {
  const html = String(appShellHtml || "");
  if (!/<\/head>/i.test(html)) {
    throw new Error("App shell is missing a closing head tag");
  }
  if (/<meta[^>]+name=["']robots["']/i.test(html)) {
    throw new Error("App shell already contains a robots meta tag");
  }
  return html.replace(/<\/head>/i, `  ${NOINDEX_FOLLOW_META}\n</head>`);
};
