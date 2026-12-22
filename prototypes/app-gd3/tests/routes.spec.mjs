import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const catalog = JSON.parse(readFileSync(new URL("../data/routes.json", import.meta.url), "utf8"));
const states = catalog.screens.flatMap(screen => screen.states).filter(state => ["T1", "T2", "T3", "T4", "T5", "T6"].includes(state.task));
const appStates = states.filter(state => !state.route.startsWith("w"));
const webStates = states.filter(state => state.route.startsWith("w"));
const variants = new Map(catalog.variants.map(item => [item.route, item.texts]));

async function checkCustomer(root, route) {
  if (!route.startsWith("a09-")) {
    const outsideAttendance = await root.evaluate(screen => {
      const copy = screen.cloneNode(true);
      copy.querySelectorAll("[data-attendance]").forEach(card => card.remove());
      return copy.textContent.replace(/\s+/g, " ");
    });
    expect(outsideAttendance).not.toMatch(/check-in|còn\s+\d+\s+buổi/i);
  }
  for (const control of await root.locator('button, a, [role="button"]').all()) {
    await expect(control).not.toHaveAccessibleName(/check-in/i);
  }
}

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
  if (route === "w01-data" && process.env.GD3_SCREENSHOTS === "1") {
    const ms = await root.evaluate(async frame => {
      await Promise.all([...frame.querySelectorAll("img")].map(image => image.decode()));
      return Math.round(performance.now());
    });
    console.log(`W01 · ${ms} ms`);
  }
  const text = (await root.textContent()).replace(/\s+/g, " ");
  for (const value of expected) expect(text).toContain(value);
  if (route !== "overview") {
    if (/^(a\d+|lock)-/.test(route)) await checkCustomer(root, route);
    await expect(root).toHaveAttribute("data-theme", route.includes("--dark") ? "dark" : "light");
    expect(await root.evaluate(node => {
      const elements = [document.documentElement, node, ...node.querySelectorAll(".scr, .scr-cta, .ht-sheet")];
      return elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className);
    })).toEqual([]);
    if (test.info().project.name === "web") await expect(page.locator(".tools")).toBeVisible();
    else await expect(page.locator(".tools")).toBeHidden();
  }
  const results = await new AxeBuilder({ page }).analyze();
  const findings = results.violations.filter(v => ["critical", "serious"].includes(v.impact));
  expect(findings.map(v => [v.id, v.nodes.map(node => [node.target, node.failureSummary])])).toEqual([]);
  expect(errors).toEqual([]);
}

test.describe("iOS", () => {
  for (const state of appStates) {
    for (const suffix of ["", "--dark", "--tx2"]) {
      const route = state.route + suffix;
      test(route, async ({ page }) => {
        await inspect(page, route, variants.get(route) ?? state.texts);
        const extra = ["a03-fitness", "a03-pending", "a09-ended"].includes(state.route);
        if ((state.primary || extra) && !suffix) await snapshot(page, "ios", state.route);
        if (["a03-data--tx2", "a09-data--tx2", "a09-ended--tx2"].includes(route)) await snapshot(page, "ios", route);
      });
    }
  }
});

test.describe("Android", () => {
  for (const state of appStates) {
    const route = state.route + "--android";
    test(route, async ({ page }) => {
      await inspect(page, route, variants.get(route) ?? state.texts);
      if (state.primary || state.route === "a09-ended") await snapshot(page, "android", state.route);
    });
  }
});

async function snapshot(page, platform, route) {
  if (process.env.GD3_SCREENSHOTS === "1") {
    const path = join(tmpdir(), "htcoaching-gd3-primary", platform + "-" + route + ".png");
    await page.screenshot({ path, animations: "disabled" });
  }
}

test.describe("Web routes", () => {
  for (const state of webStates) {
    test(state.route, async ({ page }) => {
      await inspect(page, state.route, state.texts);
      await expect(page.locator(".stage > .desktop")).toBeVisible();
      await expect(page.locator(".phone, .phone-safe, .ht-netbar")).toHaveCount(0);
      if (state.primary) await snapshot(page, "web", state.route);
    });
  }

  test("overview", async ({ page }) => {
    expect(states).toHaveLength(103);
    expect(catalog.screens).toHaveLength(26);
    expect(webStates).toHaveLength(12);
    expect(variants.size).toBe(11);
    await inspect(page, "overview", catalog.flows.map(flow => flow.name));
    await expect(page.locator(".flow")).toHaveCount(10);
    await expect(page.locator(".tile")).toHaveCount(28);
    await expect(page.locator(".miniature .placeholder")).toHaveCount(0);
    const previews = page.locator(".miniature .desktop");
    await expect(previews).toHaveCount(2);
    for (const frame of await previews.all()) {
      expect(await frame.evaluate(element => {
        const tile = element.closest(".miniature").getBoundingClientRect();
        const web = element.getBoundingClientRect();
        return Math.abs(tile.width - web.width) < 2 && Math.abs(tile.height - web.height) < 2 &&
          element.clientWidth === 1440 && element.scrollWidth <= element.clientWidth;
      })).toBe(true);
    }
    const links = await page.locator(".links a").evaluateAll(items => items.map(item => item.hash.slice(1)));
    const repeated = states.filter(state => /^a(03|11)-/.test(state.route) && state.account === "coaching");
    expect(links.sort()).toEqual([...states, ...repeated].map(item => item.route).sort());
    for (const state of states.filter(s => s.primary)) {
      const frames = page.locator(`.miniature [data-route="${state.route}"]`);
      await expect(frames).toHaveCount(["a03-data", "a11-default"].includes(state.route) ? 2 : 1);
      for (const frame of await frames.all()) await expect(frame).toBeVisible();
    }
    const sessions = page.locator(".flow").filter({ hasText: "F-C3" });
    await expect(sessions.locator(".tile")).toHaveCount(3);
    await expect(sessions.locator('.miniature [data-route="a09-data"] [role=listitem]')).toHaveCount(17);
    await expect(sessions.locator('.links a[href^="#a09-"]')).toHaveCount(6);
    await page.getByRole("switch", { name: "Tối" }).click();
    await expect(page.locator(".miniature [data-theme=dark]")).toHaveCount(28);
    await page.locator(".flow").first().getByRole("button").click();
    await expect(page.locator(".stage .phone")).toHaveAttribute("data-route", "a03-data--dark");
    await page.goBack();
    await sessions.getByRole("button", { name: "Bắt đầu luồng" }).click();
    await expect(page.locator(".stage .phone")).toHaveAttribute("data-route", "a03-data--dark");
    await expect(page.locator(".stage .phone")).toHaveAttribute("data-account", "coaching");
  });
});

test.describe("Web controls", () => {
  const phone = page => page.locator(".stage .phone");
  const button = (page, name) => page.getByRole("button", { name, exact: true });

  test.beforeEach(async ({ page }) => {
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  });

  test("F-C2 starts on the lock screen and Today opens the selected meal", async ({ page }) => {
    await page.goto("/");
    await page.locator('.flow button[data-start="lock-review"]').click();
    const screen = phone(page);
    await expect(screen).toHaveAttribute("data-route", "lock-review");
    await screen.getByRole("button", { name: /HLV đã nhận xét bữa ăn/ }).click();
    await expect(screen).toHaveAttribute("data-route", "a08-reviewed");
    await button(page, "Quay lại").click();
    await screen.getByRole("link", { name: /HLV Khoa đã nhận xét/ }).click();
    await expect(screen.locator("h1")).toHaveText("Bữa sáng");
    await expect(screen.locator(".cmt-text")).toHaveText("Đủ chất xơ, thêm 1 quả trứng nhé.");
    await button(page, "Phóng to").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button(page, "Phóng to")).toBeFocused();
    await button(page, "Quay lại").click();
    await screen.getByRole("link", { name: /Bữa trưa · 12:30/ }).click();
    await expect(screen.locator(".cmt-time")).toHaveText("Hôm nay, 14:05");
    await page.goBack();
    await expect(screen).toHaveAttribute("data-route", "a03-data");
    await page.goBack();
    await expect(screen).toHaveAttribute("data-route", "lock-review");
    await page.goForward();
    await expect(screen).toHaveAttribute("data-route", "a03-data");
    await page.goForward();
    await expect(screen).toHaveAttribute("data-route", "a08-reviewed");
    await expect(screen.locator(".cmt-time")).toHaveText("Hôm nay, 14:05");
  });

  test("the offline history fixture uploads its queued lunch on reconnect", async ({ page }) => {
    await page.goto("/#a07-offline");
    const screen = phone(page);
    const lunch = screen.locator(".ht-meal").filter({ hasText: "Bữa trưa · 12:30" });
    await expect(lunch.locator(".ht-chip")).toHaveText("Chờ mạng");
    await expect(screen.getByRole("img", { name: "Ảnh chưa tải về máy" })).toBeVisible();
    await expect(screen.getByRole("heading", { name: /Thứ Bảy/ })).toHaveCount(0);
    await button(page, "Bảng điều khiển").click();
    await page.getByRole("radio", { name: "Có mạng", exact: true }).check();
    await button(page, "Đóng").click();
    await expect(screen).toHaveAttribute("data-route", "a06-uploading");
    await expect(screen).toHaveAttribute("data-route", "a06-empty");
    await expect(screen.locator(".ht-toast")).toHaveText("Đã gửi 1 ảnh trong hàng đợi");
  });

  for (const id of ["a07", "a10"]) {
    test(id + " retries from the error screen", async ({ page }) => {
      await page.goto("/#" + id + "-error");
      await button(page, "Thử lại").click();
      await expect(phone(page)).toHaveAttribute("data-route", id + "-data");
      await expect(phone(page).getByRole("alert")).toHaveCount(0);
    });
  }

  test("1280px toolbar keeps a progress preview paused across variants", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1040 });
    await page.clock.install();
    await page.goto("/#a05-sending");
    await page.getByRole("switch", { name: "Tối" }).click();
    await page.clock.fastForward(2000);
    await expect(phone(page)).toHaveAttribute("data-route", "a05-sending--dark");
    await expect(phone(page).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "64");
    await expect(page.locator(".tools")).toBeInViewport({ ratio: 1 });
    const frame = await phone(page).boundingBox();
    expect(frame.x + frame.width / 2).toBe(640);
    expect(frame.y + frame.height).toBeLessThanOrEqual(1040);
  });

  test("Back across state selections restores the previous fixture", async ({ page }) => {
    await page.goto("/#a06-waiting");
    await page.locator(".picker button").click();
    await page.locator('[data-open="a06-empty"]').click();
    await expect(phone(page)).toHaveAttribute("data-route", "a06-empty");
    await page.goBack();
    await expect(phone(page)).toHaveAttribute("data-route", "a06-waiting");
    await expect(phone(page).locator(".ht-netbar")).toHaveText("Đang mất mạng");
    await expect(phone(page).locator(".ht-meal")).toHaveCount(2);
  });

  test("toolbar state picker, clipboard, variants and account links", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/#a03-data");
    const trigger = page.locator(".picker button");
    await trigger.click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#a03-error$/);
    await trigger.click();
    await page.getByRole("option", { name: "Có dữ liệu" }).click();
    await page.getByRole("switch", { name: "Tối" }).click();
    await page.getByRole("switch", { name: "Android" }).click();
    await page.getByRole("switch", { name: "Chữ 200%" }).click();
    await expect(page).toHaveURL(/#a03-data--dark--android--tx2$/);
    await expect(phone(page)).toHaveCSS("width", "360px");
    await expect(phone(page)).toHaveCSS("height", "800px");
    await button(page, "Sao chép").click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { timeout: 5000 })
      .toBe("#a03-data--dark--android--tx2");
    await button(page, "Bảng điều khiển").click();
    await expect(page.locator("dialog fieldset")).toHaveCount(16);
    await page.getByRole("radio", { name: "iPhone" }).check();
    await page.keyboard.press("Escape");
    await expect(phone(page)).toHaveCSS("width", "390px");
    await expect(phone(page)).toHaveCSS("height", "844px");
    await page.locator(".return").click();
    await page.locator('.links a[href^="#a03-fitness"]').click();
    await expect(phone(page)).toHaveAttribute("data-account", "fitness");
    await expect(phone(page)).toContainText("Thứ Hai, 15/12 · Tự theo dõi");
    await expect(phone(page).locator(".placeholder")).toHaveCount(0);
    await page.goto("/#unknown");
    await expect(page.locator(".overview")).toContainText("Không tìm thấy màn này.");
  });
});
