import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const catalog = JSON.parse(readFileSync(new URL("../data/routes.json", import.meta.url), "utf8"));
const states = catalog.screens.flatMap(screen => screen.states).filter(state => state.task === "T1");
const variants = new Map(catalog.variants.map(item => [item.route, item.texts]));

async function inspect(page, route, expected) {
  const errors = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.route("https://fonts.googleapis.com/**", request => request.fulfill({ contentType: "text/css", body: "" }));
  await page.goto("/#" + route);
  const root = page.locator(route === "overview" ? ".overview" : ".stage > [data-route]");
  await expect(root).toHaveAttribute("data-route", route);
  const text = (await root.textContent()).replace(/\s+/g, " ");
  for (const value of expected) expect(text).toContain(value);
  if (route !== "overview") {
    expect(text).not.toMatch(/check-in|còn\s+\d+\s+buổi/i);
    await expect(root).toHaveAttribute("data-theme", route.includes("--dark") ? "dark" : "light");
    expect(await root.evaluate(node => {
      const elements = [document.documentElement, node, ...node.querySelectorAll(".scr, .scr-cta, .ht-sheet")];
      return elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className);
    })).toEqual([]);
    await expect(page.locator(".tools")).toBeHidden();
  }
  const results = await new AxeBuilder({ page }).analyze();
  const findings = results.violations.filter(v => ["critical", "serious"].includes(v.impact));
  expect(findings.map(v => [v.id, v.nodes.map(node => [node.target, node.failureSummary])])).toEqual([]);
  expect(errors).toEqual([]);
}

test.describe("iOS", () => {
  for (const state of states) {
    for (const suffix of ["", "--dark", "--tx2"]) {
      const route = state.route + suffix;
      test(route, async ({ page }) => {
        await inspect(page, route, variants.get(route) ?? state.texts);
        if (state.primary && !suffix) await snapshot(page, "ios", state.route);
      });
    }
  }
});

test.describe("Android", () => {
  for (const state of states) {
    const route = state.route + "--android";
    test(route, async ({ page }) => {
      await inspect(page, route, variants.get(route) ?? state.texts);
      if (state.primary) await snapshot(page, "android", state.route);
    });
  }
});

async function snapshot(page, platform, route) {
  if (process.env.GD3_SCREENSHOTS === "1") {
    const path = join(tmpdir(), "htcoaching-gd3-primary", platform + "-" + route + ".png");
    await page.screenshot({ path, animations: "disabled" });
  }
}

test.describe("Web", () => {
  test("overview", async ({ page }) => {
    await inspect(page, "overview", catalog.flows.map(flow => flow.name));
    await expect(page.locator(".flow")).toHaveCount(9);
    await expect(page.locator(".tile")).toHaveCount(25);
    await expect(page.locator(".miniature .placeholder")).toHaveCount(19);
    const links = await page.locator(".links a").evaluateAll(items => items.map(item => item.hash.slice(1)));
    expect(links.sort()).toEqual(catalog.screens.flatMap(s => s.states.map(item => item.route)).sort());
    for (const state of states.filter(s => s.primary)) {
      await expect(page.locator(`.miniature [data-route="${state.route}"]`)).toBeVisible();
    }
    await page.getByRole("switch", { name: "Tối" }).click();
    await expect(page.locator(".miniature [data-theme=dark]")).toHaveCount(25);
    await page.locator(".flow").first().getByRole("button").click();
    await expect(page.locator(".stage .phone")).toHaveAttribute("data-route", "a03-data--dark");
  });
});
