import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const catalog = JSON.parse(readFileSync(new URL("../data/routes.json", import.meta.url), "utf8"));
const { exceptions } = JSON.parse(readFileSync(new URL("../data/board-exceptions.json", import.meta.url), "utf8"));
const states = catalog.screens.flatMap(screen => screen.states);
const boards = [...states, ...catalog.variants].filter(item => item.controls);
const allowed = new Map(exceptions.map(entry => [entry.route, entry]));
const fields = ["missingControls", "extraControls", "missingIcons", "extraIcons"];

test("Web khớp bảng · ngoại lệ có cột đối chiếu và lý do", () => {
  const routes = new Set(boards.map(item => item.route));
  const seen = new Set();
  for (const entry of exceptions) {
    const { route, reason } = entry;
    expect(routes.has(route), `${route} thiếu cột bảng`).toBe(true);
    expect(seen.has(route), `${route} có ngoại lệ trùng`).toBe(false);
    seen.add(route);
    expect(reason, route).toEqual(expect.stringMatching(/\S/));
    expect(fields.some(field => entry[field]?.length), `${route} có ngoại lệ rỗng`).toBe(true);
  }
});

// Runs inside the browser. Both the rendered SVGs and the local icon library
// pass through the same DOM parser and geometry serialization.
async function collect(root, includeLibrary) {
  const candidates = 'button, a, [role="button"], [role="link"], [role="tab"]';
  const attributes = ["d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points"];
  const squash = value => value.trim().replace(/\s+/g, " ");
  const modal = [...root.querySelectorAll('[aria-modal="true"], dialog:modal')].find(node => node.checkVisibility());
  const scope = modal ?? root;

  function controlName(element) {
    const label = element.getAttribute("aria-label")?.trim();
    if (label) return squash(label);
    const copy = element.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach(node => node.remove());
    return squash(copy.textContent);
  }

  function signature(svg) {
    const shapes = svg.querySelectorAll("path, circle, rect, line, polyline, polygon, ellipse");
    return Array.from(shapes, shape => {
      const values = attributes.filter(key => shape.hasAttribute(key))
        .map(key => key + "=" + squash(shape.getAttribute(key)));
      return shape.localName + "(" + values.join(",") + ")";
    }).join("");
  }

  const controls = [];
  for (const element of scope.querySelectorAll(candidates)) {
    if (!element.checkVisibility() || element.closest('[aria-hidden="true"], [inert]')) continue;
    if (root.contains(element.parentElement.closest(candidates))) continue;
    const name = controlName(element);
    if (name) controls.push(name);
  }

  const icons = [...scope.querySelectorAll("svg.ht-ic")]
    .filter(svg => svg.checkVisibility()).map(signature).filter(Boolean);
  const library = {};
  if (includeLibrary) {
    const { icon } = await import("/src/ui/icons.js");
    const template = document.createElement("template");
    for (const [name, markup] of Object.entries(icon)) {
      template.innerHTML = markup;
      const svg = template.content.querySelector("svg");
      if (svg) library[name] = signature(svg);
    }
  }
  return { controls, icons, library };
}

function fingerprint(signature) {
  return createHash("sha1").update(signature, "utf8").digest("hex").slice(0, 8);
}

const iconNames = new Map();
function describeIcon(hash) {
  return `${hash} (${iconNames.get(hash) ?? "không có trong icons.js"})`;
}

function names(values) {
  return new Set(values.map(value => value.replace(/\s+/g, "")));
}

function difference(left, right) {
  return [...left].filter(value => !right.has(value));
}

function drift(board, rendered) {
  const expectedNames = names(board.controls);
  const actualNames = names(rendered.controls);
  const expectedIcons = new Set(board.icons);
  const actualIcons = new Set(rendered.icons.map(fingerprint));
  return {
    missingControls: difference(expectedNames, actualNames),
    extraControls: board.partial ? [] : difference(actualNames, expectedNames),
    missingIcons: difference(expectedIcons, actualIcons),
    extraIcons: board.partial ? [] : difference(actualIcons, expectedIcons),
  };
}

function comparable(entry) {
  const result = {};
  for (const field of fields) {
    const values = entry?.[field] ?? [];
    const set = field.endsWith("Icons") ? new Set(values.map(describeIcon)) : names(values);
    result[field] = [...set].sort();
  }
  return result;
}

async function checkFilters(root) {
  const down = "m6 9 6 6 6-6";
  const up = "m18 15-6-6-6 6";
  async function arrow(button, path) {
    const visible = button.locator("svg.ht-ic:visible");
    await expect(visible).toHaveCSS("transform", "none");
    await expect(visible.locator("path")).toHaveAttribute("d", path);
  }

  await arrow(root.locator(".web-select button:disabled"), down);
  const client = root.locator('[data-filter="client"] button');
  await arrow(client, down);
  await client.click();
  await arrow(client, up);
  await client.click();
  await arrow(client, down);

  const status = root.locator('[data-filter="status"] button');
  await status.press("ArrowDown");
  await arrow(status, up);
  await root.page().keyboard.press("Escape");
  await arrow(status, down);
}

function checkBoard(item) {
  test(item.route, async ({ page }) => {
    await page.route("https://fonts.googleapis.com/**", request => request.fulfill({ contentType: "text/css", body: "" }));
    await page.goto("/#" + item.route);
    const root = page.locator(".stage > [data-route]");
    const location = `${item.route} · ${item.board} · cột ${item.column}`;
    await expect(root, location).toHaveAttribute("data-route", item.route);
    const rendered = await root.evaluate(collect, iconNames.size === 0);
    for (const [name, signature] of Object.entries(rendered.library)) {
      if (signature) iconNames.set(fingerprint(signature), name);
    }
    const actual = comparable(drift(item, rendered));
    expect(actual, `${location} · ${JSON.stringify(actual)}`).toEqual(comparable(allowed.get(item.route)));

    if (item.route === "w01-data") await checkFilters(root);
    if (["a08-reviewed--android", "a08-reviewed--tx2"].includes(item.route)) {
      const zoom = root.getByRole("button", { name: "Phóng to" });
      await zoom.tap();
      const dialog = root.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Đóng" }).tap();
      await expect(dialog).toBeHidden();
      await expect(zoom).toBeFocused();
    }
  });
}

test.describe("iOS khớp bảng", () => {
  boards.filter(item => !item.route.startsWith("w") && !item.route.includes("--android")).forEach(checkBoard);
});

test.describe("Android khớp bảng", () => {
  boards.filter(item => item.route.includes("--android")).forEach(checkBoard);
});

test.describe("Web khớp bảng", () => {
  boards.filter(item => item.route.startsWith("w")).forEach(checkBoard);
});
